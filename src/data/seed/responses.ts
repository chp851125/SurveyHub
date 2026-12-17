/**
 * 回覆產生器。答案沿著「實際路徑」逐頁產生：
 * 可見性用 isQuestionVisible、下一頁用 getNextPageId（跳題）、產生後以 validateAllVisible 重驗（S9/S10）。
 */
import { getNextPageId, isQuestionVisible } from '../../domain/logic';
import { isInAudience } from '../../domain/lifecycle';
import type {
  Answers,
  Id,
  Participation,
  Response,
  Survey,
  User,
} from '../../domain/types';
import { JUMP_END, QuestionType, ResponseStatus } from '../../domain/types';
import { validateAllVisible } from '../../domain/validation';
import { addDays, addSeconds, diffDays, parseLocal } from '../../utils/date';
import type { AnswerContext } from './answers';
import { generateAnswer } from './answers';
import type { BuiltSurvey, Hint } from './dsl';
import { DEPT, respondents } from './people';
import { createRng, hashSeed } from './prng';
import type { Rng } from './prng';

/** 各部門參與意願（相對權重）與滿意度偏移 */
const DEPT_PARTICIPATION: Record<string, number> = {
  [DEPT.hr]: 1.2, [DEPT.it]: 1.1, [DEPT.sales]: 0.7, [DEPT.cs]: 0.9, [DEPT.admin]: 1.0,
};
const DEPT_MOOD: Record<string, number> = {
  [DEPT.hr]: 0.3, [DEPT.it]: 0.1, [DEPT.sales]: -0.15, [DEPT.cs]: -0.5, [DEPT.admin]: -0.05,
};

/** 8–22 點的填答時段權重（午休較少、上午與下午高峰） */
const HOUR_WEIGHTS = [0.3, 1.2, 2, 1.6, 0.5, 0.9, 1.6, 1.5, 1.2, 1, 0.6, 0.3, 0.2, 0.1, 0.05];

const p2 = (n: number): string => String(n).padStart(2, '0');

interface Step {
  nextId: Id | typeof JUMP_END;
  answers: Answers;
}

interface WalkOptions {
  skipOptional: boolean;
  longText: boolean;
}

/** 沿著實際路徑產生答案，回傳每頁結束後的答案快照 */
function walk(
  survey: Survey,
  hints: Record<Id, Hint>,
  ctx: Omit<AnswerContext, 'longText'>,
  opts: WalkOptions,
): { answers: Answers; steps: Step[] } {
  const answers: Answers = {};
  const steps: Step[] = [];
  const visited = new Set<Id>();
  let pageId: Id | typeof JUMP_END = survey.pages[0].id;
  const answerCtx: AnswerContext = { ...ctx, longText: opts.longText };

  while (pageId !== JUMP_END && !visited.has(pageId)) {
    visited.add(pageId);
    const page = survey.pages.find((p) => p.id === pageId);
    if (!page) break;
    for (const q of page.questions) {
      if (q.type === QuestionType.Statement) continue;
      if (!isQuestionVisible(q, answers)) continue;
      const hint = hints[q.id];
      if (!q.required) {
        const forced = opts.longText && q.type === QuestionType.LongText;
        if (!forced && (opts.skipOptional || ctx.rng.chance(hint?.skip ?? 0.25))) continue;
      }
      const answer = generateAnswer(q, hint, answerCtx);
      if (answer) answers[q.id] = answer;
    }
    const nextId = getNextPageId(survey.pages, page.id, answers);
    steps.push({ nextId, answers: { ...answers } });
    pageId = nextId;
  }
  return { answers, steps };
}

/** 週末權重低、前期與截止前較多的日期分布，加上上班時段分布 */
function pickTime(rng: Rng, startAt: string, endAt: string): string {
  const startDay = startAt.slice(0, 10);
  const days = Math.max(1, diffDays(startDay, endAt.slice(0, 10)) + 1);
  const weights: number[] = [];
  for (let i = 0; i < days; i++) {
    const weekday = parseLocal(addDays(startDay, i))?.getDay() ?? 1;
    const weekend = weekday === 0 || weekday === 6 ? 0.25 : 1;
    const front = 0.3 + 1.5 * Math.exp(-i / Math.max(2, days * 0.2));
    const tail = 0.5 * Math.exp(-(days - 1 - i) / 1.5);
    weights.push(weekend * (front + tail));
  }
  for (let attempt = 0; attempt < 30; attempt++) {
    const day = addDays(startDay, rng.weightedIndex(weights)).slice(0, 10);
    const hour = 8 + rng.weightedIndex(HOUR_WEIGHTS);
    const candidate = `${day}T${p2(hour)}:${p2(rng.int(0, 59))}:${p2(rng.int(0, 59))}`;
    if (candidate >= startAt && candidate <= endAt) return candidate;
  }
  return endAt;
}

function personaZ(seed: number, user: User, offset: number): number {
  return createRng(hashSeed(seed, 'mood', user.id)).normal() * 0.9 + (DEPT_MOOD[user.departmentId] ?? 0) + offset;
}

export interface SurveyResponses {
  responses: Response[];
  participations: Participation[];
}

