import { useState } from "react";
import { describeError, wasRefused } from "@/api/client";
import { useFillOrder, useProduct } from "@/api/hooks";
import type { Order } from "@/api/types";
import Notice from "@/components/shared/Notice";
import { inputClass, primaryButton } from "@/components/shared/styles";
import { hasMonthPrices, orderPrice, priceName } from "./describeTerms";
import { remainingQuantity } from "./OrderFields";

/** The API refuses a fill ID it has seen before: an earlier try did get through. */
function wasAlreadyRecorded(error: unknown): boolean {
  return wasRefused(error) && describeError(error).endsWith("already applied");
}

/** A fresh fill ID. Not randomUUID, which browsers only offer over HTTPS or on localhost. */
function newFillId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(6));
  return `F-${Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("")}`;
}

export default function FillForm({ order }: { order: Order }) {
  const fillOrder = useFillOrder();
  const product = useProduct(order.instrument);
  // null: not edited, so show the default (what is left to fill, at the order's price)
  const [quantity, setQuantity] = useState<string | null>(null);
  const [price, setPrice] = useState<string | null>(null);
  // Kept until the server has answered, so that trying again cannot record the same fill twice
  const [fillId, setFillId] = useState(newFillId);

  const fill = {
    orderId: order.order_id,
    quantity: quantity ?? remainingQuantity(order),
    price: price ?? order.price,
    fillId,
  };

  function startNextFill() {
    setQuantity(null);
    setPrice(null);
    setFillId(newFillId());
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    fillOrder.mutate(fill, {
      onSuccess: startNextFill,
      onError: (error) => {
        if (wasAlreadyRecorded(error)) {
          startNextFill();
        } else if (wasRefused(error)) {
          setFillId(newFillId());
        } else {
          // Pin what was sent: the default would move if the fill did in fact go through
          setQuantity(fill.quantity);
          setPrice(fill.price);
        }
      },
    });
  }

  return (
    <form onSubmit={handleSubmit} aria-label="Record a fill" className="space-y-3">
      <h4 className="text-sm font-semibold text-slate-900">Record a fill</h4>
      {order.months.length > 0 && (
        <p className="text-sm text-slate-600">
          A fill takes the same share of every month{hasMonthPrices(order) && `, at each month's own price (${orderPrice(order, order.price, product)} on average)`}.
        </p>
      )}
      <div className="flex flex-wrap items-end gap-3">
        <label className="text-xs font-medium text-slate-600">
          Filled quantity ({order.unit || "units"})
          <input
            type="text"
            inputMode="decimal"
            value={fill.quantity}
            onChange={(e) => setQuantity(e.target.value)}
            className={inputClass}
          />
        </label>
        {/* With a price for each month, the API takes no other: the form sends their average */}
        {!hasMonthPrices(order) && (
          <label className="text-xs font-medium text-slate-600">
            Fill {priceName(order, product)}
            <input
              type="text" // not a decimal keypad: phones' have no minus sign
              value={fill.price}
              onChange={(e) => setPrice(e.target.value)}
              className={inputClass}
            />
          </label>
        )}
        <button
          type="submit"
          disabled={fillOrder.isPending || !fill.quantity.trim() || !fill.price.trim()}
          className={primaryButton}
        >
          {fillOrder.isPending ? "Recording..." : "Record Fill"}
        </button>
      </div>
      {fillOrder.isError &&
        (wasAlreadyRecorded(fillOrder.error) ? (
          <Notice tone="success">
            The first try had been recorded, so this fill was not recorded again.
          </Notice>
        ) : (
          <Notice tone="error">Fill not confirmed: {describeError(fillOrder.error)}</Notice>
        ))}
    </form>
  );
}
