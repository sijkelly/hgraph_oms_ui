import { useProfit } from "@/api/hooks";
import type { MonthProfit } from "@/api/types";
import Notice from "@/components/shared/Notice";
import { formatMonth } from "@/lib/utils";
import Money from "./Money";
import { profitGrid, sum } from "./profitGrid";

const DAY = 24 * 60 * 60 * 1000;
const noPrice = <span className="text-xs text-amber-800">No price</span>;

function ProfitCell({ month }: { month: MonthProfit | undefined }) {
  if (!month) return <Money value={0} />;
  if (month.profit === null) return noPrice;
  return (
    <>
      <Money value={month.profit} />
      <span className="block text-xs text-slate-500">at {month.price}</span>
    </>
  );
}

/** What the desk has made or lost, laid out like its position. */
export default function DeskProfit() {
  const { data, error, dataUpdatedAt } = useProfit();
  const profits = data?.months ?? [];
  const notValued = data?.not_valued ?? [];
  const { months, lines } = profitGrid(profits, new Date(dataUpdatedAt).toISOString().slice(0, 7));
  const showLater = profits.some(({ month }) => month > months[months.length - 1]);
  // Currencies are never added together
  const currencies = [...new Set(lines.map((line) => line.currency))];
  const hasUnpriced = profits.some(({ profit }) => profit === null);
  const old = [
    ...new Set(
      profits.filter((p) => p.price_set_at && dataUpdatedAt - Date.parse(p.price_set_at) > DAY).map((p) => p.instrument),
    ),
  ];
  const heading = "px-2 py-2.5 text-right font-medium whitespace-nowrap";
  const cell = "px-2 py-2.5 text-right align-top whitespace-nowrap tabular-nums";

  return (
    <section aria-labelledby="desk-profit">
      <h2 id="desk-profit" className="mb-3 text-lg font-semibold text-slate-800">
        Profit and loss
      </h2>
      <div className="space-y-3">
        {error && <Notice tone="error">Profit and loss could not be refreshed: {error.message}</Notice>}
        {old.length > 0 && <Notice tone="warning">Prices more than a day old: {old.join(", ")}.</Notice>}
        {notValued.length > 0 && (
          <Notice tone="warning">
            Not in these figures:
            <ul>
              {notValued.map(({ instrument, reason }) => (
                <li key={instrument + reason}>
                  {instrument}: {reason}
                </li>
              ))}
            </ul>
          </Notice>
        )}
        {data && lines.length === 0 && (
          <p className="rounded-lg border border-slate-200 bg-white px-4 py-6 text-sm text-slate-500">Nothing to value.</p>
        )}
        {lines.length > 0 && (
          <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs text-slate-500">
                  <th scope="col" className="px-3 py-2.5 text-left font-medium">
                    Underlying
                  </th>
                  <th scope="col" className={heading}>
                    Total
                  </th>
                  {months.map((month) => (
                    <th key={month} scope="col" className={heading}>
                      {formatMonth(month)}
                    </th>
                  ))}
                  {showLater && (
                    <th scope="col" className={heading}>
                      Later
                    </th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {lines.map((line) => (
                  <tr key={line.instrument}>
                    <th scope="row" className="px-3 py-2.5 text-left align-top font-semibold">
                      {line.instrument}
                      <span className="block text-xs font-normal text-slate-500">{line.currency}</span>
                    </th>
                    <td className={cell}>
                      {profits.some((p) => p.instrument === line.instrument && p.profit !== null) ? (
                        <Money value={line.total} />
                      ) : (
                        noPrice
                      )}
                    </td>
                    {line.months.map((month, column) => (
                      <td key={months[column]} className={cell}>
                        <ProfitCell month={month} />
                      </td>
                    ))}
                    {showLater && <td className={cell}>{line.later === null ? noPrice : <Money value={line.later} />}</td>}
                  </tr>
                ))}
              </tbody>
              <tfoot>
                {currencies.map((currency) => (
                  <tr key={currency} className="border-t border-slate-300">
                    <th scope="row" className="px-3 py-2.5 text-left font-semibold">
                      All in {currency}
                    </th>
                    <td className={cell}>
                      <Money value={sum(profits.filter((p) => p.currency === currency))} />
                    </td>
                    <td colSpan={months.length + (showLater ? 1 : 0)} />
                  </tr>
                ))}
              </tfoot>
            </table>
          </div>
        )}
      </div>
      <p className="mt-2 text-xs text-slate-500">
        Since each trade was made, at the prices an administrator last set, not live ones. Trades made on this platform
        only, for months that are not over.{hasUnpriced && " Totals leave out months with no price."}
      </p>
    </section>
  );
}
