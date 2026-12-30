import { useState } from "react";
import { describeError } from "@/api/client";
import { useSetMonthPrice } from "@/api/hooks";
import type { MonthPrice } from "@/api/types";
import Notice from "@/components/shared/Notice";
import { secondaryButton } from "@/components/shared/styles";
import { formatMonth } from "@/lib/utils";
import MonthPriceForm from "./MonthPriceForm";
import SettingsTable from "./SettingsTable";

interface MonthPricesProps {
  prices: MonthPrice[];
  products: string[];
  canChange: boolean;
}

/** Prices for one delivery month, which value the desk's trades. */
export default function MonthPrices({ prices, products, canChange }: MonthPricesProps) {
  const [isAdding, setAdding] = useState(false);
  const remove = useSetMonthPrice();

  return (
    <section aria-labelledby="month-prices" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 id="month-prices" className="font-semibold">
          Prices by month
        </h3>
        {canChange && !isAdding && (
          <button onClick={() => setAdding(true)} className={secondaryButton}>
            Set a month&apos;s price
          </button>
        )}
      </div>
      <p className="text-sm text-slate-600">
        For the traders&apos; profit and loss. A month without one uses the reference price above. Credit always uses the
        reference price.
      </p>
      {isAdding && <MonthPriceForm products={products} onClose={() => setAdding(false)} />}
      {remove.error && <Notice tone="error">Not removed: {describeError(remove.error)}</Notice>}
      {prices.length > 0 && (
        <SettingsTable
          columns={["Product", "Month", "Price", "Set by", "When", ...(canChange ? [""] : [])]}
          rows={prices.map((price) => [
            price.name,
            formatMonth(price.month),
            <span className="font-semibold text-slate-900 tabular-nums">
              {price.value} {price.unit}
            </span>,
            price.set_by,
            new Date(price.updated_at).toLocaleString(),
            ...(canChange
              ? [
                  <button
                    onClick={() => remove.mutate({ name: price.name, month: price.month, value: null })}
                    disabled={remove.isPending}
                    aria-label={`Remove ${price.name} ${formatMonth(price.month)}`}
                    className={secondaryButton}
                  >
                    Remove
                  </button>,
                ]
              : []),
          ])}
        />
      )}
    </section>
  );
}
