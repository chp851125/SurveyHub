/**
 * 問卷定義 DSL：用「題目 key」撰寫問卷，build 時轉成確定性的 Id，
 * 並把 showIf / 跳題的引用（選項序號、頁碼）解析成真正的 Id。
 */
import type {
  Audience,
  ConditionMatch,
  ConditionOperator,
  Id,
  Page,
  Question,
  QuestionOption,
  QuestionValidation,
  RatingScale,
  Survey,
  SurveyStatus,
} from '../../domain/types';
import { ConditionMatch as CM, JUMP_END, QuestionType } from '../../domain/types';

/** 產生答案時的提示（只影響 seed 產生，不屬於問卷結構） */
export interface Hint {
  /** 選項依「最好 → 最差」排列，答案隨滿意度潛變數變動 */
  ordinal?: boolean;
  /** ordinal 的中心索引、受滿意度影響程度 */
  center?: number;
  spread?: number;
  /** 單選/下拉/排序為相對權重；複選為各選項被選取的機率 */
  weights?: number[];
  /** Rating / NPS / Number 的平均；Matrix 為欄位索引平均 */
  mean?: number;
  sd?: number;
  /** 非必填題被略過的機率（預設 0.25） */
  skip?: number;
  /** 短文字與「其他」說明的候選文字 */
  texts?: string[];
  /** 長文字的正/中/負面候選句 */
  pools?: { pos: string[]; neu: string[]; neg: string[] };
  /** Date：相對基準日的天數區間 */
  dateRange?: [number, number];
  /** Matrix：各列對欄位索引的偏移 */
  rowBias?: number[];
}

export interface OptDef {
  label: string;
  other?: boolean;
  /** 1 起算的頁碼，或 'END' */
  jump?: number | 'END';
}
export type OptInput = string | OptDef;

export interface ShowIfCond {
  /** 被引用題目的 key */
  q: string;
  op: ConditionOperator;
  /** 被引用題目的選項序號（0 起算），會轉成選項 Id */
  opt?: number;
  /** 其他值（數字或文字） */
  value?: string | number;
}
export interface ShowIf {
  match?: ConditionMatch;
  when: ShowIfCond[];
}

export interface QDef {
  key: string;
  type: QuestionType;
  title: string;
  description?: string;
  required?: boolean;
  options?: OptInput[];
  rows?: string[];
  columns?: string[];
  scale?: RatingScale;
  validation?: QuestionValidation;
  randomize?: boolean;
  showIf?: ShowIf;
  hint?: Hint;
}

export interface PageDef {
  title: string;
  questions: QDef[];
}

/** 回覆產生計畫 */
export interface ResponsePlan {
  /** 已完成回覆數 */
  completed: number;
  /** 暫存中（InProgress）回覆數 */
  inProgress?: number;
  /** 填答時間 < 30 秒的筆數 */
  fast?: number;
  /** 所有非必填題都不填的筆數 */
  noOptional?: number;
  /** 含超長文字的筆數 */
  longText?: number;
  /** 此問卷的整體滿意度偏移（負值＝評價偏低） */
  moodOffset?: number;
}

export interface SurveyDef {
  /** Id 為 `s-${key}` */
  key: string;
  title: string;
  description: string;
  ownerId: Id;
  status: SurveyStatus;
  createdAt: string;
  updatedAt: string;
  startAt?: string;
  endAt?: string;
  anonymous: boolean;
  oneResponsePerUser: boolean;
  maxResponses?: number;
  audience: Audience;
  thankYouMessage: string;
  isTemplate?: boolean;
  pages: PageDef[];
  plan?: ResponsePlan;
  /** 生命週期時間點（稽核紀錄與回覆時間窗使用） */
  publishedAt?: string;
  closedAt?: string;
  archivedAt?: string;
}

export interface BuiltSurvey {
  survey: Survey;
  /** questionId → 產生提示 */
  hints: Record<Id, Hint>;
  plan: ResponsePlan | undefined;
  publishedAt: string | undefined;
  closedAt: string | undefined;
  archivedAt: string | undefined;
}

// ───────────── 題目建構捷徑 ─────────────

type Extra = Partial<Omit<QDef, 'key' | 'type' | 'title' | 'options'>>;

