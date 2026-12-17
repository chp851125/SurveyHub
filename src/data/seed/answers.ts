/**
 * 依題型產生擬真答案。答案分布受「滿意度潛變數 z」影響：
 * 同一個人在評分、NPS、矩陣與開放文字上傾向一致（好評者整體偏高）。
 */
import type { AnswerValue, DropdownAnswer, Id, Question, QuestionOption, SingleChoiceAnswer, User } from '../../domain/types';
import { QuestionType, TextFormat } from '../../domain/types';
import { addDays } from '../../utils/date';
import { COMMENT_POOLS, SHORT_TEXTS } from './content';
import type { Hint } from './dsl';
import type { Rng } from './prng';

export interface AnswerContext {
  rng: Rng;
  /** 滿意度潛變數（越大越滿意） */
  z: number;
  /** 基準日 yyyy-MM-ddT00:00:00 */
  baseDate: string;
  user: User;
  /** 產生超長文字（壓力測試資料） */
  longText: boolean;
}

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));
const codePoints = (s: string): string[] => [...s];

function choiceIndex(count: number, hint: Hint | undefined, ctx: AnswerContext): number {
  const { rng, z } = ctx;
  if (hint?.ordinal) {
    const center = hint.center ?? (count - 1) * 0.25;
    const spread = hint.spread ?? (count - 1) * 0.22;
    return clamp(Math.round(center - z * spread + rng.normal(0, 0.7)), 0, count - 1);
  }
  const weights = hint?.weights && hint.weights.length === count ? hint.weights : Array<number>(count).fill(1);
  return rng.weightedIndex(weights);
}

function otherText(hint: Hint | undefined, ctx: AnswerContext): string {
  return ctx.rng.pick(hint?.texts ?? ['其他需求', '尚未想到更多', '依實際狀況而定']);
}

function pickPool(hint: Hint | undefined, ctx: AnswerContext): string[] {
  const pools = hint?.pools ?? COMMENT_POOLS;
  const s = ctx.z + ctx.rng.normal(0, 0.6);
  if (s > 0.5) return pools.pos;
  if (s < -0.5) return pools.neg;
  return pools.neu;
}

function longTextAnswer(q: Question, hint: Hint | undefined, ctx: AnswerContext): string {
  const { rng } = ctx;
  const maxLength = q.validation?.maxLength;
  const minLength = q.validation?.minLength ?? 0;
  const wantLong = ctx.longText && (maxLength === undefined || maxLength >= 1100);

  let text: string;
  if (wantLong) {
    // 壓力測試：超過 1,100 字、含換行與段落
    const all = [...COMMENT_POOLS.pos, ...COMMENT_POOLS.neu, ...COMMENT_POOLS.neg];
    const connectors = ['另外，', '此外，', '還有一點，', '同時，', '最後，'];
    const lines: string[] = [];
    let total = 0;
    let n = 0;
    while (total < 1100) {
      const sentence = (n > 0 && n % 3 === 0 ? rng.pick(connectors) : '') + rng.pick(all);
      lines.push(sentence);
      total += sentence.length;
      n++;
    }
    const paragraphs: string[] = [];
    for (let i = 0; i < lines.length; i += 5) paragraphs.push(lines.slice(i, i + 5).join(''));
    text = paragraphs.join('\n');
  } else {
    const pool = pickPool(hint, ctx);
    const count = Math.min(pool.length, rng.int(1, 3));
    text = rng.sample(pool, count).join('');
    while (codePoints(text).length < minLength) text += rng.pick(pool);
  }
  if (maxLength !== undefined && codePoints(text).length > maxLength) {
    text = codePoints(text).slice(0, maxLength).join('');
  }
  return text;
}

function shortTextAnswer(q: Question, hint: Hint | undefined, ctx: AnswerContext): string {
  const { rng } = ctx;
  const format = q.validation?.format;
  let text: string;
  if (format === TextFormat.Email) text = ctx.user.email;
  else if (format === TextFormat.Phone) text = `09${rng.int(10, 99)}-${rng.int(100, 999)}-${rng.int(100, 999)}`;
  else if (format === TextFormat.Url) text = `https://example.com/${rng.int(1000, 9999)}`;
  else text = rng.pick(hint?.texts ?? SHORT_TEXTS);
  const maxLength = q.validation?.maxLength;
  if (maxLength !== undefined) text = codePoints(text).slice(0, maxLength).join('');
  return text;
}

