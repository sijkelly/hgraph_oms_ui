const NAMES = [
  "january", "february", "march", "april", "may", "june",
  "july", "august", "september", "october", "november", "december",
];

const monthsFrom = (year: string, first: number, count: number) =>
  Array.from({ length: count }, (_, i) => `${year}-${String(first + i).padStart(2, "0")}`);

/**
 * The months of a delivery period, as "2027-01", read the way the API reads them: "January 2027", "Jan 2027",
 * "2027-01", "Q3 2026", "Cal 2027" or "2027". Empty if it is none of those, such as one still being typed.
 */
export function deliveryMonths(period: string): string[] {
  const text = period.trim().toLowerCase();
  const quarter = /^q([1-4])[\s-]+(\d{4})$/.exec(text);
  if (quarter) return monthsFrom(quarter[2], Number(quarter[1]) * 3 - 2, 3);
  const year = /^(?:cal(?:endar)?[\s-]*)?(\d{4})$/.exec(text);
  if (year) return monthsFrom(year[1], 1, 12);
  const iso = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(text);
  if (iso) return [text];
  const named = /^([a-z]+)[\s-]+(\d{4})$/.exec(text);
  const number = named ? NAMES.findIndex((name) => name === named[1] || name.slice(0, 3) === named[1]) : -1;
  return named && number >= 0 ? monthsFrom(named[2], number + 1, 1) : [];
}