export const single = (key: string, title: string, options: OptInput[], extra: Extra = {}): QDef => ({
  key, type: QuestionType.SingleChoice, title, options, ...extra,
});
export const multi = (key: string, title: string, options: OptInput[], extra: Extra = {}): QDef => ({
  key, type: QuestionType.MultipleChoice, title, options, ...extra,
});
export const dropdown = (key: string, title: string, options: OptInput[], extra: Extra = {}): QDef => ({
  key, type: QuestionType.Dropdown, title, options, ...extra,
});
export const ranking = (key: string, title: string, options: OptInput[], extra: Extra = {}): QDef => ({
  key, type: QuestionType.Ranking, title, options, ...extra,
});
export const short = (key: string, title: string, extra: Extra = {}): QDef => ({
  key, type: QuestionType.ShortText, title, ...extra,
});
export const long = (key: string, title: string, extra: Extra = {}): QDef => ({
  key, type: QuestionType.LongText, title, ...extra,
});
export const num = (key: string, title: string, extra: Extra = {}): QDef => ({
  key, type: QuestionType.Number, title, ...extra,
});
export const date = (key: string, title: string, extra: Extra = {}): QDef => ({
  key, type: QuestionType.Date, title, ...extra,
});
export const rating = (key: string, title: string, extra: Extra = {}): QDef => ({
  key, type: QuestionType.Rating, title, scale: { min: 1, max: 5, minLabel: '非常不滿意', maxLabel: '非常滿意' }, ...extra,
});
export const nps = (key: string, title: string, extra: Extra = {}): QDef => ({
  key, type: QuestionType.NPS, title, ...extra,
});
export const matrix = (key: string, title: string, rows: string[], columns: string[], extra: Extra = {}): QDef => ({
  key, type: QuestionType.Matrix, title, rows, columns, ...extra,
});
export const statement = (key: string, text: string): QDef => ({
  key, type: QuestionType.Statement, title: text,
});

export const SAT5 = ['非常不滿意', '不滿意', '普通', '滿意', '非常滿意'];
export const AGREE5 = ['非常不同意', '不同意', '普通', '同意', '非常同意'];

// ───────────── Build ─────────────

const optText = (o: OptInput): OptDef => (typeof o === 'string' ? { label: o } : o);

export function buildSurvey(def: SurveyDef): BuiltSurvey {
  const surveyId = `s-${def.key}`;
  const pageId = (n: number): Id => `${surveyId}.p${n}`;
  const qid = (key: string): Id => `${surveyId}.${key}`;

  // key → 定義，供 showIf 解析選項序號
  const byKey = new Map<string, QDef>();
  for (const p of def.pages) for (const q of p.questions) byKey.set(q.key, q);
  const optionId = (key: string, index: number): Id => `${qid(key)}.o${index + 1}`;

  const hints: Record<Id, Hint> = {};
  const pages: Page[] = def.pages.map((pd, pi) => ({
    id: pageId(pi + 1),
    title: pd.title,
    questions: pd.questions.map((qd): Question => {
      const id = qid(qd.key);
      if (qd.hint) hints[id] = qd.hint;
      const q: Question = { id, type: qd.type, title: qd.title, required: qd.required ?? false };
      if (qd.description) q.description = qd.description;
      if (qd.options) {
        q.options = qd.options.map((raw, i): QuestionOption => {
          const o = optText(raw);
          const opt: QuestionOption = { id: `${id}.o${i + 1}`, label: o.label };
          if (o.other) opt.isOther = true;
          if (o.jump !== undefined) opt.jumpTo = o.jump === 'END' ? JUMP_END : pageId(o.jump);
          return opt;
        });
      }
      if (qd.rows) q.rows = qd.rows.map((label, i) => ({ id: `${id}.r${i + 1}`, label }));
      if (qd.columns) q.columns = qd.columns.map((label, i) => ({ id: `${id}.c${i + 1}`, label }));
      if (qd.scale) q.scale = qd.scale;
      if (qd.validation) q.validation = qd.validation;
      if (qd.randomize) q.randomizeOptions = true;
      if (qd.showIf) {
        q.visibleWhen = {
          match: qd.showIf.match ?? CM.All,
          conditions: qd.showIf.when.map((c) => ({
            questionId: qid(c.q),
            operator: c.op,
            value: c.opt !== undefined ? optionId(c.q, c.opt) : (c.value ?? null),
          })),
        };
        for (const c of qd.showIf.when) {
          if (!byKey.has(c.q)) throw new Error(`showIf 引用了不存在的題目 key：${c.q}（${def.key}）`);
        }
      }
      return q;
    }),
  }));

  const survey: Survey = {
    id: surveyId,
    title: def.title,
    description: def.description,
    status: def.status,
    ownerId: def.ownerId,
    createdAt: def.createdAt,
    updatedAt: def.updatedAt,
    anonymous: def.anonymous,
    oneResponsePerUser: def.oneResponsePerUser,
    audience: def.audience,
    thankYouMessage: def.thankYouMessage,
    isTemplate: def.isTemplate ?? false,
    pages,
  };
  if (def.startAt) survey.startAt = def.startAt;
  if (def.endAt) survey.endAt = def.endAt;
  if (def.maxResponses !== undefined) survey.maxResponses = def.maxResponses;

  return {
    survey,
    hints,
    plan: def.plan,
    publishedAt: def.publishedAt,
    closedAt: def.closedAt,
    archivedAt: def.archivedAt,
  };
}
