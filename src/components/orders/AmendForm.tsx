import { useState } from "react";
import { describeError } from "@/api/client";
import { useAmendOrder, useProduct } from "@/api/hooks";
import type { Order } from "@/api/types";
import { priceName } from "./describeTerms";
import Notice from "@/components/shared/Notice";
import { inputClass, primaryButton, secondaryButton } from "@/components/shared/styles";

interface AmendFormProps {
  order: Order;
  onDone: () => void;
}

export default function AmendForm({ order, onDone }: AmendFormProps) {
  const amendOrder = useAmendOrder();
  const product = useProduct(order.instrument);
  const [quantity, setQuantity] = useState(order.quantity);
  const [price, setPrice] = useState(order.price);

  // Send only what the user changed, so an amendment by someone else meanwhile is not undone
  const [original] = useState({ quantity: order.quantity, price: order.price });
  const changes = {
    ...(quantity !== original.quantity && { quantity }),
    ...(price !== original.price && { price }),
  };

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    amendOrder.mutate({ orderId: order.order_id, ...changes }, { onSuccess: onDone });
  }

  return (
    <form onSubmit={handleSubmit} aria-label="Amend order" className="space-y-3">
      <h4 className="text-sm font-semibold text-slate-900">Amend order</h4>
      <div className="flex flex-wrap items-end gap-3">
        {/* The API does not change volumes that vary by month */}
        {order.months.length === 0 && (
          <label className="text-xs font-medium text-slate-600">
            New quantity ({order.unit || "units"})
            <input
              type="text"
              inputMode="decimal"
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              className={inputClass}
            />
          </label>
        )}
        {order.order_type !== "Market" && (
          <label className="text-xs font-medium text-slate-600">
            New {priceName(order, product)}
            <input
              type="text" // not a decimal keypad: phones' have no minus sign
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              className={inputClass}
            />
          </label>
        )}
        <button
          type="submit"
          disabled={amendOrder.isPending || Object.keys(changes).length === 0}
          className={primaryButton}
        >
          {amendOrder.isPending ? "Saving..." : "Save Amendment"}
        </button>
        <button type="button" onClick={onDone} className={secondaryButton}>
          Keep As Is
        </button>
      </div>
      {amendOrder.isError && (
        <Notice tone="error">Order not amended: {describeError(amendOrder.error)}</Notice>
      )}
    </form>
  );
}
