/**
 * 可播種的偽亂數（mulberry32）。同一種子永遠產生同一序列；不使用 Math.random。
 * `derive` 以「種子 + 名稱」衍生獨立的子序列，新增問卷不會改變其他問卷的資料。
 */

/** FNV-1a 32 位元雜湊，把任意多個片段混成一個種子 */
export function hashSeed(...parts: (string | number)[]): number {
  let h = 0x811c9dc5;
  const text = parts.join('|');
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

function mulberry32(seed: number): () => number {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface Rng {
  /** [0, 1) */
  next(): number;
  /** 含頭含尾的整數 */
  int(min: number, max: number): number;
  chance(probability: number): boolean;
  pick<T>(items: readonly T[]): T;
  /** 常態分布（Box-Muller） */
  normal(mean?: number, sd?: number): number;
  /** 依權重抽一個索引；權重全為 0 時等機率 */
  weightedIndex(weights: readonly number[]): number;
  shuffle<T>(items: readonly T[]): T[];
  /** 不重複抽 n 個 */
  sample<T>(items: readonly T[], n: number): T[];
  /** 依權重不重複抽 n 個（指數競賽法） */
  weightedSample<T>(items: readonly T[], weights: readonly number[], n: number): T[];
  /** 衍生獨立的子序列 */
  derive(...parts: (string | number)[]): Rng;
}

export function createRng(seed: number): Rng {
  const raw = mulberry32(seed);
  const rng: Rng = {
    next: raw,
    int: (min, max) => min + Math.floor(raw() * (max - min + 1)),
    chance: (p) => raw() < p,
    pick: (items) => items[Math.floor(raw() * items.length)],
    normal: (mean = 0, sd = 1) => {
      const u = 1 - raw();
      const v = raw();
      return mean + sd * Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
    },
    weightedIndex: (weights) => {
      const total = weights.reduce((s, w) => s + w, 0);
      if (total <= 0) return Math.floor(raw() * weights.length);
      let r = raw() * total;
      for (let i = 0; i < weights.length; i++) {
        r -= weights[i];
        if (r < 0) return i;
      }
      return weights.length - 1;
    },
    shuffle: (items) => {
      const a = [...items];
      for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(raw() * (i + 1));
        [a[i], a[j]] = [a[j], a[i]];
      }
      return a;
    },
    sample: (items, n) => rng.shuffle(items).slice(0, n),
    weightedSample: (items, weights, n) => {
      const keyed = items.map((item, i) => ({
        item,
        key: -Math.log(1 - raw()) / Math.max(weights[i], 1e-9),
      }));
      keyed.sort((a, b) => a.key - b.key);
      return keyed.slice(0, n).map((k) => k.item);
    },
    derive: (...parts) => createRng(hashSeed(seed, ...parts)),
  };
  return rng;
}
