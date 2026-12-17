/**
 * 條件顯示與跳題邏輯（純函式，無 React 相依）。
 * - visibleWhen：只能引用「前面頁或同頁較上方」的題目。
 * - 跳題：選項 jumpTo = pageId 或 END，只能往後跳；同頁多個命中時由上而下第一個生效。
 */
import type {
  AnswerValue,
  Answers,
  Condition,
  Id,
  JumpTarget,
  Page,
  Question,
} from './types';
import { ConditionMatch, ConditionOperator, JUMP_END, MAX_CONDITIONS, QuestionType } from './types';

// ───────────── 答案是否已作答 ─────────────

/** 答案是否算「已作答」（空字串、空陣列、空矩陣、NaN 皆視為未作答） */
export function isAnswered(answer: AnswerValue | undefined): boolean {
  if (!answer) return false;
  switch (answer.type) {
    case QuestionType.SingleChoice:
    case QuestionType.Dropdown:
      return typeof answer.value === 'string' && answer.value !== '';
    case QuestionType.MultipleChoice:
    case QuestionType.Ranking:
      return Array.isArray(answer.value) && answer.value.length > 0;
    case QuestionType.ShortText:
    case QuestionType.LongText:
      return typeof answer.value === 'string' && answer.value.trim() !== '';
    case QuestionType.Date:
      return typeof answer.value === 'string' && answer.value !== '';
    case QuestionType.Number:
    case QuestionType.Rating:
    case QuestionType.NPS:
      return typeof answer.value === 'number' && Number.isFinite(answer.value);
    case QuestionType.Matrix:
      return !!answer.value && Object.keys(answer.value).length > 0;
    default:
      return false;
  }
}

// ───────────── 條件顯示 ─────────────

