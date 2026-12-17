/**
 * 問卷生命週期規則（S1–S5，純函式）。
 * 時間一律為本地時間字串，比較透過 utils/date。
 */
import { compareLocal, isAfter, isBefore, isSameOrAfter } from '../utils/date';
import { validateLogicReferences } from './logic';
import type { Id, Question, Survey } from './types';
import { AudienceType, EffectiveStatus, QuestionType, SurveyStatus } from './types';

// ───────────── S1 狀態轉換 ─────────────

const TRANSITIONS: Record<SurveyStatus, readonly SurveyStatus[]> = {
  [SurveyStatus.Draft]: [SurveyStatus.Published],
  [SurveyStatus.Published]: [SurveyStatus.Closed, SurveyStatus.Archived],
  [SurveyStatus.Closed]: [SurveyStatus.Published, SurveyStatus.Archived],
  [SurveyStatus.Archived]: [SurveyStatus.Closed],
};

/** S1：狀態轉換是否合法（只看狀態；重新開放另需 canReopen）。 */
export function canTransition(from: SurveyStatus, to: SurveyStatus): boolean {
  return TRANSITIONS[from]?.includes(to) ?? false;
}

/** S1：Closed → Published（重新開放）需 endAt 為空或晚於現在。 */
export function canReopen(survey: Pick<Survey, 'status' | 'endAt'>, now: string): boolean {
  if (!canTransition(survey.status, SurveyStatus.Published)) return false;
  if (survey.status !== SurveyStatus.Closed) return false;
  return !survey.endAt || isAfter(survey.endAt, now);
}

/** S1：只有 Draft 可刪除。 */
export function canDelete(status: SurveyStatus): boolean {
  return status === SurveyStatus.Draft;
}

// ───────────── S5 有效狀態 ─────────────

/**
 * 有效狀態（計算值，不改寫儲存的 status）。
 * Published 時依序判斷：尚未開始 → 已結束 → 已額滿 → 開放中。
 */
export function getEffectiveStatus(
  survey: Pick<Survey, 'status' | 'startAt' | 'endAt' | 'maxResponses'>,
  now: string,
  completedCount: number,
): EffectiveStatus {
  switch (survey.status) {
    case SurveyStatus.Draft:
      return EffectiveStatus.Draft;
    case SurveyStatus.Closed:
      return EffectiveStatus.Closed;
    case SurveyStatus.Archived:
      return EffectiveStatus.Archived;
    default:
      break;
  }
  if (survey.startAt && isBefore(now, survey.startAt)) return EffectiveStatus.NotStarted;
  if (survey.endAt && isAfter(now, survey.endAt)) return EffectiveStatus.Ended;
  if (survey.maxResponses !== undefined && completedCount >= survey.maxResponses) {
    return EffectiveStatus.Full;
  }
  return EffectiveStatus.Open;
}

// ───────────── S2 發佈前檢查 ─────────────

export const PublishIssueCode = {
  TitleEmpty: 'TITLE_EMPTY',
  NoQuestion: 'NO_QUESTION',
  OptionsTooFew: 'OPTIONS_TOO_FEW',
  OptionsDuplicate: 'OPTIONS_DUPLICATE',
  Logic: 'LOGIC_INVALID',
  EndBeforeStart: 'END_BEFORE_START',
  MaxResponsesInvalid: 'MAX_RESPONSES_INVALID',
} as const;
export type PublishIssueCode = (typeof PublishIssueCode)[keyof typeof PublishIssueCode];

export interface PublishIssue {
  code: PublishIssueCode;
  message: string;
  pageId?: Id;
  questionId?: Id;
  /** Logic 類：原始的 LogicIssueCode */
  detailCode?: string;
}

const CHOICE_TYPES: readonly string[] = [
  QuestionType.SingleChoice,
  QuestionType.MultipleChoice,
  QuestionType.Dropdown,
  QuestionType.Ranking,
];

