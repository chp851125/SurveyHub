/**
 * 答案驗證（S9，純函式）。
 * 只檢查「可見題」；隱藏題不檢查必填，且答案會被清除（cleanHiddenAnswers）。
 */
import { isAnswered, isQuestionVisible, resolveVisibility } from './logic';
import type { AnswerValue, Answers, Id, Page, Question } from './types';
import { QuestionType, TextFormat } from './types';

export const AnswerErrorCode = {
  Required: 'REQUIRED',
  TypeMismatch: 'TYPE_MISMATCH',
  TextTooShort: 'TEXT_TOO_SHORT',
  TextTooLong: 'TEXT_TOO_LONG',
  FormatInvalid: 'FORMAT_INVALID',
  NumberInvalid: 'NUMBER_INVALID',
  NumberNotInteger: 'NUMBER_NOT_INTEGER',
  NumberTooSmall: 'NUMBER_TOO_SMALL',
  NumberTooLarge: 'NUMBER_TOO_LARGE',
  DateInvalid: 'DATE_INVALID',
  DateTooEarly: 'DATE_TOO_EARLY',
  DateTooLate: 'DATE_TOO_LATE',
  OptionInvalid: 'OPTION_INVALID',
  SelectionTooFew: 'SELECTION_TOO_FEW',
  SelectionTooMany: 'SELECTION_TOO_MANY',
  OtherTextRequired: 'OTHER_TEXT_REQUIRED',
  RatingInvalid: 'RATING_INVALID',
  NpsInvalid: 'NPS_INVALID',
  MatrixInvalid: 'MATRIX_INVALID',
  RankingInvalid: 'RANKING_INVALID',
} as const;
export type AnswerErrorCode = (typeof AnswerErrorCode)[keyof typeof AnswerErrorCode];

export interface AnswerError {
  code: AnswerErrorCode;
  /** 繁體中文，可直接顯示 */
  message: string;
}

/** questionId → 錯誤；空物件代表通過 */
export type PageErrors = Record<Id, AnswerError>;

const err = (code: AnswerErrorCode, message: string): AnswerError => ({ code, message });

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_RE = /^\+?[0-9][0-9\-\s()]{5,18}[0-9]$/;

function isValidUrl(value: string): boolean {
  if (/\s/.test(value)) return false;
  try {
    const u = new URL(value);
    return (u.protocol === 'http:' || u.protocol === 'https:') && u.hostname.includes('.');
  } catch {
    return false;
  }
}

