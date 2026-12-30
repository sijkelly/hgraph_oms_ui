import { useState } from "react";
import { describeError } from "@/api/client";
import { useCancelOrder, useCurrentUser, useDecideOrder } from "@/api/hooks";
import type { Order } from "@/api/types";
import { useAuth } from "@/auth/AuthContext";
import Notice from "@/components/shared/Notice";
import { dangerButton, primaryButton, secondaryButton } from "@/components/shared/styles";
import { cn } from "@/lib/utils";
import AmendForm from "./AmendForm";
import FillForm from "./FillForm";
import { OPEN_STATUSES } from "./OrderFields";

interface OrderActionsProps {
  order: Order;
  className?: string;
}

/** What can be done to an open order: accept, reject, fill, amend or cancel it. */
export default function OrderActions({ order, className }: OrderActionsProps) {
  const [amending, setAmending] = useState(false);
  const decideOrder = useDecideOrder();
  const cancelOrder = useCancelOrder();
  const { userId, entitlements } = useAuth();
  const { data: currentUser } = useCurrentUser(userId);
  const mustNotFill = currentUser?.self_fill_allowed === false && order.entered_by.includes(userId);

  // The API makes the same checks
  const may = (action: string) => entitlements?.allowed_actions.includes(action) ?? false;
  const canTrade = may("execute_trade");
  const canCancel = canTrade || (may("place_order") && order.entered_by.includes(userId));
  const canAmend = canCancel && may("place_order");

  const isPending = order.status === "Pending";
  const isFillable = !isPending;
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

  if (!OPEN_STATUSES.has(order.status)) return null;

  return (
    <div className={cn("space-y-4", className)}>
      {isFillable && canTrade &&
        (mustNotFill ? (
          <p className="text-sm text-slate-600">
            You entered or amended this order, so someone else must record its fills.
          </p>
        ) : (
          <FillForm order={order} />
        ))}
      {amending && <AmendForm order={order} onDone={() => setAmending(false)} />}

      {isPending && !canTrade && !order.credit_hold && (
        <p className="text-sm text-slate-600">Waiting for a trader to accept it.</p>
      )}

      <div className="flex flex-wrap gap-2">
        {isPending && canTrade && (
          <>
            <button onClick={() => decide("Working")} disabled={busy} className={primaryButton}>
              Accept Order
            </button>
            <button onClick={() => decide("Rejected")} disabled={busy} className={dangerButton}>
              Reject Order
            </button>
          </>
        )}
        {canAmend && !amending && (
          <button onClick={() => setAmending(true)} className={secondaryButton}>
            Amend
          </button>
        )}
        {canCancel && (
          <button onClick={cancel} disabled={busy} className={dangerButton}>
            Cancel Order
          </button>
        )}
      </div>

      {failure && <Notice tone="error">Order not changed: {describeError(failure)}</Notice>}
    </div>
  );
}
