/**
 * 示範資料自我驗證（CLAUDE.md「Mock 資料與重置」列出的全部項目）。
 * 純函式：不碰儲存；是否有寫入由呼叫端用 options 傳入計數函式判斷。
 */
import {
  checkCanRespond, getEffectiveStatus, isInAudience, validateForPublish,
} from '../../domain/lifecycle';
import { isAnswered, resolveVisibility, validateLogicReferences } from '../../domain/logic';
import type { Answers, Question, Response, Survey } from '../../domain/types';
import {
  AudienceType, EffectiveStatus, QuestionType, ResponseStatus, Role, SurveyStatus,
} from '../../domain/types';
import { cleanHiddenAnswers, validateAnswer, validateAllVisible } from '../../domain/validation';
import { diffSeconds, isLocalDateTime, parseLocal } from '../../utils/date';
import type { SeedData } from './generate';
import { generateSeedData } from './generate';
import { DEPT } from './people';

export interface CheckResult {
  name: string;
  passed: boolean;
  detail: string;
}

export interface ValidateOptions {
  /** 目前累計的 localStorage 寫入次數（setItem + removeItem）。提供時會驗證「產生與驗證全程零寫入」。 */
  writeCount?: () => number;
  /** 載入（產生）資料期間已發生的寫入次數，由載入流程記錄 */
  writesDuringLoad?: number;
  /** 是否重新產生兩次比對（預設 true） */
  checkDeterminism?: boolean;
}

const MIN_CASE = 3;
const MAX_MOCK_RESPONSES = 1200;

const questionsOf = (s: Survey): Question[] => s.pages.flatMap((p) => p.questions);
const isReal = (q: Question): boolean => q.type !== QuestionType.Statement;

function sameAnswers(a: Answers, b: Answers): boolean {
  const ka = Object.keys(a).sort();
  const kb = Object.keys(b).sort();
  return ka.length === kb.length && ka.every((k, i) => k === kb[i] && JSON.stringify(a[k]) === JSON.stringify(b[k]));
}

/** 最多列出 n 個問題，避免訊息過長 */
function sample(list: string[], n = 5): string {
  return list.slice(0, n).join('；') + (list.length > n ? `…（共 ${list.length} 項）` : '');
}

