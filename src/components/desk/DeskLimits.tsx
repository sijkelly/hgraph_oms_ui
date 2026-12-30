import { usePositionLimits } from "@/api/hooks";
import Notice from "@/components/shared/Notice";
import { formatMonth } from "@/lib/utils";
import LimitCell from "./LimitCell";
import Net from "./Net";
import { yearFrom } from "./positionGrid";

const time = (at: string) => new Date(at).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" });

/** Futures and listed options against the exchange's limits, for whoever trades them; nothing if no product has one. */
export default function DeskLimits() {
  const { data, error, dataUpdatedAt } = usePositionLimits();
  if (!error && !data?.missing && !data?.contracts.length) return null;

  const contracts = data?.contracts ?? [];
  // A year as in the position above, and any later month with something in it: it has a limit of its own
  const held = contracts.flatMap((contract) => contract.months.map((use) => use.month));
  const months = [...new Set([...yearFrom(new Date(dataUpdatedAt).toISOString().slice(0, 7)), ...held])].sort();
  const heading = "px-2 py-2.5 text-right font-medium whitespace-nowrap";
  const cell = "px-2 py-2.5 text-right align-top whitespace-nowrap tabular-nums";

  return (
    <section aria-labelledby="desk-limits">
      <h2 id="desk-limits" className="mb-3 text-lg font-semibold text-slate-800">
        {data?.whole_firm ? "Whole firm against exchange limits" : "Position against exchange limits"}
      </h2>
      <div className="space-y-3">
        {error && <Notice tone="error">The limits could not be refreshed: {error.message}</Notice>}
        {data?.missing && (
          <Notice tone="warning">{data.missing}. Until then, orders for futures and listed options are refused.</Notice>
        )}
        {contracts.length > 0 && (
          <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs text-slate-500">
                  <th scope="col" className="px-3 py-2.5 text-left font-medium">
                    Contract
                  </th>
                  <th scope="col" className={heading}>
                    All months
                  </th>
                  {months.map((month) => (
                    <th key={month} scope="col" className={heading}>
                      {formatMonth(month)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {contracts.map((contract) => (
                  <tr key={contract.instrument}>
                    <th scope="row" className="px-3 py-2.5 text-left align-top font-semibold">
                      {contract.instrument}
                    </th>
                    <td className={cell}>
                      <LimitCell use={contract.all_months} />
                    </td>
                    {months.map((month) => {
                      const use = contract.months.find((each) => each.month === month);
                      return (
                        <td key={month} className={cell}>
                          {use ? <LimitCell use={use} /> : <Net value={0} />}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      <p className="mt-2 text-xs text-slate-500">
        In lots. Under each position is what counts towards the limit, as if every open order filled and options counted in
        full.{" "}
        {data?.whole_firm ? "Includes what the firm traded elsewhere" : "Trades made on this platform only"}
        {data?.position_as_of && `, as reported ${time(data.position_as_of)}`}.
        {data?.limits_as_of && ` Limits from the firm, ${time(data.limits_as_of)}.`}
      </p>
    </section>
  );
}