function toNumber(v: unknown): number | null {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (typeof v === 'string' && v.trim() !== '') {
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

/** 以條件的運算子判斷單一條件。未作答時：只有 notEquals、notAnswered 為真。 */
export function evaluateCondition(condition: Condition, answers: Answers): boolean {
  const answer = answers[condition.questionId];
  const answered = isAnswered(answer);
  const { operator, value } = condition;

  if (operator === ConditionOperator.Answered) return answered;
  if (operator === ConditionOperator.NotAnswered) return !answered;
  if (!answered || !answer) return operator === ConditionOperator.NotEquals;

  switch (operator) {
    case ConditionOperator.Equals:
      return matchesEquals(answer, value);
    case ConditionOperator.NotEquals:
      return !matchesEquals(answer, value);
    case ConditionOperator.Contains:
      return matchesContains(answer, value);
    case ConditionOperator.GreaterThan:
    case ConditionOperator.LessThan: {
      const cmp = compareOrdered(answer, value);
      if (cmp === null) return false;
      return operator === ConditionOperator.GreaterThan ? cmp > 0 : cmp < 0;
    }
    default:
      return false;
  }
}

/** equals：單選/下拉比對選項 Id；複選＝只選了該項；文字比對全文；數值類比對數字；日期比對字串。 */
function matchesEquals(answer: AnswerValue, value: Condition['value']): boolean {
  switch (answer.type) {
    case QuestionType.SingleChoice:
    case QuestionType.Dropdown:
      return answer.value === value;
    case QuestionType.MultipleChoice:
      return answer.value.length === 1 && answer.value[0] === value;
    case QuestionType.ShortText:
    case QuestionType.LongText:
    case QuestionType.Date:
      return answer.value === value;
    case QuestionType.Number:
    case QuestionType.Rating:
    case QuestionType.NPS: {
      const n = toNumber(value);
      return n !== null && answer.value === n;
    }
    default:
      return false;
  }
}

/** contains：複選/排序含該選項；單選/下拉等同 equals；文字為子字串（不分大小寫）。 */
function matchesContains(answer: AnswerValue, value: Condition['value']): boolean {
  switch (answer.type) {
    case QuestionType.MultipleChoice:
    case QuestionType.Ranking:
      return typeof value === 'string' && answer.value.includes(value);
    case QuestionType.SingleChoice:
    case QuestionType.Dropdown:
      return answer.value === value;
    case QuestionType.ShortText:
    case QuestionType.LongText:
      return (
        value !== null &&
        String(value) !== '' &&
        answer.value.toLowerCase().includes(String(value).toLowerCase())
      );
    default:
      return false;
  }
}

/** 數值題比較數字；日期題比較 yyyy-MM-dd 字串；其他題型無大小之分，回傳 null。 */
function compareOrdered(answer: AnswerValue, value: Condition['value']): number | null {
  switch (answer.type) {
    case QuestionType.Number:
    case QuestionType.Rating:
    case QuestionType.NPS: {
      const n = toNumber(value);
      return n === null ? null : answer.value - n;
    }
    case QuestionType.Date:
      if (typeof value !== 'string' || value === '') return null;
      return answer.value < value ? -1 : answer.value > value ? 1 : 0;
    default:
      return null;
  }
}

/**
 * 題目是否可見。沒有 visibleWhen 或條件為空 → 可見。
 * 注意：這裡只看傳入的 answers；來源題若本身被隱藏，呼叫端須先清掉它的答案
 * （resolveVisibility / cleanHiddenAnswers 會逐題處理）。
 */
export function isQuestionVisible(question: Question, answers: Answers): boolean {
  const vw = question.visibleWhen;
  if (!vw || vw.conditions.length === 0) return true;
  const results = vw.conditions.map((c) => evaluateCondition(c, answers));
  return vw.match === ConditionMatch.Any ? results.some(Boolean) : results.every(Boolean);
}

// ───────────── 跳題與路徑 ─────────────

/** 頁面內逐題判斷可見性（上方被隱藏的題目答案視為空），回傳可見題與有效答案副本。 */
function resolvePage(page: Page, answers: Answers): { visible: Question[]; effective: Answers } {
  const effective: Answers = { ...answers };
  const visible: Question[] = [];
  for (const q of page.questions) {
    if (isQuestionVisible(q, effective)) visible.push(q);
    else delete effective[q.id];
  }
  return { visible, effective };
}

function jumpTargetOf(question: Question, answer: AnswerValue | undefined): JumpTarget | undefined {
  if (!answer || !question.options) return undefined;
  if (answer.type !== QuestionType.SingleChoice && answer.type !== QuestionType.Dropdown) {
    return undefined;
  }
  return question.options.find((o) => o.id === answer.value)?.jumpTo;
}

function nextPageIdIn(
  pages: Page[],
  pageIndex: number,
  visible: Question[],
  effective: Answers,
): JumpTarget {
  for (const q of visible) {
    const target = jumpTargetOf(q, effective[q.id]);
    if (target === undefined) continue;
    if (target === JUMP_END) return JUMP_END;
    const idx = pages.findIndex((p) => p.id === target);
    // 只能往後跳；無效目標（不存在或往回）忽略，避免無限迴圈
    if (idx > pageIndex) return target;
  }
  const next = pages[pageIndex + 1];
  return next ? next.id : JUMP_END;
}

/**
 * 依目前頁的「可見題」答案與選項 jumpTo 決定下一頁。
 * 同頁多個跳題命中 → 由上而下第一個；未命中 → 下一頁；最後一頁或 END → 'END'。
 * 目前頁不存在時回傳 'END'。
 */
export function getNextPageId(pages: Page[], currentPageId: Id, answers: Answers): JumpTarget {
  const idx = pages.findIndex((p) => p.id === currentPageId);
  if (idx < 0) return JUMP_END;
  const { visible, effective } = resolvePage(pages[idx], answers);
  return nextPageIdIn(pages, idx, visible, effective);
}

export interface VisibilityResult {
  /** 實際會經過的頁 id（依序） */
  path: Id[];
  /** 路徑上所有可見題的 id */
  visibleQuestionIds: Set<Id>;
  /** 清除隱藏題與被跳過頁之後的答案 */
  answers: Answers;
}

/** 從第一頁走完整條路徑，同時算出可見題與清理後的答案。 */
export function resolveVisibility(pages: Page[], answers: Answers): VisibilityResult {
  const path: Id[] = [];
  const visibleQuestionIds = new Set<Id>();
  const cleaned: Answers = {};
  const visited = new Set<Id>();
  let working: Answers = { ...answers };

  let idx = pages.length > 0 ? 0 : -1;
  while (idx >= 0 && idx < pages.length && !visited.has(pages[idx].id)) {
    const page = pages[idx];
    visited.add(page.id);
    path.push(page.id);
    const { visible, effective } = resolvePage(page, working);
    working = effective;
    for (const q of visible) {
      visibleQuestionIds.add(q.id);
      if (q.type !== QuestionType.Statement && working[q.id]) cleaned[q.id] = working[q.id];
    }
    const next = nextPageIdIn(pages, idx, visible, working);
    const nextIdx = next === JUMP_END ? -1 : pages.findIndex((p) => p.id === next);
    // 被跳過的頁（含 END 之後的頁）答案視為空，避免殘留答案影響後面題目的可見性
    const skipUntil = nextIdx < 0 ? pages.length : nextIdx;
    for (let i = idx + 1; i < skipUntil; i++) {
      for (const sq of pages[i].questions) delete working[sq.id];
    }
    idx = nextIdx;
  }
  return { path, visibleQuestionIds, answers: cleaned };
}

/** 從第一頁依答案走完整條路徑，回傳經過的頁 id。 */
export function getVisiblePath(pages: Page[], answers: Answers): Id[] {
  return resolveVisibility(pages, answers).path;
}

// ───────────── 引用驗證 ─────────────

export const LogicIssueCode = {
  ConditionTooMany: 'CONDITION_TOO_MANY',
  ConditionRefNotFound: 'CONDITION_REF_NOT_FOUND',
  ConditionRefNotBefore: 'CONDITION_REF_NOT_BEFORE',
  ConditionRefStatement: 'CONDITION_REF_STATEMENT',
  ConditionOperatorInvalid: 'CONDITION_OPERATOR_INVALID',
  ConditionValueMissing: 'CONDITION_VALUE_MISSING',
  ConditionOptionNotFound: 'CONDITION_OPTION_NOT_FOUND',
  JumpTargetNotFound: 'JUMP_TARGET_NOT_FOUND',
  JumpNotForward: 'JUMP_NOT_FORWARD',
  JumpTypeInvalid: 'JUMP_TYPE_INVALID',
} as const;
export type LogicIssueCode = (typeof LogicIssueCode)[keyof typeof LogicIssueCode];

export interface LogicIssue {
  code: LogicIssueCode;
  message: string;
  pageId: Id;
  questionId: Id;
  optionId?: Id;
}

const OPERATORS: readonly string[] = Object.values(ConditionOperator);
const OPTION_REF_TYPES: readonly string[] = [
  QuestionType.SingleChoice,
  QuestionType.MultipleChoice,
  QuestionType.Dropdown,
];

/**
 * 驗證條件與跳題引用：
 * - 條件最多 5 個；引用的題目必須存在、位於前面頁或同頁較上方、且不是說明題；
 *   運算子合法、需要值的運算子要有值、選擇題的比對值必須是該題的選項。
 * - 跳題只允許在單選/下拉的選項上；目標必須是 END 或「之後的頁」。
 * 回傳全部問題，不是遇錯即停。
 */
export function validateLogicReferences(pages: Page[]): LogicIssue[] {
  const issues: LogicIssue[] = [];
  const pageIndexById = new Map<Id, number>();
  pages.forEach((p, i) => pageIndexById.set(p.id, i));

  // questionId → 順序位置（頁序 * 大數 + 題序），用來判斷「前面」
  const position = new Map<Id, { page: number; index: number; question: Question }>();
  pages.forEach((p, pi) =>
    p.questions.forEach((q, qi) => {
      if (!position.has(q.id)) position.set(q.id, { page: pi, index: qi, question: q });
    }),
  );

  pages.forEach((page, pi) => {
    page.questions.forEach((q, qi) => {
      const label = q.title.trim() || '（未命名題目）';

      // 條件顯示
      const vw = q.visibleWhen;
      if (vw) {
        if (vw.conditions.length > MAX_CONDITIONS) {
          issues.push({
            code: LogicIssueCode.ConditionTooMany,
            message: `題目「${label}」的顯示條件最多 ${MAX_CONDITIONS} 個`,
            pageId: page.id,
            questionId: q.id,
          });
        }
        for (const c of vw.conditions) {
          const base = { pageId: page.id, questionId: q.id };
          if (!OPERATORS.includes(c.operator)) {
            issues.push({
              ...base,
              code: LogicIssueCode.ConditionOperatorInvalid,
              message: `題目「${label}」的顯示條件使用了不支援的運算子`,
            });
          }
          const ref = position.get(c.questionId);
          if (!ref) {
            issues.push({
              ...base,
              code: LogicIssueCode.ConditionRefNotFound,
              message: `題目「${label}」的顯示條件引用了不存在的題目`,
            });
            continue;
          }
          const isBefore = ref.page < pi || (ref.page === pi && ref.index < qi);
          if (!isBefore) {
            issues.push({
              ...base,
              code: LogicIssueCode.ConditionRefNotBefore,
              message: `題目「${label}」的顯示條件只能引用前面頁或同頁較上方的題目`,
            });
            continue;
          }
          if (ref.question.type === QuestionType.Statement) {
            issues.push({
              ...base,
              code: LogicIssueCode.ConditionRefStatement,
              message: `題目「${label}」的顯示條件不可引用說明文字`,
            });
            continue;
          }
          const needsValue =
            c.operator !== ConditionOperator.Answered && c.operator !== ConditionOperator.NotAnswered;
          if (needsValue && (c.value === null || c.value === undefined || c.value === '')) {
            issues.push({
              ...base,
              code: LogicIssueCode.ConditionValueMissing,
              message: `題目「${label}」的顯示條件缺少比對值`,
            });
          } else if (
            needsValue &&
            OPTION_REF_TYPES.includes(ref.question.type) &&
            (c.operator === ConditionOperator.Equals ||
              c.operator === ConditionOperator.NotEquals ||
              c.operator === ConditionOperator.Contains) &&
            !(ref.question.options ?? []).some((o) => o.id === c.value)
          ) {
            issues.push({
              ...base,
              code: LogicIssueCode.ConditionOptionNotFound,
              message: `題目「${label}」的顯示條件比對的選項不存在於被引用的題目`,
            });
          }
        }
      }

      // 跳題
      for (const opt of q.options ?? []) {
        if (opt.jumpTo === undefined) continue;
        const base = { pageId: page.id, questionId: q.id, optionId: opt.id };
        if (q.type !== QuestionType.SingleChoice && q.type !== QuestionType.Dropdown) {
          issues.push({
            ...base,
            code: LogicIssueCode.JumpTypeInvalid,
            message: `題目「${label}」的選項設定了跳題，但只有單選與下拉題支援跳題`,
          });
          continue;
        }
        if (opt.jumpTo === JUMP_END) continue;
        const targetIdx = pageIndexById.get(opt.jumpTo);
        if (targetIdx === undefined) {
          issues.push({
            ...base,
            code: LogicIssueCode.JumpTargetNotFound,
            message: `題目「${label}」的選項「${opt.label}」跳到不存在的頁面`,
          });
        } else if (targetIdx <= pi) {
          issues.push({
            ...base,
            code: LogicIssueCode.JumpNotForward,
            message: `題目「${label}」的選項「${opt.label}」只能往後跳，不能跳回目前頁或前面的頁`,
          });
        }
      }
    });
  });

  return issues;
}