export function validateSeedData(data: SeedData, options: ValidateOptions = {}): CheckResult[] {
  const results: CheckResult[] = [];
  const add = (name: string, problems: string[], okDetail: string) =>
    results.push({
      name,
      passed: problems.length === 0,
      detail: problems.length === 0 ? okDetail : sample(problems),
    });
  const addCase = (name: string, count: number, min = MIN_CASE) =>
    results.push({ name, passed: count >= min, detail: `${count} 筆（至少 ${min}）` });

  const writesAtStart = options.writeCount?.() ?? 0;
  const { baseDate } = data.meta;
  const now = baseDate;

  const deptIds = new Set(data.departments.map((d) => d.id));
  const userById = new Map(data.users.map((u) => [u.id, u]));
  const surveyById = new Map(data.surveys.map((s) => [s.id, s]));
  const real = data.surveys.filter((s) => !s.isTemplate);
  const completed = data.responses.filter((r) => r.status === ResponseStatus.Completed);
  const inProgress = data.responses.filter((r) => r.status === ResponseStatus.InProgress);
  const completedBySurvey = new Map<string, Response[]>();
  for (const r of completed) {
    const list = completedBySurvey.get(r.surveyId) ?? [];
    list.push(r);
    completedBySurvey.set(r.surveyId, list);
  }
  const completedCount = (s: Survey): number => completedBySurvey.get(s.id)?.length ?? 0;
  const effective = (s: Survey): EffectiveStatus => getEffectiveStatus(s, now, completedCount(s));

  // ── 人員與部門 ──
  {
    const count = (role: string) => data.users.filter((u) => u.role === role).length;
    const sizes = data.departments.map((d) => ({ d, n: data.users.filter((u) => u.departmentId === d.id).length }));
    const cs = sizes.find((x) => x.d.id === DEPT.cs)?.n ?? 0;
    const respondents = count(Role.Respondent);
    const problems: string[] = [];
    if (count(Role.Admin) !== 3) problems.push(`Admin 應為 3 人，實際 ${count(Role.Admin)}`);
    if (count(Role.Designer) !== 3) problems.push(`Designer 應為 3 人，實際 ${count(Role.Designer)}`);
    if (respondents < 55 || respondents > 65) problems.push(`Respondent 應約 60 人，實際 ${respondents}`);
    if (data.departments.length !== 5) problems.push(`部門應為 5 個，實際 ${data.departments.length}`);
    if (cs !== 2) problems.push(`客服部應僅 2 人，實際 ${cs}`);
    const max = Math.max(...sizes.map((x) => x.n));
    const min = Math.min(...sizes.map((x) => x.n));
    if (max / min < 3) problems.push(`部門人數不夠不均（最多 ${max}、最少 ${min}）`);
    add('人員與部門數量', problems, `Admin 3、Designer 3、Respondent ${respondents}；部門人數 ${sizes.map((x) => `${x.d.name} ${x.n}`).join('、')}`);
  }

  // ── Id 唯一 ──
  {
    const problems: string[] = [];
    const dup = (label: string, ids: string[]) => {
      if (new Set(ids).size !== ids.length) problems.push(`${label} Id 重複`);
    };
    dup('部門', data.departments.map((x) => x.id));
    dup('使用者', data.users.map((x) => x.id));
    dup('問卷', data.surveys.map((x) => x.id));
    dup('回覆', data.responses.map((x) => x.id));
    dup('稽核', data.auditLogs.map((x) => x.id));
    dup('Participation', data.participations.map((x) => `${x.surveyId}:${x.userId}`));
    for (const s of data.surveys) {
      dup(`問卷 ${s.id} 的頁面`, s.pages.map((p) => p.id));
      dup(`問卷 ${s.id} 的題目`, questionsOf(s).map((q) => q.id));
    }
    add('Id 唯一', problems, '部門、使用者、問卷、題目、回覆、稽核、Participation 皆無重複');
  }

  // ── 外鍵 ──
  {
    const problems: string[] = [];
    for (const u of data.users) if (!deptIds.has(u.departmentId)) problems.push(`使用者 ${u.id} 的部門不存在`);
    for (const s of data.surveys) {
      if (!userById.has(s.ownerId)) problems.push(`問卷 ${s.id} 的擁有者不存在`);
      for (const id of s.audience.departmentIds) if (!deptIds.has(id)) problems.push(`問卷 ${s.id} 對象部門 ${id} 不存在`);
      for (const id of s.audience.userIds) if (!userById.has(id)) problems.push(`問卷 ${s.id} 對象使用者 ${id} 不存在`);
    }
    for (const r of data.responses) {
      const s = surveyById.get(r.surveyId);
      if (!s) { problems.push(`回覆 ${r.id} 的問卷不存在`); continue; }
      if (r.respondentId !== null && !userById.has(r.respondentId)) problems.push(`回覆 ${r.id} 的填答者不存在`);
      if (!deptIds.has(r.departmentId)) problems.push(`回覆 ${r.id} 的部門不存在`);
      const qIds = new Set(questionsOf(s).map((q) => q.id));
      for (const qid of Object.keys(r.answers)) if (!qIds.has(qid)) problems.push(`回覆 ${r.id} 的答案引用不存在的題目 ${qid}`);
      if (r.currentPageId && !s.pages.some((p) => p.id === r.currentPageId)) problems.push(`回覆 ${r.id} 的 currentPageId 不存在`);
    }
    for (const p of data.participations) {
      if (!surveyById.has(p.surveyId)) problems.push(`Participation 的問卷 ${p.surveyId} 不存在`);
      if (!userById.has(p.userId)) problems.push(`Participation 的使用者 ${p.userId} 不存在`);
    }
    for (const a of data.auditLogs) {
      if (!userById.has(a.actorId)) problems.push(`稽核 ${a.id} 的操作者不存在`);
      const exists = a.targetType === 'Survey' ? surveyById.has(a.targetId) : a.targetType === 'User' ? userById.has(a.targetId) : true;
      if (!exists) problems.push(`稽核 ${a.id} 的對象 ${a.targetId} 不存在`);
    }
    add('外鍵完整', problems, '擁有者、對象、回覆、Participation、稽核引用皆存在');
  }

  // ── 日期與狀態一致 ──
  {
    const problems: string[] = [];
    const bad = (label: string, v: string | undefined) => {
      if (v !== undefined && !isLocalDateTime(v)) problems.push(`${label} 格式錯誤：${v}`);
    };
    for (const s of data.surveys) {
      for (const [k, v] of [['createdAt', s.createdAt], ['updatedAt', s.updatedAt], ['startAt', s.startAt], ['endAt', s.endAt]] as const) bad(`${s.id}.${k}`, v);
      if (s.updatedAt < s.createdAt) problems.push(`${s.id} updatedAt 早於 createdAt`);
      if (s.updatedAt > baseDate && !s.isTemplate) problems.push(`${s.id} updatedAt 晚於基準日`);
      if (s.startAt && s.endAt && s.endAt <= s.startAt) problems.push(`${s.id} endAt 不晚於 startAt`);
      const count = completedCount(s);
      const eff = effective(s);
      if (s.isTemplate && (count > 0 || s.status !== SurveyStatus.Draft)) problems.push(`範本 ${s.id} 不應有回覆或非草稿狀態`);
      if ((eff === EffectiveStatus.Draft || eff === EffectiveStatus.NotStarted) && data.responses.some((r) => r.surveyId === s.id)) {
        problems.push(`${s.id} 狀態為 ${eff} 卻有回覆`);
      }
      if (!s.isTemplate && s.status !== SurveyStatus.Draft && !s.startAt) problems.push(`${s.id} 已發佈卻沒有 startAt`);
    }
    for (const r of data.responses) {
      const s = surveyById.get(r.surveyId);
      bad(`${r.id}.startedAt`, r.startedAt);
      if (r.status === ResponseStatus.Completed) {
        bad(`${r.id}.submittedAt`, r.submittedAt);
        if (!r.submittedAt || r.durationSeconds === undefined) { problems.push(`${r.id} 已完成但缺少 submittedAt/durationSeconds`); continue; }
        if (r.durationSeconds !== diffSeconds(r.startedAt, r.submittedAt)) problems.push(`${r.id} durationSeconds 與起訖不符`);
        if (r.durationSeconds < 0) problems.push(`${r.id} 填答時間為負`);
        if (r.submittedAt > baseDate) problems.push(`${r.id} 提交時間晚於基準日`);
        if (s?.startAt && r.startedAt < s.startAt) problems.push(`${r.id} 開始填答早於問卷開始時間`);
        if (s?.endAt && r.submittedAt > s.endAt) problems.push(`${r.id} 提交時間晚於問卷結束時間`);
        if (r.currentPageId) problems.push(`${r.id} 已完成不應有 currentPageId`);
      } else {
        if (r.submittedAt || r.durationSeconds !== undefined) problems.push(`${r.id} 暫存回覆不應有 submittedAt/durationSeconds`);
        if (!r.currentPageId) problems.push(`${r.id} 暫存回覆缺少 currentPageId`);
        if (s && effective(s) !== EffectiveStatus.Open) problems.push(`${r.id} 暫存回覆所屬問卷不是開放中`);
      }
    }
    add('日期格式、先後順序與狀態一致', problems, '所有日期為本地時間字串，起訖與狀態相符，Draft/未開始/範本無回覆');
  }

  // ── 額滿與上限 ──
  {
    const problems: string[] = [];
    for (const s of real) {
      if (s.maxResponses === undefined) continue;
      const n = completedCount(s);
      if (n > s.maxResponses) problems.push(`${s.id} 回收 ${n} 超過上限 ${s.maxResponses}`);
      if (effective(s) === EffectiveStatus.Full && n !== s.maxResponses) problems.push(`${s.id} 額滿但回收 ${n} ≠ 上限 ${s.maxResponses}`);
    }
    const full = real.filter((s) => effective(s) === EffectiveStatus.Full);
    add('額滿筆數恰等於上限', problems, `${full.length} 份額滿問卷：${full.map((s) => `${s.maxResponses}/${s.maxResponses}`).join('、')}`);
  }

  // ── 限填一次、匿名、Participation ──
  {
    const problems: string[] = [];
    for (const s of real.filter((x) => x.oneResponsePerUser)) {
      const parts = data.participations.filter((p) => p.surveyId === s.id).map((p) => p.userId);
      if (new Set(parts).size !== parts.length) problems.push(`${s.id} 限填一次但 Participation 重複`);
      const named = (completedBySurvey.get(s.id) ?? []).map((r) => r.respondentId).filter((id): id is string => id !== null);
      if (new Set(named).size !== named.length) problems.push(`${s.id} 限填一次但有人完成多次`);
    }
    add('限填一次無重複', problems, `${real.filter((s) => s.oneResponsePerUser).length} 份限填一次問卷皆無重複填答`);
  }
  {
    const problems: string[] = [];
    for (const r of data.responses) {
      const s = surveyById.get(r.surveyId);
      if (!s) continue;
      if (s.anonymous && r.respondentId !== null) problems.push(`${r.id}（匿名）respondentId 不是 null`);
      if (!s.anonymous && r.respondentId === null) problems.push(`${r.id}（記名）respondentId 為 null`);
      if (s.anonymous && !deptIds.has(r.departmentId)) problems.push(`${r.id}（匿名）未保留部門`);
    }
    add('匿名問卷 respondentId 皆為 null、保留部門', problems, `${data.responses.filter((r) => surveyById.get(r.surveyId)?.anonymous).length} 筆匿名回覆皆為 null`);
  }
  {
    const problems: string[] = [];
    for (const s of real) {
      const done = completedBySurvey.get(s.id) ?? [];
      const parts = data.participations.filter((p) => p.surveyId === s.id);
      if (done.length !== parts.length) problems.push(`${s.id} Completed ${done.length} ≠ Participation ${parts.length}`);
      if (!s.anonymous) {
        const a = new Set(done.map((r) => r.respondentId));
        if (parts.some((p) => !a.has(p.userId))) problems.push(`${s.id} Participation 與填答者不一致`);
      }
      const times = new Set(done.map((r) => r.submittedAt));
      if (parts.some((p) => !times.has(p.completedAt))) problems.push(`${s.id} Participation.completedAt 與提交時間不一致`);
      for (const p of parts) {
        const u = userById.get(p.userId);
        if (u && !isInAudience(s.audience, u)) problems.push(`${s.id} 的填答者 ${u.id} 不在對象內`);
      }
    }
    add('Participation 與 Completed 數一致、填答者在對象內', problems, `${data.participations.length} 筆 Participation = ${completed.length} 筆 Completed`);
  }

  // ── 答案：題型、驗證、隱藏題、必填 ──
  {
    const typeProblems: string[] = [];
    const hiddenProblems: string[] = [];
    const requiredProblems: string[] = [];
    const resumeProblems: string[] = [];
    for (const r of data.responses) {
      const s = surveyById.get(r.surveyId);
      if (!s) continue;
      const qById = new Map(questionsOf(s).map((q) => [q.id, q]));
      for (const [qid, a] of Object.entries(r.answers)) {
        const q = qById.get(qid);
        if (!q) continue;
        if (q.type === QuestionType.Statement) typeProblems.push(`${r.id} 對說明文字 ${qid} 有答案`);
        else if (a.type !== q.type) typeProblems.push(`${r.id}.${qid} 答案類型 ${a.type} ≠ 題型 ${q.type}`);
        else {
          const e = validateAnswer(q, a);
          if (e) typeProblems.push(`${r.id}.${qid}：${e.message}`);
        }
      }
      if (!sameAnswers(cleanHiddenAnswers(s.pages, r.answers), r.answers)) hiddenProblems.push(`${r.id} 含隱藏題或被跳過頁的答案`);

      if (r.status === ResponseStatus.Completed) {
        const errors = validateAllVisible(s.pages, r.answers);
        if (Object.keys(errors).length > 0) typeProblems.push(`${r.id} 提交前重驗失敗：${Object.values(errors)[0].message}`);
        const { visibleQuestionIds } = resolveVisibility(s.pages, r.answers);
        for (const q of questionsOf(s)) {
          if (q.required && isReal(q) && visibleQuestionIds.has(q.id) && !isAnswered(r.answers[q.id])) {
            requiredProblems.push(`${r.id} 必填題 ${q.id} 未答`);
          }
        }
      } else {
        const idx = s.pages.findIndex((p) => p.id === r.currentPageId);
        const allowed = new Set(s.pages.slice(0, Math.max(idx, 0)).flatMap((p) => p.questions.map((q) => q.id)));
        for (const qid of Object.keys(r.answers)) if (!allowed.has(qid)) resumeProblems.push(`${r.id} 含目前頁之後的答案 ${qid}`);
        if (Object.keys(r.answers).length === 0) resumeProblems.push(`${r.id} 暫存回覆沒有任何答案`);
      }
    }
    add('答案符合題型與驗證規則', typeProblems, `${data.responses.length} 筆回覆的答案皆通過 validateAnswer / validateAllVisible`);
    add('隱藏題與被跳過頁無答案', hiddenProblems, '條件顯示未滿足與被跳過頁的答案皆已清除');
    add('必填題皆已作答', requiredProblems, '所有已完成回覆的可見必填題皆有答案');
    add('暫存回覆只含目前頁之前的答案', resumeProblems, `${inProgress.length} 筆暫存回覆皆可從 currentPageId 續填`);
  }

  // ── 問卷結構與生命週期 ──
  {
    const logicProblems: string[] = [];
    for (const s of data.surveys) {
      for (const issue of validateLogicReferences(s.pages)) logicProblems.push(`${s.id}：${issue.message}`);
    }
    add('條件與跳題引用有效', logicProblems, `${data.surveys.length} 份問卷的 visibleWhen 與 jumpTo 引用皆有效`);

    const publishProblems: string[] = [];
    for (const s of data.surveys) {
      if (s.status === SurveyStatus.Draft && !s.isTemplate) continue;
      for (const issue of validateForPublish(s)) publishProblems.push(`${s.id}：${issue.message}`);
    }
    const failingDrafts = real.filter((s) => s.status === SurveyStatus.Draft && validateForPublish(s).length > 0).length;
    add('非草稿問卷與範本通過發佈前檢查', publishProblems, `通過；另有 ${failingDrafts} 份草稿刻意未完成（供示範發佈前檢查）`);
  }
  {
    const problems: string[] = [];
    for (const s of real.filter((x) => x.status === SurveyStatus.Published)) {
      const eff = effective(s);
      const candidates = data.users.filter((u) => u.role === Role.Respondent && isInAudience(s.audience, u));
      const free = candidates.find((u) => !data.participations.some((p) => p.surveyId === s.id && p.userId === u.id));
      const outsider = data.users.find((u) => u.role === Role.Respondent && !isInAudience(s.audience, u));
      const check = (user: { id: string; departmentId: string } | undefined, hasParticipated: boolean) =>
        user ? checkCanRespond(s, { now, completedCount: completedCount(s), user, hasParticipated }) : null;
      const ok = check(free, false);
      const expectedCode = eff === EffectiveStatus.NotStarted ? 'NOT_STARTED' : eff === EffectiveStatus.Ended ? 'ENDED' : eff === EffectiveStatus.Full ? 'FULL' : null;
      if (ok) {
        if (expectedCode === null && !ok.ok) problems.push(`${s.id} 開放中但未填者無法填答：${ok.ok ? '' : ok.message}`);
        if (expectedCode !== null && (ok.ok || ok.code !== expectedCode)) problems.push(`${s.id} 有效狀態 ${eff} 與 checkCanRespond 不一致`);
      }
      if (eff === EffectiveStatus.Open && s.audience.type !== AudienceType.All && outsider) {
        const blocked = check(outsider, false);
        if (blocked?.ok) problems.push(`${s.id} 對象外的使用者竟可填答`);
      }
    }
    add('有效狀態與 checkCanRespond 一致', problems, 'Open 可填；未開始、已逾期、已額滿各自回傳對應原因；對象外無權限');
  }

  // ── 各情況至少 3 筆 ──
  {
    const eff = (e: EffectiveStatus) => real.filter((s) => effective(s) === e).length;
    addCase('情況：問卷狀態 Draft', eff(EffectiveStatus.Draft));
    addCase('情況：問卷狀態 Published（開放中）', eff(EffectiveStatus.Open));
    addCase('情況：未開始', eff(EffectiveStatus.NotStarted));
    addCase('情況：已逾期', eff(EffectiveStatus.Ended));
    addCase('情況：Closed', eff(EffectiveStatus.Closed));
    addCase('情況：Archived', eff(EffectiveStatus.Archived));
    addCase('情況：已額滿', eff(EffectiveStatus.Full));
    addCase('情況：匿名問卷', real.filter((s) => s.anonymous).length);
    addCase('情況：記名問卷', real.filter((s) => !s.anonymous).length);
    addCase('情況：限填一次', real.filter((s) => s.oneResponsePerUser).length);
    addCase('情況：多頁問卷', real.filter((s) => s.pages.length > 1).length);
    addCase('情況：條件顯示', real.filter((s) => questionsOf(s).some((q) => q.visibleWhen)).length);
    addCase('情況：跳題', real.filter((s) => questionsOf(s).some((q) => q.options?.some((o) => o.jumpTo !== undefined))).length);
    addCase('情況：系統範本', data.surveys.filter((s) => s.isTemplate).length);
    for (const type of Object.values(QuestionType)) {
      addCase(`題型 ${type} 出現的問卷數`, real.filter((s) => questionsOf(s).some((q) => q.type === type)).length);
    }
    addCase('情況：InProgress 暫存回覆', inProgress.length);
    addCase('情況：填答時間 < 30 秒', completed.filter((r) => (r.durationSeconds ?? 999) < 30).length);
    addCase('情況：全部非必填題都未答', completed.filter((r) => {
      const s = surveyById.get(r.surveyId);
      if (!s) return false;
      const { visibleQuestionIds } = resolveVisibility(s.pages, r.answers);
      const optional = questionsOf(s).filter((q) => isReal(q) && !q.required && visibleQuestionIds.has(q.id));
      return optional.length > 0 && optional.every((q) => !isAnswered(r.answers[q.id]));
    }).length);
    addCase('情況：超長文字回覆（≥ 1,000 字）', completed.filter((r) =>
      Object.values(r.answers).some((a) => a.type === QuestionType.LongText && [...a.value].length >= 1000)).length);
    {
      let combos = 0;
      const detail: string[] = [];
      for (const s of real.filter((x) => x.anonymous)) {
        const byDept = new Map<string, number>();
        for (const r of completedBySurvey.get(s.id) ?? []) byDept.set(r.departmentId, (byDept.get(r.departmentId) ?? 0) + 1);
        for (const [d, n] of byDept) if (n < 3) { combos++; detail.push(`${s.id.replace(/^s-/, '')}×${data.departments.find((x) => x.id === d)?.name}(${n})`); }
      }
      results.push({ name: '情況：匿名保護被觸發的「問卷×部門」組合', passed: combos >= MIN_CASE, detail: `${combos} 組（至少 ${MIN_CASE}）：${sample(detail, 4)}` });
    }
    addCase('情況：稽核紀錄', data.auditLogs.length);
  }

  // ── 規模與擬真度 ──
  results.push({
    name: `回覆總數 ≤ ${MAX_MOCK_RESPONSES}`,
    passed: data.responses.length <= MAX_MOCK_RESPONSES,
    detail: `${data.responses.length} 筆（Completed ${completed.length}、InProgress ${inProgress.length}）`,
  });
  {
    const problems: string[] = [];
    const weekdayShare = completed.filter((r) => {
      const d = parseLocal(r.submittedAt ?? '')?.getDay();
      return d !== undefined && d !== 0 && d !== 6;
    }).length / Math.max(completed.length, 1);
    if (weekdayShare < 0.8) problems.push(`工作日比例過低：${(weekdayShare * 100).toFixed(1)}%`);
    for (const s of real) {
      const done = completedBySurvey.get(s.id) ?? [];
      if (done.length >= 20) {
        const days = new Set(done.map((r) => (r.submittedAt ?? '').slice(0, 10))).size;
        if (days < 6) problems.push(`${s.id} 的 ${done.length} 筆回覆只分散在 ${days} 天`);
      }
    }
    add('回覆日期分散且工作日較多', problems, `工作日占 ${(weekdayShare * 100).toFixed(1)}%，各問卷回覆分散在起訖期間內`);
  }
  {
    const problems: string[] = [];
    const npsValues: number[] = [];
    const ratingValues: number[] = [];
    for (const r of completed) {
      for (const a of Object.values(r.answers)) {
        if (a.type === QuestionType.NPS) npsValues.push(a.value);
        if (a.type === QuestionType.Rating) ratingValues.push(a.value);
      }
    }
    const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / Math.max(xs.length, 1);
    const promoters = npsValues.filter((v) => v >= 9).length;
    const detractors = npsValues.filter((v) => v <= 6).length;
    const nps = Math.round(((promoters - detractors) / Math.max(npsValues.length, 1)) * 100);
    if (new Set(npsValues).size < 8) problems.push('NPS 分數種類太少');
    if (mean(npsValues) < 5.5 || mean(npsValues) > 8.5) problems.push(`NPS 平均 ${mean(npsValues).toFixed(2)} 不合理`);
    if (nps < -40 || nps > 50) problems.push(`整體 NPS ${nps} 不合理`);
    if (mean(ratingValues) < 3 || mean(ratingValues) > 4.4) problems.push(`評分平均 ${mean(ratingValues).toFixed(2)} 不合理`);
    add('NPS 與評分分布合理', problems, `NPS 平均 ${mean(npsValues).toFixed(2)}（推薦者 ${promoters}、批評者 ${detractors}，NPS ${nps}）；評分平均 ${mean(ratingValues).toFixed(2)}`);
  }

  // ── 決定性：同種子與基準日兩次產生完全相同 ──
  if (options.checkDeterminism !== false) {
    const a = JSON.stringify(generateSeedData(data.meta.seed, data.meta.baseDate));
    const b = JSON.stringify(generateSeedData(data.meta.seed, data.meta.baseDate));
    const current = JSON.stringify(data);
    results.push({
      name: '同種子與基準日兩次產生結果完全相同',
      passed: a === b && a === current,
      detail: a === b && a === current ? `三份 JSON 完全一致（${a.length.toLocaleString()} 字元）` : '重新產生的結果與目前資料不一致',
    });
  }

  // ── 規模估算 ──
  {
    const bytes = JSON.stringify(data).length;
    results.push({
      name: '資料大小估算（記憶體 JSON）',
      passed: bytes < 2_000_000,
      detail: `約 ${(bytes / 1024).toFixed(0)} KB；問卷 ${data.surveys.length}、回覆 ${data.responses.length}、Participation ${data.participations.length}、稽核 ${data.auditLogs.length}、使用者 ${data.users.length}`,
    });
  }

  // ── P1：產生與驗證全程零次寫入 ──
  if (options.writeCount) {
    const duringValidate = options.writeCount() - writesAtStart;
    const total = (options.writesDuringLoad ?? 0) + duringValidate;
    results.push({
      name: '產生與驗證全程對 localStorage 寫入 0 次（P1）',
      passed: total === 0,
      detail: `載入期間 ${options.writesDuringLoad ?? 0} 次、驗證期間 ${duringValidate} 次`,
    });
  }

  return results;
}
