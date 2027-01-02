/** Tenors: what an order's delivery period covers. They are read the way the API reads them. */

const NAMES = [
  "january", "february", "march", "april", "may", "june",
  "july", "august", "september", "october", "november", "december",
];

export interface Days {
  /** The first and last day, as "2027-02-01" */
  start: string;
  end: string;
}

const pad = (number: number) => String(number).padStart(2, "0");
const fullYear = (digits: string) => (digits.length === 2 ? 2000 + Number(digits) : Number(digits));
const YEAR = "'?([2-9]\\d|\\d{4})";

function monthDays(year: number, first: number, last = first): Days {
  return { start: `${year}-${pad(first)}-01`, end: `${year}-${pad(last)}-${new Date(Date.UTC(year, last, 0)).getUTCDate()}` };
}

/** 1 for "jan" or "january", or 0 */
const monthNumber = (name: string) => NAMES.findIndex((month) => month === name || month.slice(0, 3) === name) + 1;

function oneDay(year: number, month: number, day: number): Days | null {
  const text = `${year}-${pad(month)}-${pad(day)}`;
  const date = new Date(`${text}T00:00:00Z`);
  // JavaScript reads 31 June as 1 July
  return month && !Number.isNaN(date.getTime()) && date.toISOString().startsWith(text) ? { start: text, end: text } : null;
}

function readOne(text: string): Days | null {
  const named = new RegExp(`^([a-z]+)[\\s-]*${YEAR}$`).exec(text);
  if (named && monthNumber(named[1])) return monthDays(fullYear(named[2]), monthNumber(named[1]));
  const iso = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(text);
  if (iso) return monthDays(Number(iso[1]), Number(iso[2]));
  const quarter = new RegExp(`^q([1-4])[\\s-]*${YEAR}$`).exec(text);
  if (quarter) return monthDays(fullYear(quarter[2]), Number(quarter[1]) * 3 - 2, Number(quarter[1]) * 3);
  const year = new RegExp(`^cal(?:endar)?[\\s-]*${YEAR}$`).exec(text) ?? /^(\d{4})$/.exec(text);
  if (year) return monthDays(fullYear(year[1]), 1, 12);
  const isoDay = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (isoDay) return oneDay(Number(isoDay[1]), Number(isoDay[2]), Number(isoDay[3]));
  const day = new RegExp(`^(\\d{1,2})(?:st|nd|rd|th)?(?:\\s+of)?[\\s-]*([a-z]+)[\\s-]*${YEAR}$`).exec(text);
  return day ? oneDay(fullYear(day[3]), monthNumber(day[2]), Number(day[1])) : null;
}

/** The first and last day of a delivery period, or null if it is not one the API understands. */
export function periodDays(period: string): Days | null {
  const text = period.trim().toLowerCase();
  const whole = readOne(text);
  if (whole) return whole;
  const ends = /^(.+?)\s+(?:to|-|–)\s+(.+)$/.exec(text);
  const [first, last] = ends ? [readOne(ends[1].trim()), readOne(ends[2].trim())] : [null, null];
  return first && last && first.start <= last.end ? { start: first.start, end: last.end } : null;
}

/** Every month from one to another, as "2027-01". */
export function monthsBetween(first: string, last: string): string[] {
  const number = (month: string) => Number(month.slice(0, 4)) * 12 + Number(month.slice(5, 7)) - 1;
  return Array.from({ length: Math.max(number(last) - number(first) + 1, 0) }, (_, i) => {
    const month = number(first) + i;
    return `${Math.floor(month / 12)}-${pad((month % 12) + 1)}`;
  });
}

/** The months of a delivery period. Empty if it is not understood or is not whole months. */
export function wholeMonths(period: string): string[] {
  const days = periodDays(period);
  if (!days) return [];
  const [first, last] = [days.start.slice(0, 7), days.end.slice(0, 7)];
  const end = monthDays(Number(last.slice(0, 4)), Number(last.slice(5))).end;
  return days.start.endsWith("-01") && days.end === end ? monthsBetween(first, last) : [];
}

const shortMonth = (number: number) => NAMES[number - 1].slice(0, 1).toUpperCase() + NAMES[number - 1].slice(1, 3);

/** "Feb 2027" for "2027-02" */
export const monthName = (month: string) => `${shortMonth(Number(month.slice(5, 7)))} ${month.slice(0, 4)}`;

/** "12 Feb 2027" for "2027-02-12" */
export const dayName = (day: string) => `${Number(day.slice(8))} ${monthName(day)}`;

export type TenorKind = "month" | "strip" | "quarter" | "year" | "months" | "dates";

/** What a tenor is made of: one value, or the first and last. Months are "2027-02", days "2027-02-12". */
export interface TenorChoice {
  kind: TenorKind;
  first: string;
  last: string;
  /** For picked months */
  picked: string[];
}

/** How a tenor already on an order would have been chosen. `gaps` are its months with no volume. */
export function readChoice(period: string, gaps: string[] = []): TenorChoice {
  const days = periodDays(period);
  if (!days) return { kind: "month", first: "", last: "", picked: [] };
  const months = wholeMonths(period);
  if (months.length === 0) return { kind: "dates", first: days.start, last: days.end, picked: [] };
  if (gaps.length > 0) return { kind: "months", first: "", last: "", picked: months.filter((month) => !gaps.includes(month)) };
  const [year, number] = [months[0].slice(0, 4), Number(months[0].slice(5))];
  const one = (kind: TenorKind, first: string) => ({ kind, first, last: "", picked: [] });
  if (months.length === 1) return one("month", months[0]);
  if (months.length === 3 && number % 3 === 1) return one("quarter", `Q${(number + 2) / 3} ${year}`);
  if (months.length === 12 && number === 1) return one("year", `Cal ${year}`);
  return { kind: "strip", first: months[0], last: months[months.length - 1], picked: [] };
}

/** The delivery period that a choice stands for, or "" while it is not finished or ends before it starts. */
export function choicePeriod({ kind, first, last, picked }: TenorChoice): string {
  if (kind === "months") {
    const sorted = [...picked].sort();
    if (sorted.length === 0) return "";
    const ends = [monthName(sorted[0]), monthName(sorted[sorted.length - 1])];
    return ends[0] === ends[1] ? ends[0] : ends.join(" to ");
  }
  if (kind === "quarter" || kind === "year" || !first) return first;
  if (kind === "month") return monthName(first);
  if (!last || last < first) return "";
  const name = kind === "strip" ? monthName : dayName;
  return kind === "strip" && first === last ? name(first) : `${name(first)} to ${name(last)}`;
}

/** The months between the first and last picked that were not. */
export function pickedGaps(picked: string[]): string[] {
  const sorted = [...picked].sort();
  return sorted.length ? monthsBetween(sorted[0], sorted[sorted.length - 1]).filter((month) => !picked.includes(month)) : [];
}
