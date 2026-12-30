import type { MonthProfit } from "@/api/types";
import { yearFrom } from "./positionGrid";

export interface ProfitLine {
  instrument: string;
  currency: string;
  /** Of every month with a price, those after the year shown included */
  total: number;
  /** One for each month shown; undefined where nothing was traded */
  months: (MonthProfit | undefined)[];
  /** Months after the year shown, together; null if there are some but none has a price */
  later: number | null;
}

/** Add up what has a price. */
export function sum(months: MonthProfit[]): number {
  return months.reduce((total, { profit }) => total + (profit ?? 0), 0);
}

/** Lay the profits out like the position above them: a line for each product, and a year of months across. */
export function profitGrid(profits: MonthProfit[], thisMonth: string): { months: string[]; lines: ProfitLine[] } {
  const first = profits.reduce((earliest, { month }) => (month < earliest ? month : earliest), thisMonth);
  const months = yearFrom(first);
  const lines = [...new Set(profits.map((each) => each.instrument))].map((instrument) => {
    const own = profits.filter((each) => each.instrument === instrument);
    const later = own.filter(({ month }) => month > months[months.length - 1]);
    return {
      instrument,
      currency: own[0].currency,
      total: sum(own),
      months: months.map((month) => own.find((each) => each.month === month)),
      later: later.length > 0 && later.every(({ profit }) => profit === null) ? null : sum(later),
    };
  });
  return { months, lines };
}
