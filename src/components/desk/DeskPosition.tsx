import { Fragment } from "react";
import { usePositions } from "@/api/hooks";
import type { Position } from "@/api/types";
import Notice from "@/components/shared/Notice";
import { cn } from "@/lib/utils";

const amount = (value: number) => Math.abs(value).toLocaleString("en-US", { maximumFractionDigits: 0 });

/** "2027-01" -> "Jan 2027" */
const monthName = (month: string) =>
  new Date(`${month}-01T00:00:00Z`).toLocaleDateString("en-GB", { month: "short", year: "numeric", timeZone: "UTC" });

/** Long in the colour of a buy and short in that of a sell, always with the word. */
function Net({ position }: { position: Position | undefined }) {
  if (!position) return <span className="text-slate-400">None</span>;
  const { net, bought, sold } = position;
  return (
    <>
      <span className={cn("font-semibold", net > 0 && "text-blue-600", net < 0 && "text-[#ffb57a]")}>
        {net === 0 ? "Flat" : `${net > 0 ? "Long" : "Short"} ${amount(net)}`}
      </span>
      {bought > 0 && sold > 0 && (
        <span className="block text-xs text-slate-500">
          Bought {amount(bought)}, sold {amount(sold)}
        </span>
      )}
    </>
  );
}

/** What the desk is long or short: a line for each delivery month, a column for each product traded. */
export default function DeskPosition() {
  const { data, error } = usePositions();
  const positions = data?.positions ?? [];
  const uncounted = data?.uncounted ?? [];
  const products = [...new Map(positions.map((p) => [p.instrument, p.unit]))];
  const months = [...new Set(positions.map((p) => p.month))].sort();

  return (
    <section aria-labelledby="desk-position">
      <h2 id="desk-position" className="text-lg font-semibold text-slate-800">
        Desk position
      </h2>
      <p className="mb-3 text-sm text-slate-500">
        From trades made on this platform only, by delivery month. Trades entered straight into your trading system are
        not included.
      </p>
      <div className="space-y-3">
        {error && <Notice tone="error">The position could not be refreshed: {error.message}</Notice>}
        {uncounted.length > 0 && (
          <Notice tone="warning">
            {uncounted.length === 1 ? "1 trade is" : `${uncounted.length} trades are`} not in these figures:
            {uncounted.slice(0, 5).map((trade) => (
              <Fragment key={trade.trade_id}>
                <br />
                {trade.trade_id}: {trade.reason}
              </Fragment>
            ))}
            {uncounted.length > 5 && (
              <>
                <br />
                and {uncounted.length - 5} more
              </>
            )}
          </Notice>
        )}
        {data && positions.length === 0 && (
          <p className="rounded-lg border border-slate-200 bg-white px-4 py-6 text-sm text-slate-500">
            No trades yet for this month or later.
          </p>
        )}
        {positions.length > 0 && (
          <div className="max-h-[480px] overflow-auto rounded-lg border border-slate-200 bg-white">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-white">
                <tr className="border-b border-slate-200 text-xs text-slate-500">
                  <th scope="col" className="px-4 py-2.5 text-left font-medium">
                    Delivery
                  </th>
                  {products.map(([instrument, unit]) => (
                    <th key={instrument} scope="col" className="px-4 py-2.5 text-right font-medium">
                      {instrument} ({unit})
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {months.map((month) => (
                  <tr key={month}>
                    <th scope="row" className="px-4 py-2.5 text-left font-semibold whitespace-nowrap">
                      {monthName(month)}
                    </th>
                    {products.map(([instrument]) => (
                      <td key={instrument} className="px-4 py-2.5 text-right whitespace-nowrap tabular-nums">
                        <Net position={positions.find((p) => p.instrument === instrument && p.month === month)} />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}
