import type { OptionPosition, Position } from "@/api/types";

/** One underlying's line in the position grid. */
export interface PositionLine {
  instrument: string;
  /** "lots", or the unit the figures are in when the product has no lot size */
  unit: string;
  /** Net for each month across the grid: above zero is long, below is short */
  months: number[];
  /** Everything delivered after the last month shown, so that it is never out of sight unnoticed */
  later: number;
}

const MONTHS_SHOWN = 12;

/** The month this many after another: ("2026-12", 1) -> "2027-01" */
export function monthAfter(month: string, count: number): string {
  const [year, number] = month.split("-").map(Number);
  return new Date(Date.UTC(year, number - 1 + count, 1)).toISOString().slice(0, 7);
}

/** That month and the eleven after it. */
export function yearFrom(month: string): string[] {
  return Array.from({ length: MONTHS_SHOWN }, (_, count) => monthAfter(month, count));
}

/**
 * Lay the positions out as a year across, from this month, with a line for each underlying.
 * The calls or puts at each strike have a line of their own below, and are never added to it.
 *
 * @param thisMonth - Such as "2026-12". The grid starts earlier if the API still counts an earlier month,
 *   which it does where that month is not over yet.
 */
export function positionGrid(
  positions: Position[],
  options: OptionPosition[],
  thisMonth: string,
): { months: string[]; lines: PositionLine[] } {
  const all = [
    ...positions,
    ...options.map((o) => ({ ...o, instrument: `${o.instrument}, ${o.option_type} ${o.strike}` })),
  ];
  const first = all.reduce((earliest, p) => (p.month < earliest ? p.month : earliest), thisMonth);
  const months = yearFrom(first);
  const lines = new Map<string, PositionLine>();
  for (const { instrument, unit, month, net, net_lots } of all) {
    let line = lines.get(instrument);
    if (!line) {
      line = { instrument, unit: net_lots === null ? unit : "lots", months: months.map(() => 0), later: 0 };
      lines.set(instrument, line);
    }
    const column = months.indexOf(month);
    if (column < 0) line.later += net_lots ?? net;
    else line.months[column] = net_lots ?? net;
  }
  return { months, lines: [...lines.values()] };
}
