import { useState } from "react";
import { useProducts } from "@/api/hooks";
import { optionText, orderPrice, orderQuantity } from "@/components/orders/describeTerms";
import { cn } from "@/lib/utils";
import { type DeskRow, VIEWS } from "./deskRows";
import DeskStatus from "./DeskStatus";
import Side from "./Side";

interface DeskListProps {
  rows: DeskRow[];
  selectedId: string;
  onSelect: (id: string) => void;
}

const COLUMNS = ["Status", "Customer", "Side", "Quantity", "Product", "Delivery", "Price", "Done", "Trade"];
const RIGHT = new Set(["Quantity", "Price"]);

/** The colour of a view's count: only what needs someone stands out. */
function countColor(name: string, count: number): string {
  if (count > 0 && name === "Needs you") return "bg-amber-400 text-[#241700]";
  if (count > 0 && name === "Problems") return "bg-[#b3261e] text-[#ffffff]";
  return "bg-slate-200 text-slate-900";
}

/** Every order, draft and price request on the desk, in views with a count each. */
export default function DeskList({ rows, selectedId, onSelect }: DeskListProps) {
  const [view, setView] = useState(VIEWS[0]);
  const { data: products = [] } = useProducts();
  const shown = rows.filter(view.matches);

  return (
    <section aria-label="Orders" className="rounded-lg border border-slate-200 bg-white">
      <div className="flex flex-wrap gap-x-1 border-b border-slate-200 px-2">
        {VIEWS.map((option) => {
          const count = rows.filter(option.matches).length;
          return (
            <button
              key={option.name}
              onClick={() => setView(option)}
              aria-pressed={option === view}
              className={cn(
                "flex min-h-11 items-center gap-2 border-b-2 px-3 text-sm font-semibold",
                option === view ? "border-blue-600 text-slate-900" : "border-transparent text-slate-500",
              )}
            >
              {option.name}
              <span className={cn("min-w-5 rounded-sm px-1.5 text-center text-xs leading-5", countColor(option.name, count))}>
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {/* It scrolls by itself, so that a busy day does not push the rest of the desk out of reach */}
      <div className="max-h-[60vh] overflow-auto">
        <table className="w-full min-w-[760px] text-[13px]">
          <thead className="sticky top-0 bg-white">
            <tr className="border-b border-slate-200 text-left text-xs text-slate-500">
              {COLUMNS.map((name) => (
                <th key={name} scope="col" className={cn("px-2 py-2 font-medium", RIGHT.has(name) && "text-right")}>
                  {name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {shown.map((row) => (
              <tr
                key={row.id}
                onClick={() => onSelect(row.id)}
                aria-selected={row.id === selectedId}
                className={cn("cursor-pointer hover:bg-slate-50", row.id === selectedId && "bg-[#22343f]")}
              >
                <td className="px-2 py-2">
                  <DeskStatus label={row.label} tone={row.tone} />
                </td>
                <td className="px-2 py-2">
                  {/* A button, so that the list also works from the keyboard */}
                  <button aria-label={`Open ${row.id}, ${row.terms.counterparty}`} className="text-left font-semibold">
                    {row.terms.counterparty}
                  </button>
                </td>
                <td className="px-2 py-2">
                  <Side side={row.terms.side} />
                </td>
                <td className="px-2 py-2 text-right whitespace-nowrap tabular-nums">
                  {orderQuantity(row.terms, row.terms.quantity)} {row.terms.unit}
                </td>
                <td className="px-2 py-2">
                  {row.terms.instrument}
                  {row.terms.option_type && <span className="block font-semibold">{optionText(row.terms)}</span>}
                </td>
                <td className="px-2 py-2 whitespace-nowrap">
                  {row.terms.delivery_period}
                  {row.terms.months.length > 0 && <span className="block text-slate-500">Varies by month</span>}
                </td>
                <td className="px-2 py-2 text-right whitespace-nowrap tabular-nums">{orderPrice(row.terms, row.terms.price, products.find((p) => p.instrument === row.terms.instrument)) || row.terms.order_type}</td>
                <td className="px-2 py-2">
                  <div className="flex items-center gap-2 tabular-nums">
                    <div aria-hidden="true" className="hidden h-1.5 w-8 overflow-hidden rounded-full 2xl:block bg-slate-200">
                      <div className="h-full bg-blue-600" style={{ width: `${row.done}%` }} />
                    </div>
                    {row.done}%
                  </div>
                </td>
                <td className={cn("px-2 py-2", "whitespace-nowrap", row.isTradeStuck ? "text-red-700" : "text-slate-500")}>
                  {row.booking}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {shown.length === 0 && <p className="px-4 py-6 text-sm text-slate-500">Nothing here.</p>}
      </div>

      <p className="flex flex-wrap gap-x-5 border-t border-slate-200 px-4 py-2 text-xs text-slate-500">
        <span>Amber needs you</span>
        <span>Red is a problem</span>
        <span>Green is finished</span>
        <span>Grey is under way or cancelled</span>
      </p>
    </section>
  );
}