export function generateSurveyResponses(built: BuiltSurvey, seed: number, baseDate: string): SurveyResponses {
  const { survey, hints, plan } = built;
  const result: SurveyResponses = { responses: [], participations: [] };
  if (!plan || (plan.completed === 0 && !plan.inProgress)) return result;

  const key = survey.id.replace(/^s-/, '');
  const rng = createRng(seed).derive('responses', survey.id);
  const inProgressCount = plan.inProgress ?? 0;

  // ── 時間窗：開始日 ~ min(結束日, 關閉時間, 基準日前一分鐘) ──
  const startAt = survey.startAt;
  if (!startAt) throw new Error(`${survey.id} 有回覆但沒有 startAt`);
  const limits = [addSeconds(baseDate, -60)];
  if (survey.endAt) limits.push(survey.endAt);
  if (built.closedAt) limits.push(built.closedAt);
  const windowEnd = limits.reduce((a, b) => (a < b ? a : b));

  // ── 選出填答者（對象內；匿名問卷保證含客服部，觸發匿名保護） ──
  const pool = respondents.filter((u) => isInAudience(survey.audience, u));
  if (pool.length < plan.completed + inProgressCount) {
    throw new Error(`${survey.id} 的對象人數（${pool.length}）不足以產生 ${plan.completed + inProgressCount} 筆回覆`);
  }
  const forced: User[] = [];
  if (survey.anonymous) {
    const cs = pool.filter((u) => u.departmentId === DEPT.cs);
    forced.push(...rng.sample(cs, rng.int(1, 2)));
  }
  const rest = pool.filter((u) => !forced.includes(u));
  const completers = [
    ...forced,
    ...rng.weightedSample(rest, rest.map((u) => DEPT_PARTICIPATION[u.departmentId] ?? 1), plan.completed - forced.length),
  ];
  const remaining = rest.filter((u) => !completers.includes(u));
  const drafters = rng.sample(remaining, inProgressCount);

  // ── 特殊情況分配（互不重疊）──
  const order = rng.shuffle(completers.map((_, i) => i));
  const flagged = { fast: new Set<number>(), noOptional: new Set<number>(), longText: new Set<number>() };
  let cursor = 0;
  for (const name of ['fast', 'noOptional', 'longText'] as const) {
    for (let i = 0; i < (plan[name] ?? 0); i++) flagged[name].add(order[cursor++]);
  }

  interface Draft { user: User; response: Omit<Response, 'id'> }
  const completed: Draft[] = completers.map((user, index) => {
    const moodOffset = plan.moodOffset ?? 0;
    const opts: WalkOptions = { skipOptional: flagged.noOptional.has(index), longText: flagged.longText.has(index) };
    let answers: Answers = {};
    for (let attempt = 0; ; attempt++) {
      const userRng = rng.derive('c', user.id, attempt);
      answers = walk(survey, hints, { rng: userRng, z: personaZ(seed, user, moodOffset), baseDate, user }, opts).answers;
      const errors = validateAllVisible(survey.pages, answers);
      if (Object.keys(errors).length === 0) break;
      if (attempt >= 5) throw new Error(`${survey.id} 無法產生合法答案：${JSON.stringify(errors)}`);
    }

    const timeRng = rng.derive('t', user.id);
    const answeredCount = Object.keys(answers).length;
    const textChars = Object.values(answers).reduce(
      (sum, a) => sum + (a.type === QuestionType.LongText ? [...a.value].length : 0),
      0,
    );
    let duration = flagged.fast.has(index)
      ? timeRng.int(9, 28)
      : Math.max(35, Math.round((20 + answeredCount * 8 + Math.min(textChars, 1500) * 0.15) * Math.exp(timeRng.normal(0, 0.3))));
    let submittedAt = pickTime(timeRng, addSeconds(startAt, duration + 30), windowEnd);
    if (submittedAt < addSeconds(startAt, duration)) submittedAt = addSeconds(startAt, duration + 30);
    if (submittedAt > windowEnd) {
      submittedAt = windowEnd;
      duration = Math.min(duration, 60);
    }
    return {
      user,
      response: {
        surveyId: survey.id,
        respondentId: survey.anonymous ? null : user.id,
        departmentId: user.departmentId,
        status: ResponseStatus.Completed,
        startedAt: addSeconds(submittedAt, -duration),
        submittedAt,
        durationSeconds: duration,
        answers,
      },
    };
  });

  completed.sort((a, b) => (a.response.submittedAt ?? '').localeCompare(b.response.submittedAt ?? ''));
  completed.forEach((d, i) => {
    result.responses.push({ id: `r-${key}-${String(i + 1).padStart(3, '0')}`, ...d.response });
    result.participations.push({
      surveyId: survey.id,
      userId: d.user.id,
      completedAt: d.response.submittedAt ?? '',
    });
  });

  // ── 暫存中（InProgress）：走到某頁後離開，下次從 currentPageId 續填 ──
  drafters.forEach((user, i) => {
    for (let attempt = 0; attempt < 20; attempt++) {
      const userRng = rng.derive('d', user.id, attempt);
      const { steps } = walk(
        survey,
        hints,
        { rng: userRng, z: personaZ(seed, user, plan.moodOffset ?? 0), baseDate, user },
        { skipOptional: false, longText: false },
      );
      const resumable = steps.filter((s) => s.nextId !== JUMP_END);
      if (resumable.length === 0) continue;
      const step = userRng.pick(resumable);
      // 暫存多半發生在最近幾天
      const recentStart = addDays(baseDate, -3);
      const from = recentStart > startAt ? recentStart : startAt;
      result.responses.push({
        id: `r-${key}-ip${i + 1}`,
        surveyId: survey.id,
        respondentId: survey.anonymous ? null : user.id,
        departmentId: user.departmentId,
        status: ResponseStatus.InProgress,
        startedAt: pickTime(userRng, from, windowEnd),
        answers: step.answers,
        currentPageId: step.nextId,
      });
      return;
    }
    throw new Error(`${survey.id} 無法產生暫存回覆`);
  });

  return result;
}
