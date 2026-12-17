import type { StorageAdapter } from './StorageAdapter';
import { STORAGE_PREFIX } from './storageKeys';

function userDataKeys(adapter: StorageAdapter): string[] {
  return adapter.keys().filter((key) => key.startsWith(STORAGE_PREFIX));
}

/** 目前儲存的 `surveyhub:` key 數量（純讀取）。為 0 表示沒有任何使用者資料。 */
export function countUserData(adapter: StorageAdapter): number {
  return userDataKeys(adapter).length;
}

/**
 * 清空紀錄（P4）：刪除所有 `surveyhub:` key（含 meta），回傳刪除的 key 數量。
 * 沒有任何 key 時不做任何寫入動作。
 */
export function clearAllUserData(adapter: StorageAdapter): number {
  const keys = userDataKeys(adapter);
  for (const key of keys) adapter.removeItem(key);
  return keys.length;
}
