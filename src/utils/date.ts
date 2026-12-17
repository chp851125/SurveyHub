/**
 * 本地時間字串工具。格式一律 `yyyy-MM-ddTHH:mm:ss`（無時區）。
 * 不使用 `new Date("yyyy-MM-dd")` 解析（會被當成 UTC），一律自行拆欄位後以本地時間建構。
 */

/** 本地時間字串，格式 yyyy-MM-ddTHH:mm:ss */
export type LocalDateTime = string;
/** 本地日期字串，格式 yyyy-MM-dd */
export type LocalDate = string;

const LOCAL_DATETIME_RE = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})$/;
const LOCAL_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

const pad = (n: number, len = 2): string => String(n).padStart(len, '0');

/** Date → `yyyy-MM-ddTHH:mm:ss`（以 Date 的本地欄位輸出） */
export function formatLocal(date: Date): LocalDateTime {
  return (
    `${pad(date.getFullYear(), 4)}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}` +
    `T${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
  );
}

/** Date → `yyyy-MM-dd` */
export function formatLocalDate(date: Date): LocalDate {
  return `${pad(date.getFullYear(), 4)}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** 目前時間的本地時間字串 */
export function nowLocal(): LocalDateTime {
  return formatLocal(new Date());
}

/** 目前日期 `yyyy-MM-dd` */
export function todayLocal(): LocalDate {
  return formatLocalDate(new Date());
}

/** 由欄位建立本地時間字串；month 為 1–12。不合法（例如 2 月 30 日）回傳 null。 */
export function makeLocal(
  year: number,
  month: number,
  day: number,
  hour = 0,
  minute = 0,
  second = 0,
): LocalDateTime | null {
  const d = new Date(year, month - 1, day, hour, minute, second);
  if (
    d.getFullYear() !== year ||
    d.getMonth() !== month - 1 ||
    d.getDate() !== day ||
    d.getHours() !== hour ||
    d.getMinutes() !== minute ||
    d.getSeconds() !== second
  ) {
    return null;
  }
  return formatLocal(d);
}

/**
 * 解析本地時間字串（或 yyyy-MM-dd，視為當日 00:00:00）。
 * 格式或日期不合法（如 2023-02-29）回傳 null。
 */
export function parseLocal(value: string): Date | null {
  const dt = LOCAL_DATETIME_RE.exec(value);
  const dOnly = dt ? null : LOCAL_DATE_RE.exec(value);
  const m = dt ?? dOnly;
  if (!m) return null;
  const [y, mo, d, h, mi, s] = [m[1], m[2], m[3], m[4] ?? '0', m[5] ?? '0', m[6] ?? '0'].map(Number);
  const date = new Date(y, mo - 1, d, h, mi, s);
  // 年份 0–99 會被 Date 對應到 1900 年代，需明確設定
  date.setFullYear(y);
  if (
    date.getFullYear() !== y ||
    date.getMonth() !== mo - 1 ||
    date.getDate() !== d ||
    date.getHours() !== h ||
    date.getMinutes() !== mi ||
    date.getSeconds() !== s
  ) {
    return null;
  }
  return date;
}

/** 是否為合法的 `yyyy-MM-ddTHH:mm:ss` */
export function isLocalDateTime(value: unknown): value is LocalDateTime {
  return typeof value === 'string' && LOCAL_DATETIME_RE.test(value) && parseLocal(value) !== null;
}

/** 是否為合法的 `yyyy-MM-dd` */
export function isLocalDate(value: unknown): value is LocalDate {
  return typeof value === 'string' && LOCAL_DATE_RE.test(value) && parseLocal(value) !== null;
}

function mustParse(value: string): Date {
  const d = parseLocal(value);
  if (!d) throw new Error(`不合法的日期字串：${value}`);
  return d;
}

/** 加減天數（可為負；跨月、跨年、閏日皆正確），保留時間部分 */
export function addDays(value: string, days: number): LocalDateTime {
  const d = mustParse(value);
  d.setDate(d.getDate() + days);
  return formatLocal(d);
}

/** 加減月數；目標月沒有該日時取該月最後一天（1/31 + 1 月 = 2/28 或 2/29） */
export function addMonths(value: string, months: number): LocalDateTime {
  const d = mustParse(value);
  const day = d.getDate();
  d.setDate(1);
  d.setMonth(d.getMonth() + months);
  const lastDay = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  d.setDate(Math.min(day, lastDay));
  return formatLocal(d);
}

/** 加減秒數 */
export function addSeconds(value: string, seconds: number): LocalDateTime {
  const d = mustParse(value);
  d.setSeconds(d.getSeconds() + seconds);
  return formatLocal(d);
}

/** a 與 b 的比較：a 較早 -1、相同 0、較晚 1 */
export function compareLocal(a: string, b: string): -1 | 0 | 1 {
  const diff = mustParse(a).getTime() - mustParse(b).getTime();
  return diff < 0 ? -1 : diff > 0 ? 1 : 0;
}

export const isBefore = (a: string, b: string): boolean => compareLocal(a, b) < 0;
export const isAfter = (a: string, b: string): boolean => compareLocal(a, b) > 0;
export const isSameOrBefore = (a: string, b: string): boolean => compareLocal(a, b) <= 0;
export const isSameOrAfter = (a: string, b: string): boolean => compareLocal(a, b) >= 0;

/** end − start 的秒數（四捨五入為整數） */
export function diffSeconds(start: string, end: string): number {
  return Math.round((mustParse(end).getTime() - mustParse(start).getTime()) / 1000);
}

/** 兩日期相差的日曆天數（只看日期部分，不受時間與日光節約影響） */
export function diffDays(start: string, end: string): number {
  const a = mustParse(start);
  const b = mustParse(end);
  const ua = Date.UTC(a.getFullYear(), a.getMonth(), a.getDate());
  const ub = Date.UTC(b.getFullYear(), b.getMonth(), b.getDate());
  return Math.round((ub - ua) / 86_400_000);
}

/** 取日期部分 `yyyy-MM-dd`（每日趨勢分組用） */
export function toDateKey(value: string): LocalDate {
  return formatLocalDate(mustParse(value));
}

/** 取月份 `yyyy-MM`（Date 題依月份分布用） */
export function toMonthKey(value: string): string {
  return toDateKey(value).slice(0, 7);
}

/** 當日 00:00:00 */
export function startOfDay(value: string): LocalDateTime {
  return `${toDateKey(value)}T00:00:00`;
}

/** 當日 23:59:59 */
export function endOfDay(value: string): LocalDateTime {
  return `${toDateKey(value)}T23:59:59`;
}

/** 顯示格式 `yyyy-MM-dd HH:mm`；空值或不合法回傳 `-` */
export function formatDisplay(value: string | null | undefined): string {
  if (!value) return '-';
  const d = parseLocal(value);
  if (!d) return '-';
  return `${formatLocalDate(d)} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** 只顯示日期 `yyyy-MM-dd` */
export function formatDisplayDate(value: string | null | undefined): string {
  if (!value) return '-';
  const d = parseLocal(value);
  return d ? formatLocalDate(d) : '-';
}