/** S2：發佈前檢查。回傳全部錯誤（不是遇錯即停）；空陣列代表可發佈。 */
export function validateForPublish(survey: Survey): PublishIssue[] {
  const issues: PublishIssue[] = [];

  if (survey.title.trim() === '') {
    issues.push({ code: PublishIssueCode.TitleEmpty, message: '問卷標題不可為空' });
  }

  const questions: { pageId: Id; q: Question }[] = survey.pages.flatMap((p) =>
    p.questions.map((q) => ({ pageId: p.id, q })),
  );

  if (!questions.some(({ q }) => q.type !== QuestionType.Statement)) {
    issues.push({ code: PublishIssueCode.NoQuestion, message: '至少需要 1 個題目（說明文字不算）' });
  }

  for (const { pageId, q } of questions) {
    if (!CHOICE_TYPES.includes(q.type)) continue;
    const label = q.title.trim() || '（未命名題目）';
    const options = q.options ?? [];
    if (options.length < 2) {
      issues.push({
        code: PublishIssueCode.OptionsTooFew,
        message: `題目「${label}」至少需要 2 個選項`,
        pageId,
        questionId: q.id,
      });
    }
    const seen = new Set<string>();
    let duplicated = false;
    for (const o of options) {
      const key = o.label.trim();
      if (seen.has(key)) duplicated = true;
      seen.add(key);
    }
    if (duplicated) {
      issues.push({
        code: PublishIssueCode.OptionsDuplicate,
        message: `題目「${label}」的選項文字不可重複`,
        pageId,
        questionId: q.id,
      });
    }
  }

  for (const li of validateLogicReferences(survey.pages)) {
    issues.push({
      code: PublishIssueCode.Logic,
      message: li.message,
      pageId: li.pageId,
      questionId: li.questionId,
      detailCode: li.code,
    });
  }

  if (survey.startAt && survey.endAt && !isAfter(survey.endAt, survey.startAt)) {
    issues.push({ code: PublishIssueCode.EndBeforeStart, message: '結束時間必須晚於開始時間' });
  }

  if (
    survey.maxResponses !== undefined &&
    (!Number.isInteger(survey.maxResponses) || survey.maxResponses <= 0)
  ) {
    issues.push({
      code: PublishIssueCode.MaxResponsesInvalid,
      message: '回覆數上限必須是正整數',
    });
  }

  return issues;
}

// ───────────── S3 鎖定檢查 ─────────────

export const LockViolationCode = {
  PageRemoved: 'PAGE_REMOVED',
  PageOrderChanged: 'PAGE_ORDER_CHANGED',
  QuestionRemoved: 'QUESTION_REMOVED',
  QuestionTypeChanged: 'QUESTION_TYPE_CHANGED',
  QuestionOrderChanged: 'QUESTION_ORDER_CHANGED',
  QuestionMovedPage: 'QUESTION_MOVED_PAGE',
  OptionRemoved: 'OPTION_REMOVED',
  RowRemoved: 'ROW_REMOVED',
  ColumnRemoved: 'COLUMN_REMOVED',
  RequiredAdded: 'REQUIRED_ADDED',
  EndAtShortened: 'END_AT_SHORTENED',
  MaxResponsesBelowCount: 'MAX_RESPONSES_BELOW_COUNT',
} as const;
export type LockViolationCode = (typeof LockViolationCode)[keyof typeof LockViolationCode];

export interface LockViolation {
  code: LockViolationCode;
  message: string;
  pageId?: Id;
  questionId?: Id;
  optionId?: Id;
}

const sameSequence = (a: readonly Id[], b: readonly Id[]): boolean =>
  a.length === b.length && a.every((v, i) => v === b[i]);

/**
 * S3：有「已完成回覆」後鎖定。
 * 不可：刪頁/題/選項（含矩陣列欄）、改題型、調整頁面或題目順序（含跨頁搬移）、
 *       選填改必填、縮短 endAt、maxResponses 低於已回收數。
 * 可以：改文字、必填改選填、延長或移除 endAt、調整 maxResponses（不低於已回收數）、新增題目與選項。
 *
 * @param hasResponses 是否已有已完成回覆；傳數字（已完成數）時另檢查 maxResponses 不低於已回收數。
 */
