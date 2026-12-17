import { BusinessRuleError, NotFoundError } from '../domain/errors';
import type { MetaStore } from './MetaStore';
import type { Repository } from './Repository';
import type { StorageAdapter } from './StorageAdapter';
import { collectionKey } from './storageKeys';

interface OverlayData<T> {
  /** 使用者新增，或修改示範資料後的副本（依寫入順序） */
  upserts: T[];
  /** 被刪除的示範資料 Id（刪除標記） */
  deleted: string[];
}

export interface OverlayRepositoryOptions<T> {
  adapter: StorageAdapter;
  /** 集合名稱，localStorage key 為 surveyhub:{name} */
  name: string;
  /** 取得實體 Id（Participation 等沒有 id 欄位者以複合鍵組成） */
  getId: (item: T) => string;
  /** 示範資料（記憶體，由固定種子產生）。視為唯讀，不會被修改。 */
  getBase: () => readonly T[];
  /** 第一次寫入時負責寫入 surveyhub:meta */
  metaStore: MetaStore;
}

/**
 * 讀取 = 示範資料 + localStorage 疊加層（同 Id 以疊加層為準）。
 * 寫入只動疊加層：新增與修改存副本，刪除示範資料存刪除標記。純讀取絕不寫入（P1–P3）。
 * 回傳的物件請視為不可變，修改請以副本呼叫 update。
 */
export class OverlayRepository<T> implements Repository<T> {
  private readonly adapter: StorageAdapter;
  private readonly key: string;
  private readonly getId: (item: T) => string;
  private readonly getBase: () => readonly T[];
  private readonly metaStore: MetaStore;

  constructor(options: OverlayRepositoryOptions<T>) {
    this.adapter = options.adapter;
    this.key = collectionKey(options.name);
    this.getId = options.getId;
    this.getBase = options.getBase;
    this.metaStore = options.metaStore;
  }

  getAll(): T[] {
    return this.merge(this.readOverlay());
  }

  getById(id: string): T | undefined {
    const overlay = this.readOverlay();
    const upserted = overlay.upserts.find((item) => this.getId(item) === id);
    if (upserted !== undefined) return upserted;
    if (overlay.deleted.includes(id)) return undefined;
    return this.getBase().find((item) => this.getId(item) === id);
  }

  find(predicate: (item: T) => boolean): T[] {
    return this.getAll().filter(predicate);
  }

  add(item: T): void {
    const id = this.getId(item);
    const overlay = this.readOverlay();
    if (this.exists(overlay, id)) throw new BusinessRuleError(`資料已存在（${id}）`);
    // 重新加入曾被刪除的示範資料 Id：移除刪除標記，改以新內容覆蓋
    overlay.deleted = overlay.deleted.filter((d) => d !== id);
    overlay.upserts.push(item);
    this.writeOverlay(overlay);
  }

  update(item: T): void {
    const id = this.getId(item);
    const overlay = this.readOverlay();
    if (!this.exists(overlay, id)) throw new NotFoundError(`找不到資料（${id}）`);
    const index = overlay.upserts.findIndex((u) => this.getId(u) === id);
    if (index >= 0) overlay.upserts[index] = item;
    else overlay.upserts.push(item);
    this.writeOverlay(overlay);
  }

  remove(id: string): void {
    const overlay = this.readOverlay();
    if (!this.exists(overlay, id)) throw new NotFoundError(`找不到資料（${id}）`);
    overlay.upserts = overlay.upserts.filter((u) => this.getId(u) !== id);
    const inBase = this.getBase().some((b) => this.getId(b) === id);
    if (inBase && !overlay.deleted.includes(id)) overlay.deleted.push(id);
    this.writeOverlay(overlay);
  }

  private exists(overlay: OverlayData<T>, id: string): boolean {
    if (overlay.upserts.some((u) => this.getId(u) === id)) return true;
    if (overlay.deleted.includes(id)) return false;
    return this.getBase().some((b) => this.getId(b) === id);
  }

  private merge(overlay: OverlayData<T>): T[] {
    const deleted = new Set(overlay.deleted);
    const upserts = new Map<string, T>();
    for (const item of overlay.upserts) upserts.set(this.getId(item), item);

    const result: T[] = [];
    const seen = new Set<string>();
    for (const base of this.getBase()) {
      const id = this.getId(base);
      seen.add(id);
      if (deleted.has(id) && !upserts.has(id)) continue;
      result.push(upserts.get(id) ?? base);
    }
    for (const [id, item] of upserts) {
      if (!seen.has(id)) result.push(item);
    }
    return result;
  }

  /** 純讀取；沒有資料或內容損毀時視為空疊加層（不寫入、不拋錯） */
  private readOverlay(): OverlayData<T> {
    const empty: OverlayData<T> = { upserts: [], deleted: [] };
    const raw = this.adapter.getItem(this.key);
    if (raw === null) return empty;
    try {
      const parsed: unknown = JSON.parse(raw);
      if (typeof parsed !== 'object' || parsed === null) return empty;
      const { upserts, deleted } = parsed as Partial<OverlayData<T>>;
      return {
        upserts: Array.isArray(upserts) ? [...upserts] : [],
        deleted: Array.isArray(deleted) ? [...deleted] : [],
      };
    } catch {
      return empty;
    }
  }

  /** 第一次寫入先寫 meta，再寫疊加層；疊加層為空時移除 key，不留空殼 */
  private writeOverlay(overlay: OverlayData<T>): void {
    this.metaStore.ensureWritten();
    if (overlay.upserts.length === 0 && overlay.deleted.length === 0) {
      this.adapter.removeItem(this.key);
      return;
    }
    this.adapter.setItem(this.key, JSON.stringify(overlay));
  }
}
