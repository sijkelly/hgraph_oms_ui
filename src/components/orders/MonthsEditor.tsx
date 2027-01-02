import { useState } from "react";
import type { StripMonth } from "@/api/types";
import { inputClass } from "@/components/shared/styles";
import { cn, formatMonth } from "@/lib/utils";

interface MonthsEditorProps {
  months: StripMonth[];
  /** What each quantity is in */
  unit: string;
  /** Not for a market order, which has no price */
  hasPrices: boolean;
  onChange: (months: StripMonth[]) => void;
}

const isZero = (quantity: string) => quantity.trim() !== "" && Number(quantity) === 0;

/** Type a volume for each month of a strip, and a price too if they differ. Its columns follow the width of the form it is in. */
export default function MonthsEditor({ months, unit, hasPrices, onChange }: MonthsEditorProps) {
  const [same, setSame] = useState("");

  function set(changed: string, field: "quantity" | "price", value: string) {
    setSame("");
    onChange(months.map((month) => (month.month === changed ? { ...month, [field]: value } : month)));
  }

  /** One volume for every month, but those that have none on purpose */
  function setAll(quantity: string) {
    onChange(months.map((month) => (isZero(month.quantity) ? month : { ...month, quantity })));
  }

  return (
    <fieldset className="space-y-2">
      <legend className="text-xs font-medium text-slate-600">
        Each month: volume{unit && ` in ${unit}`}
        {hasPrices && ", and price if they differ. Leave every price empty to use one for them all"}.
      </legend>
      <label className="flex items-center gap-2 text-sm text-slate-600">
        Same in every month
        <input
          type="text"
          value={same}
          onChange={(e) => {
            setSame(e.target.value);
            if (!isZero(e.target.value)) setAll(e.target.value);
          }}
          className={cn(inputClass, "mt-0 w-28")}
        />
      </label>
      <div className="grid grid-cols-1 gap-x-6 gap-y-1 @lg:grid-cols-2 @3xl:grid-cols-3">
        {months.map(({ month, quantity, price }) => (
          <div key={month} className="flex items-center gap-2 text-sm">
            <span className="w-14 shrink-0">{formatMonth(month)}</span>
            <input
              type="text"
              aria-label={`Volume for ${formatMonth(month)}`}
              placeholder="Volume"
              value={quantity}
              onChange={(e) => set(month, "quantity", e.target.value)}
              className={cn(inputClass, "mt-0 w-28 min-w-0")}
            />
            {hasPrices && (
              <input
                type="text"
                aria-label={`Price for ${formatMonth(month)}`}
                placeholder="Price"
                value={price}
                onChange={(e) => set(month, "price", e.target.value)}
                className={cn(inputClass, "mt-0 w-24 min-w-0")}
              />
            )}
          </div>
        ))}
      </div>
    </fieldset>
  );
}