export function findLockViolations(
  oldSurvey: Survey,
  newSurvey: Survey,
  hasResponses: boolean | number,
): LockViolation[] {
  const completedCount = typeof hasResponses === 'number' ? hasResponses : hasResponses ? 1 : 0;
  if (completedCount <= 0) return [];

  const out: LockViolation[] = [];
  const newPageIds = newSurvey.pages.map((p) => p.id);
  const newQuestions = new Map<Id, { pageId: Id; q: Question }>();
  newSurvey.pages.forEach((p) => p.questions.forEach((q) => newQuestions.set(q.id, { pageId: p.id, q })));

  // 頁面
  for (const p of oldSurvey.pages) {
    if (!newPageIds.includes(p.id)) {
      out.push({
        code: LockViolationCode.PageRemoved,
        message: `已有回覆，不可刪除頁面「${p.title || '（未命名）'}」`,
        pageId: p.id,
      });
    }
  }
  const oldPageIds = oldSurvey.pages.map((p) => p.id);
  if (
    !sameSequence(
      oldPageIds.filter((id) => newPageIds.includes(id)),
      newPageIds.filter((id) => oldPageIds.includes(id)),
    )
  ) {
    out.push({ code: LockViolationCode.PageOrderChanged, message: '已有回覆，不可調整頁面順序' });
  }

  // 題目
  const oldQuestionIds = new Set(oldSurvey.pages.flatMap((p) => p.questions.map((q) => q.id)));
  for (const p of oldSurvey.pages) {
    for (const oq of p.questions) {
      const label = oq.title.trim() || '（未命名題目）';
      const found = newQuestions.get(oq.id);
      if (!found) {
        out.push({
          code: LockViolationCode.QuestionRemoved,
          message: `已有回覆，不可刪除題目「${label}」`,
          pageId: p.id,
          questionId: oq.id,
        });
        continue;
      }
      const nq = found.q;
      if (nq.type !== oq.type) {
        out.push({
          code: LockViolationCode.QuestionTypeChanged,
          message: `已有回覆，不可變更題目「${label}」的題型`,
          pageId: p.id,
          questionId: oq.id,
        });
      }
      if (found.pageId !== p.id) {
        out.push({
          code: LockViolationCode.QuestionMovedPage,
          message: `已有回覆，不可將題目「${label}」移到其他頁`,
          pageId: p.id,
          questionId: oq.id,
        });
      }
      if (!oq.required && nq.required) {
        out.push({
          code: LockViolationCode.RequiredAdded,
          message: `已有回覆，題目「${label}」不可由選填改為必填`,
          pageId: p.id,
          questionId: oq.id,
        });
      }
      const checks = [
        [oq.options, nq.options, LockViolationCode.OptionRemoved, '選項'],
        [oq.rows, nq.rows, LockViolationCode.RowRemoved, '矩陣列'],
        [oq.columns, nq.columns, LockViolationCode.ColumnRemoved, '矩陣欄'],
      ] as const;
      for (const [oldItems, newItems, code, name] of checks) {
        const newIds = new Set((newItems ?? []).map((i) => i.id));
        for (const item of oldItems ?? []) {
          if (!newIds.has(item.id)) {
            out.push({
              code,
              message: `已有回覆，不可刪除題目「${label}」的${name}「${item.label}」`,
              pageId: p.id,
              questionId: oq.id,
              optionId: item.id,
            });
          }
        }
      }
    }
  }
  // 同頁題目順序（只比較新舊都在同一頁的題目）
  for (const op of oldSurvey.pages) {
    const np = newSurvey.pages.find((p) => p.id === op.id);
    if (!np) continue;
    const oldIds = op.questions.map((q) => q.id);
    const newIds = np.questions.map((q) => q.id);
    if (
      !sameSequence(
        oldIds.filter((id) => newIds.includes(id)),
        newIds.filter((id) => oldIds.includes(id) && oldQuestionIds.has(id)),
      )
    ) {
      out.push({
        code: LockViolationCode.QuestionOrderChanged,
        message: `已有回覆，不可調整頁面「${op.title || '（未命名）'}」的題目順序`,
        pageId: op.id,
      });
    }
  }

  // 結束時間：只能延長（新值晚於或等於舊值，或移除）
  if (oldSurvey.endAt && newSurvey.endAt && compareLocal(newSurvey.endAt, oldSurvey.endAt) < 0) {
    out.push({ code: LockViolationCode.EndAtShortened, message: '已有回覆，結束時間只能延長，不可提前' });
  } else if (!oldSurvey.endAt && newSurvey.endAt) {
    out.push({ code: LockViolationCode.EndAtShortened, message: '已有回覆，不可新增結束時間（等同縮短）' });
  }

  // 回覆數上限：不得低於已回收數
  if (newSurvey.maxResponses !== undefined && newSurvey.maxResponses < completedCount) {
    // 只有傳入真實數量時才能精準比較；布林時以 1 為下限
    out.push({
      code: LockViolationCode.MaxResponsesBelowCount,
      message:
        typeof hasResponses === 'number'
          ? `回覆數上限不可低於已回收數（${completedCount}）`
          : '回覆數上限不可低於已回收數',
    });
  }

  return out;
}

