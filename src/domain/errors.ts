/** 業務規則不符（訊息為繁體中文，可直接顯示給使用者）。 */
export class BusinessRuleError extends Error {
  /** 多項錯誤時（例如發佈前檢查）逐項列出 */
  readonly details: readonly string[];

  constructor(message: string, details: readonly string[] = []) {
    super(message);
    this.name = 'BusinessRuleError';
    this.details = details;
  }
}

/** 無權限。 */
export class ForbiddenError extends Error {
  constructor(message = '無權限執行此操作') {
    super(message);
    this.name = 'ForbiddenError';
  }
}

/** 找不到資源。 */
export class NotFoundError extends Error {
  constructor(message = '找不到指定的資料') {
    super(message);
    this.name = 'NotFoundError';
  }
}
