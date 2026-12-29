import { useState } from "react";
import { X } from "lucide-react";
import { describeError } from "@/api/client";
import { useCancelOrder, useCurrentUser, useDecideOrder, useOrderTrades } from "@/api/hooks";
import type { Order } from "@/api/types";
import { useAuth } from "@/auth/AuthContext";
import CreditHold from "@/components/credit/CreditHold";
import Field from "@/components/shared/Field";
import Notice from "@/components/shared/Notice";
import { dangerButton, primaryButton, secondaryButton } from "@/components/shared/styles";
import TradeTable from "@/components/trades/TradeTable";
import AmendForm from "./AmendForm";
import FillForm from "./FillForm";
import { OPEN_STATUSES } from "./OrderFields";

interface OrderDetailPanelProps {
  order: Order;
  onClose: () => void;
}

export default function OrderDetailPanel({ order, onClose }: OrderDetailPanelProps) {
  const [amending, setAmending] = useState(false);
  const decideOrder = useDecideOrder();
  const cancelOrder = useCancelOrder();
  const trades = useOrderTrades(order.order_id);
  const { userId } = useAuth();
  const { data: currentUser } = useCurrentUser(userId);
  const mustNotFill = currentUser?.self_fill_allowed === false && order.entered_by.includes(userId);

  const isPending = order.status === "Pending";
  const isOpen = OPEN_STATUSES.has(order.status);
  const isFillable = isOpen && !isPending;
  const busy = decideOrder.isPending || cancelOrder.isPending;
  const failure = decideOrder.error ?? cancelOrder.error;

  function decide(status: "Working" | "Rejected") {
    cancelOrder.reset();
    decideOrder.mutate({ orderId: order.order_id, status });
  }

  function cancel() {
    decideOrder.reset();
    cancelOrder.mutate(order.order_id);
  }

  return (
    <section
      aria-label="Order detail"
      className="rounded-lg border border-slate-200 bg-white shadow-sm"
    >
      <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
        <h3 className="text-sm font-semibold text-slate-900">
          Order Detail — {order.order_id}
        </h3>
        <button
          onClick={onClose}
          aria-label="Close order detail"
          className="text-slate-400 hover:text-slate-600"
        >
          <X size={16} />
        </button>
      </div>

      <dl className="p-4 grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
        <Field label="Status" value={order.status} />
        <Field label="Side" value={order.side} />
        <Field label="Instrument" value={order.instrument} />
        <Field label="Quantity" value={`${order.quantity} ${order.unit}`} />
        <Field label="Order Type" value={order.order_type} />
        <Field label="Price" value={order.price} />
        <Field label="Filled" value={order.filled_quantity} />
        <Field label="Average Fill Price" value={order.average_price} />
        <Field label="Counterparty" value={order.counterparty} />
        <Field label="Delivery Period" value={order.delivery_period} />
        <Field label="Portfolio" value={order.portfolio} />
        <Field label="Book" value={order.book} />
        <Field label="Entered By" value={order.created_by} />
        <Field label="Created" value={new Date(order.created_at).toLocaleString()} />
        <Field label="Last Changed By" value={order.updated_by} />
        <Field label="Updated" value={new Date(order.updated_at).toLocaleString()} />
      </dl>

      {order.reason && (
        <p className="px-4 pb-4 text-sm text-red-700">
          <span className="font-medium">Reason:</span> {order.reason}
        </p>
      )}

      <CreditHold order={order} className="border-t border-slate-200 p-4" />

      {isOpen && (
        <div className="border-t border-slate-200 p-4 space-y-4">
          {isFillable &&
            (mustNotFill ? (
              <p className="text-sm text-slate-600">
                You entered or amended this order, so someone else must record its fills.
              </p>
            ) : (
              <FillForm order={order} />
            ))}
          {amending && <AmendForm order={order} onDone={() => setAmending(false)} />}

          <div className="flex flex-wrap gap-2">
            {isPending && (
              <>
                <button onClick={() => decide("Working")} disabled={busy} className={primaryButton}>
                  Accept Order
                </button>
                <button onClick={() => decide("Rejected")} disabled={busy} className={dangerButton}>
                  Reject Order
                </button>
              </>
            )}
            {!amending && (
              <button onClick={() => setAmending(true)} className={secondaryButton}>
                Amend
              </button>
            )}
            <button onClick={cancel} disabled={busy} className={dangerButton}>
              Cancel Order
            </button>
          </div>

          {failure && <Notice tone="error">Order not changed: {describeError(failure)}</Notice>}
        </div>
      )}

      {trades.data && trades.data.length > 0 && (
        <div className="border-t border-slate-200 p-4">
          <h4 className="text-sm font-semibold text-slate-900 mb-2">Trades</h4>
          <TradeTable trades={trades.data} orders={[order]} />
        </div>
      )}
    </section>
  );
}
