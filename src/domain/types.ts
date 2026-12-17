/**
 * SurveyHub 資料模型。純型別與常數，不依賴 React。
 * 日期一律為本地時間字串 `yyyy-MM-ddTHH:mm:ss`（見 utils/date.ts）。
 * tsconfig 啟用 erasableSyntaxOnly，故不使用 enum，改用 const 物件 + 聯集型別。
 */

export type Id = string;
/** 本地時間字串 yyyy-MM-ddTHH:mm:ss */
export type DateTimeString = string;
/** 本地日期字串 yyyy-MM-dd */
export type DateString = string;

// ───────────── 使用者與部門 ─────────────

export const Role = {
  Admin: 'Admin',
  Designer: 'Designer',
  Respondent: 'Respondent',
} as const;
export type Role = (typeof Role)[keyof typeof Role];

export interface Department {
  id: Id;
  name: string;
}

export interface User {
  id: Id;
  name: string;
  email: string;
  role: Role;
  departmentId: Id;
}

// ───────────── 問卷 ─────────────

export const SurveyStatus = {
  Draft: 'Draft',
  Published: 'Published',
  Closed: 'Closed',
  Archived: 'Archived',
} as const;
export type SurveyStatus = (typeof SurveyStatus)[keyof typeof SurveyStatus];

/** 有效狀態（計算值，不儲存，見 getEffectiveStatus） */
export const EffectiveStatus = {
  Draft: 'Draft',
  NotStarted: 'NotStarted',
  Open: 'Open',
  Ended: 'Ended',
  Full: 'Full',
  Closed: 'Closed',
  Archived: 'Archived',
} as const;
export type EffectiveStatus = (typeof EffectiveStatus)[keyof typeof EffectiveStatus];

export const AudienceType = {
  All: 'All',
  Departments: 'Departments',
  Users: 'Users',
} as const;
export type AudienceType = (typeof AudienceType)[keyof typeof AudienceType];

export interface Audience {
  type: AudienceType;
  departmentIds: Id[];
  userIds: Id[];
}

export interface Survey {
  id: Id;
  title: string;
  description: string;
  status: SurveyStatus;
  ownerId: Id;
  createdAt: DateTimeString;
  updatedAt: DateTimeString;
  startAt?: DateTimeString;
  endAt?: DateTimeString;
  anonymous: boolean;
  oneResponsePerUser: boolean;
  maxResponses?: number;
  audience: Audience;
  thankYouMessage: string;
  isTemplate: boolean;
  pages: Page[];
}

export interface Page {
  id: Id;
  title: string;
  questions: Question[];
}

// ───────────── 題目 ─────────────

export const QuestionType = {
  SingleChoice: 'SingleChoice',
  MultipleChoice: 'MultipleChoice',
  Dropdown: 'Dropdown',
  ShortText: 'ShortText',
  LongText: 'LongText',
  Number: 'Number',
  Date: 'Date',
  Rating: 'Rating',
  NPS: 'NPS',
  Matrix: 'Matrix',
  Ranking: 'Ranking',
  /** 說明文字，不計入題數與統計，無答案 */
  Statement: 'Statement',
} as const;
export type QuestionType = (typeof QuestionType)[keyof typeof QuestionType];

/** 跳題終點：結束問卷 */
export const JUMP_END = 'END' as const;
/** 跳題目標：pageId 或 END（只能往後跳） */
export type JumpTarget = Id | typeof JUMP_END;

export interface QuestionOption {
  id: Id;
  label: string;
  /** 「其他」選項：選取時需另填說明文字 */
  isOther?: boolean;
  /** 選此項後跳到的頁（單選/下拉才有意義） */
  jumpTo?: JumpTarget;
}

export interface MatrixRow {
  id: Id;
  label: string;
}

export interface MatrixColumn {
  id: Id;
  label: string;
}

/** Rating 量表設定 */
export interface RatingScale {
  min: number;
  max: number;
  minLabel?: string;
  maxLabel?: string;
}

export const TextFormat = {
  Email: 'email',
  Phone: 'phone',
  Url: 'url',
} as const;
export type TextFormat = (typeof TextFormat)[keyof typeof TextFormat];

/** 驗證設定（依題型取用相關欄位） */
export interface QuestionValidation {
  // 文字
  minLength?: number;
  maxLength?: number;
  format?: TextFormat;
  // 數字
  min?: number;
  max?: number;
  integerOnly?: boolean;
  // 日期（yyyy-MM-dd）
  minDate?: DateString;
  maxDate?: DateString;
  // 複選數量
  minSelections?: number;
  maxSelections?: number;
}

export const ConditionOperator = {
  Equals: 'equals',
  NotEquals: 'notEquals',
  Contains: 'contains',
  GreaterThan: 'greaterThan',
  LessThan: 'lessThan',
  Answered: 'answered',
  NotAnswered: 'notAnswered',
} as const;
export type ConditionOperator = (typeof ConditionOperator)[keyof typeof ConditionOperator];

/** 條件值：選項 Id、文字或數字；answered / notAnswered 不需要值 */
export type ConditionValue = string | number | null;

export interface Condition {
  questionId: Id;
  operator: ConditionOperator;
  value: ConditionValue;
}

