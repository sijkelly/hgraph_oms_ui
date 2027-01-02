import { useState } from "react";
import { describeError } from "@/api/client";
import { useAskForPrice } from "@/api/hooks";
import { useAuth } from "@/auth/AuthContext";
import { isTrader } from "@/auth/isTrader";
import type { OrderFormData } from "@/components/orders/OrderFields";
import { quantityText } from "@/components/orders/describeTerms";
import Notice from "@/components/shared/Notice";
import { inputClass, secondaryButton } from "@/components/shared/styles";
import { cn } from "@/lib/utils";

interface AskForPriceProps {
  terms: OrderFormData;
  /** What is still needed, in words; empty once it can be asked */
  missing: string;
  onIncomplete: () => void;
}

/** Ask the desk to price the order being typed. For Sales: a trader knows the price. */
export default function AskForPrice({ terms, missing, onIncomplete }: AskForPriceProps) {
  const { entitlements } = useAuth();
  const ask = useAskForPrice();
  const [note, setNote] = useState("");
  const [isTried, setIsTried] = useState(false);
  if (isTrader(entitlements)) return null;

  function handleAsk() {
    setIsTried(!!missing);
    if (missing) return onIncomplete();
    // The order's own price and type are left out: the trader's answer decides both
    const { instrument, side, quantity, unit, counterparty, delivery_period, portfolio, book, option_type, strike } = terms;
    const months = terms.months.map((month) => ({ ...month, price: "" }));
    ask.mutate(
      {
        instrument, side, quantity, unit, counterparty, delivery_period, portfolio, book, option_type, strike, months,
        note: note.trim(),
      },
      { onSuccess: () => setNote("") },
    );
  }

  return (
    <section aria-label="Ask for a price" className="space-y-3 border-t border-slate-200 pt-4">
      <p className="text-sm text-slate-600">No price yet? Ask a trader. Nothing is ordered until you accept their price.</p>
      <div className="flex flex-wrap items-end gap-3">
        <label className="text-xs font-medium text-slate-600">
          Note for the trader (optional)
          <input
            type="text"
            maxLength={500}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            className={cn(inputClass, "w-96")}
          />
        </label>
        <button type="button" onClick={handleAsk} disabled={ask.isPending} className={secondaryButton}>
          {ask.isPending ? "Asking..." : "Ask for a Price"}
        </button>
      </div>
      {isTried && missing && <Notice tone="warning">To ask for a price, fill in the {missing}.</Notice>}
      {ask.isSuccess && (
        <Notice tone="success">
          Asked for a price on {quantityText(ask.data.terms)} of {ask.data.terms.instrument} (
          {ask.data.request_id}). It shows on the desk when a trader answers.
        </Notice>
      )}
      {ask.isError && <Notice tone="error">Price not asked for: {describeError(ask.error)}</Notice>}
    </section>
  );
}