function multiAnswer(q: Question, options: QuestionOption[], hint: Hint | undefined, ctx: AnswerContext): AnswerValue | undefined {
  const { rng } = ctx;
  const probs = hint?.weights && hint.weights.length === options.length ? hint.weights : options.map(() => 0.35);
  const min = q.validation?.minSelections ?? (q.required ? 1 : 0);
  const max = q.validation?.maxSelections ?? options.length;

  let chosen = options.map((_, i) => i).filter((i) => rng.chance(probs[i]));
  if (chosen.length < min) {
    const rest = options.map((_, i) => i).filter((i) => !chosen.includes(i));
    chosen = [...chosen, ...rng.weightedSample(rest, rest.map((i) => probs[i] + 0.05), min - chosen.length)];
  }
  if (chosen.length > max) {
    chosen = rng.weightedSample(chosen, chosen.map((i) => probs[i] + 0.05), max);
  }
  if (chosen.length === 0) return undefined;
  chosen.sort((a, b) => a - b);
  const picked = chosen.map((i) => options[i]);
  const answer: AnswerValue = {
    type: QuestionType.MultipleChoice,
    value: picked.map((o) => o.id),
  };
  if (picked.some((o) => o.isOther)) answer.otherText = otherText(hint, ctx);
  return answer;
}

/** 產生單題答案；回傳 undefined 代表此題不作答（例如複選沒有任何選取） */
export function generateAnswer(q: Question, hint: Hint | undefined, ctx: AnswerContext): AnswerValue | undefined {
  const { rng, z } = ctx;
  switch (q.type) {
    case QuestionType.SingleChoice:
    case QuestionType.Dropdown: {
      const options = q.options ?? [];
      const chosen = options[choiceIndex(options.length, hint, ctx)];
      const answer: SingleChoiceAnswer | DropdownAnswer = { type: q.type, value: chosen.id };
      if (chosen.isOther) answer.otherText = otherText(hint, ctx);
      return answer;
    }
    case QuestionType.MultipleChoice:
      return multiAnswer(q, q.options ?? [], hint, ctx);
    case QuestionType.Ranking: {
      const options = q.options ?? [];
      const weights = hint?.weights && hint.weights.length === options.length ? hint.weights : options.map(() => 1);
      const ordered = rng.weightedSample(options, weights, options.length);
      return { type: QuestionType.Ranking, value: ordered.map((o) => o.id) };
    }
    case QuestionType.ShortText:
      return { type: QuestionType.ShortText, value: shortTextAnswer(q, hint, ctx) };
    case QuestionType.LongText:
      return { type: QuestionType.LongText, value: longTextAnswer(q, hint, ctx) };
    case QuestionType.Number: {
      const v = q.validation;
      const lo = v?.min ?? 0;
      const hi = v?.max ?? 100;
      const mean = hint?.mean ?? (lo + hi) / 2;
      const sd = hint?.sd ?? (hi - lo) / 6;
      let value = clamp(rng.normal(mean, sd), lo, hi);
      value = v?.integerOnly ? Math.round(value) : Math.round(value * 10) / 10;
      return { type: QuestionType.Number, value };
    }
    case QuestionType.Date: {
      const [a, b] = hint?.dateRange ?? [-30, -1];
      let day = addDays(ctx.baseDate, rng.int(a, b)).slice(0, 10);
      const v = q.validation;
      if (v?.minDate && day < v.minDate) day = v.minDate;
      if (v?.maxDate && day > v.maxDate) day = v.maxDate;
      return { type: QuestionType.Date, value: day };
    }
    case QuestionType.Rating: {
      const min = q.scale?.min ?? 1;
      const max = q.scale?.max ?? 5;
      const f = (max - min) / 4;
      const mean = hint?.mean ?? min + (max - min) * 0.7;
      const value = clamp(Math.round(mean + z * 0.85 * f + rng.normal(0, 0.55 * f)), min, max);
      return { type: QuestionType.Rating, value };
    }
    case QuestionType.NPS: {
      const mean = hint?.mean ?? 7.2;
      return { type: QuestionType.NPS, value: clamp(Math.round(mean + z * 1.7 + rng.normal(0, 1.3)), 0, 10) };
    }
    case QuestionType.Matrix: {
      const rows = q.rows ?? [];
      const cols = q.columns ?? [];
      const mean = hint?.mean ?? (cols.length - 1) * 0.65;
      const value: Record<Id, Id> = {};
      rows.forEach((row, i) => {
        if (!q.required && rng.chance(0.08)) return;
        const idx = clamp(
          Math.round(mean + (hint?.rowBias?.[i] ?? 0) + z * 0.8 + rng.normal(0, 0.7)),
          0,
          cols.length - 1,
        );
        value[row.id] = cols[idx].id;
      });
      if (Object.keys(value).length === 0 && rows.length > 0) value[rows[0].id] = cols[cols.length - 1].id;
      return { type: QuestionType.Matrix, value };
    }
    default:
      return undefined;
  }
}
