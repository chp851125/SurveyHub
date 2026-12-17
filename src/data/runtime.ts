import { CountingStorageAdapter } from './CountingStorageAdapter';
import { loadDemoData } from './demoData';
import type { Repositories } from './repositories';
import { createRepositories } from './repositories';
import type { SeedData } from './seed/generate';
import { LocalStorageAdapter } from './StorageAdapter';

export interface Runtime {
  /** 全專案共用的 localStorage 存取（含寫入計數） */
  storage: CountingStorageAdapter;
  demo: SeedData;
  repos: Repositories;
  /** 載入（產生示範資料、建立 repository）期間的寫入次數，應為 0 */
  writesDuringLoad: number;
}

let runtime: Runtime | null = null;

/** 第一次呼叫時在記憶體產生示範資料並建立 repository；之後回傳同一份。 */
export function getRuntime(): Runtime {
  if (!runtime) {
    const storage = new CountingStorageAdapter(new LocalStorageAdapter());
    const before = storage.writeCount;
    const demo = loadDemoData(storage);
    const repos = createRepositories(storage, demo);
    runtime = { storage, demo, repos, writesDuringLoad: storage.writeCount - before };
  }
  return runtime;
}
