import type { StripMonth } from "@/api/types";
import { formatMonth, formatQuantity } from "@/lib/utils";

interface MonthTableProps {
  months: StripMonth[];
  unit: string;
  /** What a month's own price is called */
  priceHeading: string;
}

/** The volume, and the price if they differ, for each month of a strip. */
export default function MonthTable({ months, unit, priceHeading }: MonthTableProps) {
  const hasPrices = months.some((month) => month.price !== "");
  return (
    <table aria-label="Months" className="w-full text-sm">
      <thead>
        <tr className="border-b border-slate-200 text-xs text-slate-500">
          <th scope="col" className="py-1.5 text-left font-medium">Month</th>
          <th scope="col" className="py-1.5 text-right font-medium">{unit || "Quantity"}</th>
          {hasPrices && <th scope="col" className="py-1.5 text-right font-medium capitalize">{priceHeading}</th>}
        </tr>
      </thead>
      <tbody className="divide-y divide-slate-200 tabular-nums">
        {months.map(({ month, quantity, price }) => (
          <tr key={month}>
            <th scope="row" className="py-1.5 text-left font-normal">{formatMonth(month)}</th>
            <td className="py-1.5 text-right">{formatQuantity(quantity)}</td>
            {hasPrices && <td className="py-1.5 text-right">{price}</td>}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
