/**
 * 全專案唯一碰瀏覽器儲存（localStorage / sessionStorage）的地方（P6）。
 * 其他程式一律透過 StorageAdapter 介面存取。
 */

export interface StorageAdapter {
  getItem(key: string): string | null;
  /** 寫入失敗（容量不足）時丟出 StorageQuotaError */
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
  /** 目前所有 key */
  keys(): string[];
}

/** 儲存空間不足（QuotaExceeded）。UI 層以 instanceof 辨識並提示使用者。 */
export class StorageQuotaError extends Error {
  readonly key: string;

  constructor(key: string, message = '瀏覽器儲存空間不足，無法儲存資料。請清空紀錄或刪除不需要的問卷後再試。') {
    super(message);
    this.name = 'StorageQuotaError';
    this.key = key;
  }
}

function isQuotaExceeded(error: unknown): boolean {
  if (!(error instanceof DOMException)) return false;
  return (
    error.name === 'QuotaExceededError' ||
    error.name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
    error.code === 22 ||
    error.code === 1014
  );
}

/** 包裝瀏覽器 Storage。Storage 於使用時才取得，避免非瀏覽器環境匯入即出錯。 */
class WebStorageAdapter implements StorageAdapter {
  private readonly resolve: () => Storage;

  constructor(resolve: () => Storage) {
    this.resolve = resolve;
  }

  getItem(key: string): string | null {
    return this.resolve().getItem(key);
  }

  setItem(key: string, value: string): void {
    try {
      this.resolve().setItem(key, value);
    } catch (error) {
      if (isQuotaExceeded(error)) throw new StorageQuotaError(key);
      throw error;
    }
  }

  removeItem(key: string): void {
    this.resolve().removeItem(key);
  }

  keys(): string[] {
    const storage = this.resolve();
    const result: string[] = [];
    for (let i = 0; i < storage.length; i++) {
      const k = storage.key(i);
      if (k !== null) result.push(k);
    }
    return result;
  }
}

/** localStorage 實作（使用者自己產生的資料） */
export class LocalStorageAdapter extends WebStorageAdapter {
  constructor() {
    super(() => window.localStorage);
  }
}

/** sessionStorage 實作（目前身分，分頁關閉即消失） */
export class SessionStorageAdapter extends WebStorageAdapter {
  constructor() {
    super(() => window.sessionStorage);
  }
}

/**
 * 記憶體版實作：供臨時驗證計算寫入次數，也可模擬容量上限。
 * 非正式環境使用，不碰任何瀏覽器儲存。
 */
export class MemoryStorageAdapter implements StorageAdapter {
  private readonly map = new Map<string, string>();
  /** setItem 成功與嘗試次數（含因容量失敗者） */
  setItemCount = 0;
  removeItemCount = 0;
  /** 設定後，總字元數（key + value）超過即丟 StorageQuotaError */
  quotaChars: number | null = null;

  getItem(key: string): string | null {
    return this.map.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    this.setItemCount++;
    if (this.quotaChars !== null) {
      let total = key.length + value.length;
      for (const [k, v] of this.map) {
        if (k !== key) total += k.length + v.length;
      }
      if (total > this.quotaChars) throw new StorageQuotaError(key);
    }
    this.map.set(key, value);
  }

  removeItem(key: string): void {
    this.removeItemCount++;
    this.map.delete(key);
  }

  keys(): string[] {
    return [...this.map.keys()];
  }

  resetCounts(): void {
    this.setItemCount = 0;
    this.removeItemCount = 0;
  }
}
