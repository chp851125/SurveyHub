import { nowLocal, startOfDay } from '../utils/date';
import type { Meta } from './MetaStore';
import { MetaStore } from './MetaStore';
import type { SeedData } from './seed/generate';
import { DEFAULT_SEED, generateSeedData } from './seed/generate';
import type { StorageAdapter } from './StorageAdapter';

/**
 * 決定本次載入使用的種子與基準日（P3）。純讀取：
 * localStorage 已有 surveyhub:meta → 沿用其種子與基準日；否則用預設種子與「今天 00:00」。
 */
export function resolveDemoMeta(adapter: StorageAdapter): Meta {
  return MetaStore.resolve(adapter, { seed: DEFAULT_SEED, baseDate: startOfDay(nowLocal()) });
}

/** 在記憶體產生示範資料（P1：不寫入任何儲存）。 */
export function loadDemoData(adapter: StorageAdapter): SeedData {
  const meta = resolveDemoMeta(adapter);
  return generateSeedData(meta.seed, meta.baseDate);
}
