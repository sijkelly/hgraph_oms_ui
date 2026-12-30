import { useState } from "react";
import { describeError } from "@/api/client";
import { useCorrectTrade, useProduct } from "@/api/hooks";
import type { Order, Trade } from "@/api/types";
import { hasMonthPrices, priceName } from "@/components/orders/describeTerms";
import Notice from "@/components/shared/Notice";
import { inputClass, primaryButton, secondaryButton } from "@/components/shared/styles";

interface CorrectTradeFormProps {
  trade: Trade;
  order: Order;
  onDone: (changed: Trade) => void;
  onClose: () => void;
}

export default function CorrectTradeForm({ trade, order, onDone, onClose }: CorrectTradeFormProps) {
  const correctTrade = useCorrectTrade();
  const product = useProduct(order.instrument);
  // Send only what the user changed, so a correction by someone else meanwhile is not undone
  const [original] = useState(trade);
  const [quantity, setQuantity] = useState(trade.quantity);
  const [price, setPrice] = useState(trade.price);
  const [portfolio, setPortfolio] = useState(trade.portfolio);
  const [book, setBook] = useState(trade.book);
  const [reason, setReason] = useState("");

  const changes = {
    ...(quantity !== original.quantity && { quantity }),
    ...(price !== original.price && { price }),
    ...(portfolio !== original.portfolio && { portfolio }),
    ...(book !== original.book && { book }),
  };
  const isComplete =
    Object.keys(changes).length > 0 && quantity.trim() && price.trim() && reason.trim();

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    correctTrade.mutate(
      { tradeId: trade.trade_id, ...changes, reason: reason.trim() },
      { onSuccess: onDone },
    );
  }

  const fields = [
    { label: `Corrected quantity (${order.unit || "units"})`, value: quantity, set: setQuantity },
    // With a price for each month, the API takes no other
    ...(hasMonthPrices(order) ? [] : [{ label: `Corrected ${priceName(order, product)}`, value: price, set: setPrice }]),
    { label: "Corrected portfolio", value: portfolio, set: setPortfolio },
    { label: "Corrected book", value: book, set: setBook },
  ];

  return (
    <form onSubmit={handleSubmit} aria-label="Correct trade" className="space-y-3">
      <p className="text-sm text-slate-600">
        The ETRM is sent the corrected trade. If the counterparty, product, side or delivery
        is wrong, cancel the trade and enter it again.
      </p>
      <div className="flex flex-wrap items-end gap-3">
        {fields.map(({ label, value, set }) => (
          <label key={label} className="text-xs font-medium text-slate-600">
            {label}
            <input
              type="text"
              value={value}
              onChange={(e) => set(e.target.value)}
              className={inputClass}
            />
          </label>
        ))}
        <label className="text-xs font-medium text-slate-600">
          Reason
          <input
            type="text"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            className={`${inputClass} w-80`}
          />
        </label>
        <button type="submit" disabled={correctTrade.isPending || !isComplete} className={primaryButton}>
          {correctTrade.isPending ? "Saving..." : "Save Correction"}
        </button>
        <button type="button" onClick={onClose} className={secondaryButton}>
          Keep As Is
        </button>
      </div>
      {correctTrade.isError && (
        <Notice tone="error">Trade not corrected: {describeError(correctTrade.error)}</Notice>
      )}
    </form>
  );
}
