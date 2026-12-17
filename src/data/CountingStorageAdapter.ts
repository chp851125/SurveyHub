import type { StorageAdapter } from './StorageAdapter';

/**
 * 包住另一個 StorageAdapter，累計寫入次數（setItem + removeItem）。
 * 用來證明「載入示範資料與驗證全程零寫入」（P1），不改變任何行為。
 */
export class CountingStorageAdapter implements StorageAdapter {
  private readonly inner: StorageAdapter;
  private writes = 0;

  constructor(inner: StorageAdapter) {
    this.inner = inner;
  }

  /** 目前累計的寫入次數 */
  get writeCount(): number {
    return this.writes;
  }

  getItem(key: string): string | null {
    return this.inner.getItem(key);
  }

  setItem(key: string, value: string): void {
    this.writes++;
    this.inner.setItem(key, value);
  }

  removeItem(key: string): void {
    this.writes++;
    this.inner.removeItem(key);
  }

  keys(): string[] {
    return this.inner.keys();
  }
}