// ───────────── S4 可填答檢查 ─────────────

export const RespondBlockCode = {
  NotPublished: 'NOT_PUBLISHED',
  NotStarted: 'NOT_STARTED',
  Ended: 'ENDED',
  Full: 'FULL',
  NoPermission: 'NO_PERMISSION',
  AlreadyResponded: 'ALREADY_RESPONDED',
} as const;
export type RespondBlockCode = (typeof RespondBlockCode)[keyof typeof RespondBlockCode];

export type RespondCheck = { ok: true } | { ok: false; code: RespondBlockCode; message: string };

export interface RespondContext {
  now: string;
  /** 已完成回覆數（InProgress 不計） */
  completedCount: number;
  user: { id: Id; departmentId: Id };
  /** Participation 是否已有此使用者對此問卷的紀錄 */
  hasParticipated: boolean;
}

/** S6：使用者是否在問卷對象內。 */
export function isInAudience(
  audience: Survey['audience'],
  user: { id: Id; departmentId: Id },
): boolean {
  switch (audience.type) {
    case AudienceType.All:
      return true;
    case AudienceType.Departments:
      return audience.departmentIds.includes(user.departmentId);
    case AudienceType.Users:
      return audience.userIds.includes(user.id);
    default:
      return false;
  }
}

const BLOCK_MESSAGES: Record<RespondBlockCode, string> = {
  [RespondBlockCode.NotPublished]: '此問卷目前未開放填答',
  [RespondBlockCode.NotStarted]: '此問卷尚未開始',
  [RespondBlockCode.Ended]: '此問卷已結束',
  [RespondBlockCode.Full]: '此問卷已額滿',
  [RespondBlockCode.NoPermission]: '您沒有權限填答此問卷',
  [RespondBlockCode.AlreadyResponded]: '您已填過此問卷',
};

const block = (code: RespondBlockCode): RespondCheck => ({
  ok: false,
  code,
  message: BLOCK_MESSAGES[code],
});

/**
 * S4：可填答檢查，依序：狀態為 Published → 已開始 → 未結束 → 未額滿 → 在對象內 → 未填過。
 * 回傳第一個不通過的原因（各有不同提示）。
 */
export function checkCanRespond(survey: Survey, ctx: RespondContext): RespondCheck {
  if (survey.status !== SurveyStatus.Published) return block(RespondBlockCode.NotPublished);
  if (survey.startAt && !isSameOrAfter(ctx.now, survey.startAt)) {
    return block(RespondBlockCode.NotStarted);
  }
  if (survey.endAt && isAfter(ctx.now, survey.endAt)) return block(RespondBlockCode.Ended);
  if (survey.maxResponses !== undefined && ctx.completedCount >= survey.maxResponses) {
    return block(RespondBlockCode.Full);
  }
  if (!isInAudience(survey.audience, ctx.user)) return block(RespondBlockCode.NoPermission);
  if (survey.oneResponsePerUser && ctx.hasParticipated) {
    return block(RespondBlockCode.AlreadyResponded);
  }
  return { ok: true };
}