/** yyyy-MM-dd 且為真實存在的日期（2/30 不合法） */
export function isValidDateString(value: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const dt = new Date(Date.UTC(y, mo - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d;
}

function charLength(s: string): number {
  return [...s].length;
}

function checkText(q: Question, value: string): AnswerError | null {
  const v = q.validation;
  const len = charLength(value);
  if (v?.minLength !== undefined && len < v.minLength) {
    return err(AnswerErrorCode.TextTooShort, `至少需輸入 ${v.minLength} 個字`);
  }
  if (v?.maxLength !== undefined && len > v.maxLength) {
    return err(AnswerErrorCode.TextTooLong, `最多只能輸入 ${v.maxLength} 個字`);
  }
  const trimmed = value.trim();
  if (v?.format === TextFormat.Email && !EMAIL_RE.test(trimmed)) {
    return err(AnswerErrorCode.FormatInvalid, '請輸入有效的 Email');
  }
  if (v?.format === TextFormat.Phone && !PHONE_RE.test(trimmed)) {
    return err(AnswerErrorCode.FormatInvalid, '請輸入有效的電話號碼');
  }
  if (v?.format === TextFormat.Url && !isValidUrl(trimmed)) {
    return err(AnswerErrorCode.FormatInvalid, '請輸入有效的網址（http 或 https 開頭）');
  }
  return null;
}

function checkNumber(q: Question, value: number): AnswerError | null {
  const v = q.validation;
  if (!Number.isFinite(value)) return err(AnswerErrorCode.NumberInvalid, '請輸入有效的數字');
  if (v?.integerOnly && !Number.isInteger(value)) {
    return err(AnswerErrorCode.NumberNotInteger, '請輸入整數');
  }
  if (v?.min !== undefined && value < v.min) {
    return err(AnswerErrorCode.NumberTooSmall, `數值不可小於 ${v.min}`);
  }
  if (v?.max !== undefined && value > v.max) {
    return err(AnswerErrorCode.NumberTooLarge, `數值不可大於 ${v.max}`);
  }
  return null;
}

function checkDate(q: Question, value: string): AnswerError | null {
  const v = q.validation;
  if (!isValidDateString(value)) return err(AnswerErrorCode.DateInvalid, '請輸入有效的日期');
  if (v?.minDate && value < v.minDate) {
    return err(AnswerErrorCode.DateTooEarly, `日期不可早於 ${v.minDate}`);
  }
  if (v?.maxDate && value > v.maxDate) {
    return err(AnswerErrorCode.DateTooLate, `日期不可晚於 ${v.maxDate}`);
  }
  return null;
}

function otherNeedsText(q: Question, selected: Id[], otherText: string | undefined): boolean {
  const otherIds = (q.options ?? []).filter((o) => o.isOther).map((o) => o.id);
  return selected.some((id) => otherIds.includes(id)) && (otherText ?? '').trim() === '';
}

/**
 * 驗證單一題目的答案（S9）。回傳第一個錯誤；通過回傳 null。
 * 說明文字（Statement）永遠通過。未作答只檢查必填。
 * 不處理可見性：隱藏題請由呼叫端略過（validatePage 已處理）。
 */
export function validateAnswer(question: Question, answer: AnswerValue | undefined): AnswerError | null {
  if (question.type === QuestionType.Statement) return null;

  if (!isAnswered(answer) || !answer) {
    return question.required ? err(AnswerErrorCode.Required, '此題為必填') : null;
  }
  if (answer.type !== question.type) {
    return err(AnswerErrorCode.TypeMismatch, '答案與題型不符');
  }

  const optionIds = new Set((question.options ?? []).map((o) => o.id));
  const v = question.validation;

  switch (answer.type) {
    case QuestionType.ShortText:
    case QuestionType.LongText:
      return checkText(question, answer.value);
    case QuestionType.Number:
      return checkNumber(question, answer.value);
    case QuestionType.Date:
      return checkDate(question, answer.value);
    case QuestionType.SingleChoice:
    case QuestionType.Dropdown:
      if (!optionIds.has(answer.value)) return err(AnswerErrorCode.OptionInvalid, '請選擇有效的選項');
      if (otherNeedsText(question, [answer.value], answer.otherText)) {
        return err(AnswerErrorCode.OtherTextRequired, '請填寫「其他」的說明');
      }
      return null;
    case QuestionType.MultipleChoice: {
      if (answer.value.some((id) => !optionIds.has(id)) || new Set(answer.value).size !== answer.value.length) {
        return err(AnswerErrorCode.OptionInvalid, '請選擇有效的選項');
      }
      if (v?.minSelections !== undefined && answer.value.length < v.minSelections) {
        return err(AnswerErrorCode.SelectionTooFew, `至少需選擇 ${v.minSelections} 項`);
      }
      if (v?.maxSelections !== undefined && answer.value.length > v.maxSelections) {
        return err(AnswerErrorCode.SelectionTooMany, `最多只能選擇 ${v.maxSelections} 項`);
      }
      if (otherNeedsText(question, answer.value, answer.otherText)) {
        return err(AnswerErrorCode.OtherTextRequired, '請填寫「其他」的說明');
      }
      return null;
    }
    case QuestionType.Rating: {
      const min = question.scale?.min ?? 1;
      const max = question.scale?.max ?? 5;
      if (!Number.isInteger(answer.value) || answer.value < min || answer.value > max) {
        return err(AnswerErrorCode.RatingInvalid, `評分需為 ${min} 到 ${max} 之間的整數`);
      }
      return null;
    }
    case QuestionType.NPS:
      if (!Number.isInteger(answer.value) || answer.value < 0 || answer.value > 10) {
        return err(AnswerErrorCode.NpsInvalid, '請選擇 0 到 10 之間的整數');
      }
      return null;
    case QuestionType.Matrix: {
      const rows = question.rows ?? [];
      const colIds = new Set((question.columns ?? []).map((c) => c.id));
      const rowIds = new Set(rows.map((r) => r.id));
      const entries = Object.entries(answer.value);
      if (entries.some(([r, c]) => !rowIds.has(r) || !colIds.has(c))) {
        return err(AnswerErrorCode.MatrixInvalid, '矩陣答案包含無效的列或欄');
      }
      if (question.required && rows.some((r) => !(r.id in answer.value))) {
        return err(AnswerErrorCode.Required, '請完成每一列');
      }
      return null;
    }
    case QuestionType.Ranking:
      if (
        answer.value.some((id) => !optionIds.has(id)) ||
        new Set(answer.value).size !== answer.value.length
      ) {
        return err(AnswerErrorCode.RankingInvalid, '排序包含無效或重複的選項');
      }
      if (answer.value.length !== optionIds.size) {
        return err(AnswerErrorCode.RankingInvalid, '請為所有選項排序');
      }
      return null;
    default:
      return null;
  }
}

/**
 * 驗證單頁：只檢查可見題（逐題判斷，上方被隱藏的題目答案視為空）。
 * 傳入的 answers 應已清除前面頁的隱藏答案（cleanHiddenAnswers）。
 */
export function validatePage(page: Page, answers: Answers): PageErrors {
  const errors: PageErrors = {};
  const effective: Answers = { ...answers };
  for (const q of page.questions) {
    if (!isQuestionVisible(q, effective)) {
      delete effective[q.id];
      continue;
    }
    const e = validateAnswer(q, effective[q.id]);
    if (e) errors[q.id] = e;
  }
  return errors;
}

/** 提交前重驗（S10）：沿著實際路徑驗證所有可見題；被跳過的頁不檢查。 */
export function validateAllVisible(pages: Page[], answers: Answers): PageErrors {
  const { path, answers: cleaned } = resolveVisibility(pages, answers);
  const errors: PageErrors = {};
  for (const pageId of path) {
    const page = pages.find((p) => p.id === pageId);
    if (page) Object.assign(errors, validatePage(page, cleaned));
  }
  return errors;
}

/** 清除隱藏題與被跳過頁的答案（S9）。回傳新物件，不修改輸入。 */
export function cleanHiddenAnswers(pages: Page[], answers: Answers): Answers {
  return resolveVisibility(pages, answers).answers;
}
