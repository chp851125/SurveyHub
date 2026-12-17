/** 同步資料存取介面（資料來源為記憶體 + localStorage，皆為同步）。 */
export interface Repository<T> {
  getAll(): T[];
  getById(id: string): T | undefined;
  /** 新增；Id 已存在時丟 BusinessRuleError */
  add(item: T): void;
  /** 以整筆取代；不存在時丟 NotFoundError */
  update(item: T): void;
  /** 刪除；不存在時丟 NotFoundError */
  remove(id: string): void;
  find(predicate: (item: T) => boolean): T[];
}
