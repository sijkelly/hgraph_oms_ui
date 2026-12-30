import { useState } from "react";
import { describeError } from "@/api/client";
import { useChangePriceRequest, useProduct, useQuotePrice } from "@/api/hooks";
import type { PriceRequest } from "@/api/types";
import { priceName } from "@/components/orders/describeTerms";
import Notice from "@/components/shared/Notice";
import { dangerButton, inputClass, primaryButton } from "@/components/shared/styles";
import { cn } from "@/lib/utils";

/** A trader's answer: a price and how long it stands, or that there will not be one. */
export default function AnswerPriceRequest({ request }: { request: PriceRequest }) {
  const quote = useQuotePrice(request.request_id);
  const name = priceName(request.terms, useProduct(request.terms.instrument));
  const change = useChangePriceRequest(request.request_id);
  const [price, setPrice] = useState("");
  const [minutes, setMinutes] = useState("5");
  const [reason, setReason] = useState("");
  const busy = quote.isPending || change.isPending;
  const failure = quote.error ?? change.error;
  const isQuoted = request.status === "Quoted";
  const validMinutes = Number(minutes);
  const canSend = !busy && !!price.trim() && Number.isInteger(validMinutes) && validMinutes >= 1 && validMinutes <= 1440;

  function handleQuote(e: React.FormEvent) {
    e.preventDefault();
    change.reset();
    quote.mutate({ price: price.trim(), valid_minutes: validMinutes }, { onSuccess: () => setPrice("") });
  }

  function handleDecline() {
    quote.reset();
    change.mutate({ action: "decline", reason: reason.trim() });
  }

  return (
    <div className="space-y-4">
      {request.terms.months.length > 0 && <p className="text-slate-600">Your {name} is for every month.</p>}
      <form onSubmit={handleQuote} aria-label="Give a price" className="flex flex-wrap items-end gap-3">
        <label className="text-xs font-medium text-slate-600">
          {isQuoted ? "New" : "Your"} {name}
          <input
            type="text" // not a decimal keypad: phones' have no minus sign
            value={price}
            onChange={(e) => setPrice(e.target.value)}
            className={cn(inputClass, "w-28")}
          />
        </label>
        <label className="text-xs font-medium text-slate-600">
          Good for (minutes)
          <input
            type="text"
            inputMode="numeric"
            value={minutes}
            onChange={(e) => setMinutes(e.target.value)}
            className={cn(inputClass, "w-24")}
          />
        </label>
        <button type="submit" disabled={!canSend} className={primaryButton}>
          {quote.isPending ? "Sending..." : isQuoted ? "Change Price" : "Send Price"}
        </button>
      </form>
      <div className="flex flex-wrap items-end gap-3">
        <label className="text-xs font-medium text-slate-600">
          Reason for no price (optional)
          <input
            type="text"
            maxLength={500}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            className={cn(inputClass, "w-56")}
          />
        </label>
        <button type="button" onClick={handleDecline} disabled={busy} className={dangerButton}>
          {isQuoted ? "Take Back" : "Decline"}
        </button>
      </div>
      {failure && (
        <Notice tone="error">
          {quote.isError ? "Price not sent" : "Not declined"}: {describeError(failure)}
        </Notice>
      )}
    </div>
  );
}
