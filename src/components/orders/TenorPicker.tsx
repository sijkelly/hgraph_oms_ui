import { useState } from "react";
import { cn } from "@/lib/utils";
import {
  choicePeriod, dayName, monthName, monthsBetween, periodDays, pickedGaps, readChoice, wholeMonths,
  type TenorChoice, type TenorKind,
} from "./tenor";

interface TenorPickerProps {
  id: string;
  /** The delivery period as the API takes it */
  value: string;
  /** Months of it with no volume */
  gaps: string[];
  /** An exchange's contract is for one month */
  onlyMonth: boolean;
  className: string;
  /** `gaps` are the months between the first and last picked that were left out */
  onChange: (period: string, gaps: string[]) => void;
}

const KINDS: [TenorKind, string][] = [
  ["month", "Single month"],
  ["strip", "Strip (start to end month)"],
  ["quarter", "Quarter"],
  ["year", "Calendar year"],
  ["months", "Pick several months"],
  ["dates", "Custom dates"],
];
const YEARS_AHEAD = 10;
const YEARS_TO_PICK = 4;
const INITIALS = "JFMAMJJASOND";

function thisMonth(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

/** The choices on offer, with one already on the order if it is not among them. */
function options(kind: TenorKind, current: string): [string, string][] {
  const now = thisMonth();
  const year = Number(now.slice(0, 4));
  let names: [string, string][];
  if (kind === "year") names = Array.from({ length: YEARS_AHEAD }, (_, i) => [`Cal ${year + i}`, `Cal ${year + i}`]);
  else if (kind === "quarter") {
    const quarter = Math.floor((Number(now.slice(5)) - 1) / 3);
    names = Array.from({ length: YEARS_AHEAD * 4 }, (_, i) => {
      const name = `Q${((quarter + i) % 4) + 1} ${year + Math.floor((quarter + i) / 4)}`;
      return [name, name];
    });
  } else names = monthsBetween(now, `${year + YEARS_AHEAD}-12`).map((month) => [month, monthName(month)]);
  if (!current || names.some(([value]) => value === current)) return names;
  return [[current, kind === "year" || kind === "quarter" ? current : monthName(current)], ...names];
}

/** Choose what an order covers: a month, a strip, a quarter, a year, separate months or any dates. */
export default function TenorPicker({ id, value, gaps, onlyMonth, className, onChange }: TenorPickerProps) {
  // What is half chosen is kept here, until something else changes the order
  const [edited, setEdited] = useState<{ choice: TenorChoice; value: string } | null>(null);
  const choice = edited && edited.value === value ? edited.choice : readChoice(value, gaps);
  const days = periodDays(value);

  function choose(next: TenorChoice) {
    const period = choicePeriod(next);
    setEdited({ choice: next, value: period });
    onChange(period, next.kind === "months" ? pickedGaps(next.picked) : []);
  }

  function setKind(kind: TenorKind) {
    if (kind === choice.kind) return;
    // Carry on from the months already chosen where the new kind has months too
    const months = wholeMonths(value);
    const next: TenorChoice = { kind, first: "", last: "", picked: [] };
    if (kind === "month" && months.length === 1) next.first = months[0];
    if (kind === "strip" && months.length > 0) [next.first, next.last] = [months[0], months[months.length - 1]];
    if (kind === "months") next.picked = months.filter((month) => !gaps.includes(month));
    if (kind === "dates" && days) [next.first, next.last] = [days.start, days.end];
    choose(next);
  }

  function togglePicked(month: string) {
    const { picked } = choice;
    choose({ ...choice, picked: picked.includes(month) ? picked.filter((each) => each !== month) : [...picked, month] });
  }

  const select = (label: string, part: "first" | "last", from = "") => (
    <select
      aria-label={label}
      value={choice[part]}
      onChange={(e) => choose({ ...choice, [part]: e.target.value })}
      className={className}
    >
      <option value="">{label.replace("Tenor ", "").replace(/^./, (first) => first.toUpperCase())}...</option>
      {options(choice.kind, choice[part])
        .filter(([option]) => option >= from)
        .map(([option, name]) => <option key={option} value={option}>{name}</option>)}
    </select>
  );
  const date = (label: string, part: "first" | "last") => (
    <input
      type="date"
      aria-label={label}
      value={choice[part]}
      min={part === "last" ? choice.first : undefined}
      onChange={(e) => choose({ ...choice, [part]: e.target.value })}
      className={className}
    />
  );
  const endsFirst = (choice.kind === "strip" || choice.kind === "dates") && !!choice.last && choice.last < choice.first;
  const firstYear = Number([...choice.picked, thisMonth()].sort()[0].slice(0, 4));

  return (
    <div className="space-y-2">
      <div className="grid grid-cols-1 gap-2 @lg:grid-cols-3">
        <select id={id} value={choice.kind} onChange={(e) => setKind(e.target.value as TenorKind)} className={className}>
          {KINDS.filter(([kind]) => !onlyMonth || kind === "month" || kind === choice.kind).map(([kind, name]) => (
            <option key={kind} value={kind}>{name}</option>
          ))}
        </select>
        {choice.kind === "month" && select("Tenor month", "first")}
        {choice.kind === "quarter" && select("Tenor quarter", "first")}
        {choice.kind === "year" && select("Tenor year", "first")}
        {choice.kind === "strip" && (
          <>
            {select("Tenor start month", "first")}
            {select("Tenor end month", "last", choice.first)}
          </>
        )}
        {choice.kind === "dates" && (
          <>
            {date("Tenor start date", "first")}
            {date("Tenor end date", "last")}
          </>
        )}
      </div>
      {choice.kind === "months" && (
        <div role="group" aria-label="Months" className="space-y-1">
          {Array.from({ length: YEARS_TO_PICK }, (_, i) => String(firstYear + i)).map((year) => (
            <div key={year} className="flex items-center gap-1 text-xs">
              <span className="w-10 text-slate-600">{year}</span>
              {monthsBetween(`${year}-01`, `${year}-12`).map((month, i) => {
                const isPicked = choice.picked.includes(month);
                return (
                  <button
                    key={month}
                    type="button"
                    aria-label={monthName(month)}
                    title={monthName(month)}
                    aria-pressed={isPicked}
                    disabled={month < thisMonth() && !isPicked}
                    onClick={() => togglePicked(month)}
                    className={cn(
                      "h-7 w-7 rounded border border-slate-300 disabled:opacity-30",
                      isPicked ? "bg-blue-600 font-semibold text-white" : "hover:bg-slate-50",
                    )}
                  >
                    {INITIALS[i]}
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      )}
      {endsFirst && <p className="text-xs text-red-700">The end is before the start.</p>}
      {value && !days && (
        <p className="text-xs text-red-700">"{value}" is not a tenor the platform can read. Choose one here.</p>
      )}
      {days && (
        <p className="text-xs text-slate-600">
          {dayName(days.start)} to {dayName(days.end)}
          {gaps.length > 0 && `, without ${gaps.map(monthName).join(", ")}`}
          {wholeMonths(value).length === 0 && ". For lots and amounts per month, part months count by their days."}
        </p>
      )}
    </div>
  );
}
