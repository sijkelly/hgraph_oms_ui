import { useState } from "react";
import { describeError } from "@/api/client";
import { useCancelTrade } from "@/api/hooks";
import type { Order, Trade } from "@/api/types";
import Notice from "@/components/shared/Notice";
import { dangerButton, inputClass, secondaryButton } from "@/components/shared/styles";

interface CancelTradeFormProps {
  trade: Trade;
  order: Order;
  onDone: (changed: Trade) => void;
  onClose: () => void;
}

export default function CancelTradeForm({ trade, order, onDone, onClose }: CancelTradeFormProps) {
  const cancelTrade = useCancelTrade();
  const [reason, setReason] = useState("");

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    cancelTrade.mutate({ tradeId: trade.trade_id, reason: reason.trim() }, { onSuccess: onDone });
  }

  return (
    <form onSubmit={handleSubmit} aria-label="Cancel trade" className="space-y-3">
      <p className="text-sm text-slate-600">
        This cannot be undone.{" "}
        {order.status !== "Cancelled" &&
          `The order will be open for these ${trade.quantity} ${order.unit} again, so cancel it too if it should not trade.`}
      </p>
      <div className="flex flex-wrap items-end gap-3">
        <label className="text-xs font-medium text-slate-600">
          Reason
          <input
            type="text"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            className={`${inputClass} w-80`}
          />
        </label>
        <button type="submit" disabled={cancelTrade.isPending || !reason.trim()} className={dangerButton}>
          {cancelTrade.isPending ? "Cancelling..." : "Confirm Cancellation"}
        </button>
        <button type="button" onClick={onClose} className={secondaryButton}>
          Keep Trade
        </button>
      </div>
      {cancelTrade.isError && (
        <Notice tone="error">Trade not cancelled: {describeError(cancelTrade.error)}</Notice>
      )}
    </form>
  );
}
