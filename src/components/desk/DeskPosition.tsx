import { usePositions } from "@/api/hooks";
import Notice from "@/components/shared/Notice";
import { cn } from "@/lib/utils";
import { positionGrid } from "./positionGrid";

/** "2027-01" -> "Jan 27" */
const monthName = (month: string) =>
  new Date(`${month}-01T00:00:00Z`).toLocaleDateString("en-US", { month: "short", year: "2-digit", timeZone: "UTC" });

/** Above zero when long, below when short. "-0" is never shown: rounding is done first. */
function Net({ value }: { value: number }) {
  const net = Math.round(value * 100) / 100;
  return (
    <span className={cn("text-slate-400", net > 0 && "font-semibold text-blue-600", net < 0 && "font-semibold text-[#ffb57a]")}>
      {net > 0 && "+"}
      {(net || 0).toLocaleString("en-US", { maximumFractionDigits: 2 })}
    </span>
  );
}

/** What the desk is long or short in lots: a line for each underlying, and the months across. */
export default function DeskPosition() {
  const { data, error, dataUpdatedAt } = usePositions();
  const uncounted = data?.uncounted ?? [];
  const { months, lines } = positionGrid(data?.positions ?? [], new Date(dataUpdatedAt).toISOString().slice(0, 7));
  const showLater = lines.some((line) => line.later !== 0);
  const heading = "px-2 py-2.5 text-right font-medium whitespace-nowrap";
  const cell = "px-2 py-2.5 text-right whitespace-nowrap tabular-nums";

  return (
    <section aria-labelledby="desk-position">
      <h2 id="desk-position" className="mb-3 text-lg font-semibold text-slate-800">
        Position in lots
      </h2>
      <div className="space-y-3">
        {error && <Notice tone="error">The position could not be refreshed: {error.message}</Notice>}
        {uncounted.length > 0 && (
          <Notice tone="warning">
            Not counted here:
            <ul>
              {uncounted.slice(0, 5).map((trade) => (
                <li key={trade.trade_id}>
                  {trade.trade_id}: {trade.reason}
                </li>
              ))}
              {uncounted.length > 5 && <li>and {uncounted.length - 5} more</li>}
            </ul>
          </Notice>
        )}
        {data && lines.length === 0 && (
          <p className="rounded-lg border border-slate-200 bg-white px-4 py-6 text-sm text-slate-500">No position.</p>
        )}
        {lines.length > 0 && (
          <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs text-slate-500">
                  <th scope="col" className="px-3 py-2.5 text-left font-medium">
                    Underlying
                  </th>
                  {months.map((month) => (
                    <th key={month} scope="col" className={heading}>
                      {monthName(month)}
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
                    <th scope="row" className="px-3 py-2.5 text-left font-semibold">
                      {line.instrument}
                      {line.unit !== "lots" && (
                        <span className="block text-xs font-normal text-amber-800">In {line.unit}: no lot size is set</span>
                      )}
                    </th>
                    {line.months.map((net, column) => (
                      <td key={months[column]} className={cell}>
                        <Net value={net} />
                      </td>
                    ))}
                    {showLater && (
                      <td className={cell}>
                        <Net value={line.later} />
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      <p className="mt-2 text-xs text-slate-500">Plus is long, minus is short. Trades made on this platform only.</p>
    </section>
  );
}
