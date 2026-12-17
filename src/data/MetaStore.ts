import type { StorageAdapter } from './StorageAdapter';
import { META_KEY } from './storageKeys';

/** 示範資料的種子與基準日（基準日為本地時間字串 yyyy-MM-ddTHH:mm:ss） */
export interface Meta {
  seed: number;
  baseDate: string;
}

function isMeta(value: unknown): value is Meta {
  if (typeof value !== 'object' || value === null) return false;
  const v = value as Record<string, unknown>;
  return typeof v.seed === 'number' && typeof v.baseDate === 'string';
}

/**
 * 管理 surveyhub:meta（P3）。
 * - resolve()：純讀取。已有紀錄就沿用，否則回傳呼叫端提供的預設值（不寫入）。
 * - ensureWritten()：第一次寫入使用者資料時才呼叫，meta 不存在才寫入。
 */
export class MetaStore {
  private readonly adapter: StorageAdapter;
  private readonly current: Meta;

  /** @param current 目前載入使用的種子與基準日（未寫入過時為預設值） */
  constructor(adapter: StorageAdapter, current: Meta) {
    this.adapter = adapter;
    this.current = current;
  }

  /** 讀取已儲存的 meta；沒有或格式不符回傳 null。純讀取。 */
  static readStored(adapter: StorageAdapter): Meta | null {
    const raw = adapter.getItem(META_KEY);
    if (raw === null) return null;
    try {
      const parsed: unknown = JSON.parse(raw);
      return isMeta(parsed) ? parsed : null;
    } catch {
      return null;
    }
  }

  /** 已儲存就沿用，否則用預設值。純讀取，不寫入。 */
  static resolve(adapter: StorageAdapter, defaults: Meta): Meta {
    return MetaStore.readStored(adapter) ?? defaults;
  }

  /** 第一次寫入時才寫 meta；已存在則不動。 */
  ensureWritten(): void {
    if (this.adapter.getItem(META_KEY) !== null) return;
    this.adapter.setItem(META_KEY, JSON.stringify(this.current));
  }
}