export const ConditionMatch = {
  All: 'all',
  Any: 'any',
} as const;
export type ConditionMatch = (typeof ConditionMatch)[keyof typeof ConditionMatch];

/** 條件顯示：最多 5 個條件，只能引用前面頁或同頁較上方的題目 */
export const MAX_CONDITIONS = 5;
export interface VisibleWhen {
  match: ConditionMatch;
  conditions: Condition[];
}

export interface Question {
  id: Id;
  type: QuestionType;
  title: string;
  description?: string;
  required: boolean;
  /** 選擇類（SingleChoice、MultipleChoice、Dropdown、Ranking）使用 */
  options?: QuestionOption[];
  /** Matrix 的列 */
  rows?: MatrixRow[];
  /** Matrix 的欄 */
  columns?: MatrixColumn[];
  /** Rating 量表 */
  scale?: RatingScale;
  validation?: QuestionValidation;
  /** 只影響顯示順序，不影響儲存 */
  randomizeOptions?: boolean;
  visibleWhen?: VisibleWhen;
}

// ───────────── 答案值 ─────────────

/** 單選：optionId；「其他」選項另存 otherText */
export interface SingleChoiceAnswer {
  type: typeof QuestionType.SingleChoice;
  value: Id;
  otherText?: string;
}

/** 複選：optionId[]；「其他」選項另存 otherText */
export interface MultipleChoiceAnswer {
  type: typeof QuestionType.MultipleChoice;
  value: Id[];
  otherText?: string;
}

/** 下拉：optionId；「其他」選項另存 otherText */
export interface DropdownAnswer {
  type: typeof QuestionType.Dropdown;
  value: Id;
  otherText?: string;
}

export interface ShortTextAnswer {
  type: typeof QuestionType.ShortText;
  value: string;
}

export interface LongTextAnswer {
  type: typeof QuestionType.LongText;
  value: string;
}

export interface NumberAnswer {
  type: typeof QuestionType.Number;
  value: number;
}

/** 日期：yyyy-MM-dd */
export interface DateAnswer {
  type: typeof QuestionType.Date;
  value: DateString;
}

export interface RatingAnswer {
  type: typeof QuestionType.Rating;
  value: number;
}

/** NPS：0–10 整數 */
export interface NpsAnswer {
  type: typeof QuestionType.NPS;
  value: number;
}

/** 矩陣：rowId → columnId（未作答的列不出現） */
export interface MatrixAnswer {
  type: typeof QuestionType.Matrix;
  value: Record<Id, Id>;
}

/** 排序：optionId[]，索引 0 為第 1 名 */
export interface RankingAnswer {
  type: typeof QuestionType.Ranking;
  value: Id[];
}

/** 所有可儲存的答案（Statement 無答案）。以 type 為判別欄位。 */
export type AnswerValue =
  | SingleChoiceAnswer
  | MultipleChoiceAnswer
  | DropdownAnswer
  | ShortTextAnswer
  | LongTextAnswer
  | NumberAnswer
  | DateAnswer
  | RatingAnswer
  | NpsAnswer
  | MatrixAnswer
  | RankingAnswer;

/** questionId → 答案；未作答的題目不出現 */
export type Answers = Record<Id, AnswerValue>;

// ───────────── 回覆與參與 ─────────────

export const ResponseStatus = {
  InProgress: 'InProgress',
  Completed: 'Completed',
} as const;
export type ResponseStatus = (typeof ResponseStatus)[keyof typeof ResponseStatus];

export interface Response {
  id: Id;
  surveyId: Id;
  /** 匿名問卷為 null */
  respondentId: Id | null;
  /** 匿名問卷仍保留部門 */
  departmentId: Id;
  status: ResponseStatus;
  startedAt: DateTimeString;
  submittedAt?: DateTimeString;
  durationSeconds?: number;
  answers: Answers;
  /** 續填時的目前頁 */
  currentPageId?: Id;
}

/** 只記「誰填過」，無法連回答案（保護匿名） */
export interface Participation {
  surveyId: Id;
  userId: Id;
  completedAt: DateTimeString;
}

// ───────────── 稽核 ─────────────

export const AuditAction = {
  SurveyCreated: 'SurveyCreated',
  SurveyPublished: 'SurveyPublished',
  SurveyClosed: 'SurveyClosed',
  SurveyReopened: 'SurveyReopened',
  SurveyArchived: 'SurveyArchived',
  SurveyRestored: 'SurveyRestored',
  SurveyDeleted: 'SurveyDeleted',
  ResponseDeleted: 'ResponseDeleted',
  UserRoleChanged: 'UserRoleChanged',
  UserDepartmentChanged: 'UserDepartmentChanged',
} as const;
export type AuditAction = (typeof AuditAction)[keyof typeof AuditAction];

export const AuditTargetType = {
  Survey: 'Survey',
  Response: 'Response',
  User: 'User',
} as const;
export type AuditTargetType = (typeof AuditTargetType)[keyof typeof AuditTargetType];

export interface AuditLog {
  id: Id;
  actorId: Id;
  action: AuditAction;
  targetType: AuditTargetType;
  targetId: Id;
  description: string;
  createdAt: DateTimeString;
}
