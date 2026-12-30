import { useMemo, useState } from "react";
import { describeError } from "@/api/client";
import { useChangePriceRequest, useOrderAtQuote, useProduct } from "@/api/hooks";
import type { PriceRequest } from "@/api/types";
import CreditLeft from "@/components/credit/CreditLeft";
import { orderPrice } from "@/components/orders/describeTerms";
import SubmittedNotice from "@/components/orders/SubmittedNotice";
import Notice from "@/components/shared/Notice";
import { dangerButton, primaryButton, secondaryButton } from "@/components/shared/styles";

/** Place the order at the trader's price, ask for another, or drop it. Only a person's click orders. */
export default function TakeQuote({ request }: { request: PriceRequest }) {
  const order = useOrderAtQuote(request.request_id);
  const product = useProduct(request.terms.instrument);
  const show = (price: string) => orderPrice(request.terms, price, product);
  const change = useChangePriceRequest(request.request_id);
  // The price under the order button changes only on a click: a refresh must never swap it as someone presses
  const [seen, setSeen] = useState(request.price);
  if (seen !== request.price && (!seen || !request.price)) setSeen(request.price);
  const hasChanged = !!seen && seen !== request.price;

  const terms = useMemo(
    () => ({ ...request.terms, price: request.price, order_type: "Limit" }),
    [request.terms, request.price],
  );
  const isOpen = request.status === "Asked" || request.status === "Quoted";
  const isQuoted = request.status === "Quoted";
  const busy = order.isPending || change.isPending;
  const failure = order.error ?? change.error;

  function handleOrder() {
    change.reset();
    order.mutate(seen);
  }

  function handleChange(action: "ask-again" | "withdraw") {
    order.reset();
    change.mutate({ action });
  }

  return (
    <div className="space-y-4">
      {isQuoted && !request.expired && <CreditLeft terms={terms} />}
      {isQuoted && !request.expired && hasChanged && (
        <Notice tone="warning">
          The trader has changed the price from {show(seen)} to {show(request.price)}.{" "}
          <button type="button" onClick={() => setSeen(request.price)} className="font-semibold underline">
            Use the new price
          </button>
        </Notice>
      )}
      {isOpen && (
        <div className="flex flex-wrap gap-3">
          {isQuoted && !request.expired && !hasChanged && (
            <button type="button" onClick={handleOrder} disabled={busy} className={primaryButton}>
              {order.isPending ? "Submitting..." : `${request.terms.side} at ${show(seen)}`}
            </button>
          )}
          {isQuoted && (
            <button
              type="button"
              onClick={() => handleChange("ask-again")}
              disabled={busy}
              className={request.expired ? primaryButton : secondaryButton}
            >
              Ask Again
            </button>
          )}
          <button type="button" onClick={() => handleChange("withdraw")} disabled={busy} className={dangerButton}>
            Withdraw
          </button>
        </div>
      )}
      {order.isSuccess && <SubmittedNotice order={order.data} />}
      {failure && (
        <Notice tone="error">
          {order.isError ? "Order not submitted" : "Request not changed"}: {describeError(failure)}
        </Notice>
      )}
    </div>
  );
}
