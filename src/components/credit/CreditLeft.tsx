import { useCreditRoom } from "@/api/hooks";
import type { CreditRoom, OrderRequest } from "@/api/types";
import { useAuth } from "@/auth/AuthContext";
import { isTrader } from "@/auth/isTrader";
import { hasMonthPrices, hasQuantity } from "@/components/orders/describeTerms";
import Notice from "@/components/shared/Notice";
import { cn, formatCurrency } from "@/lib/utils";
import { useSettled } from "@/lib/useSettled";

interface CreditLeftProps {
  terms: OrderRequest;
  /** Given once the order is entered, so that it is not counted twice */
  orderId?: string;
  /** Leave out why credit would refuse the order, where that is already on screen or already decided */
  hideProblem?: boolean;
}

function Figures({ room, isOption, hideProblem }: { room: CreditRoom; isOption: boolean; hideProblem: boolean }) {
  const { currency, limit, used, order_value, left, problem } = room;
  if (room.checked === false) {
    return (
      <p className="text-sm text-slate-600">
        Credit does not apply: this is an exchange contract, checked against the desk's position limits instead.
      </p>
    );
  }
  const isOver = left !== null && left < 0;
  const lines: [string, number | null][] = [
    [isOption ? "This order is worth, at its strike" : "This order is worth", order_value],
    ["Credit limit", limit],
    ["Already used, with open orders", used],
  ];
  return (
    <>
      <dl className="space-y-1.5 text-sm">
        {lines.map(
          ([name, amount]) =>
            amount !== null && (
              <div key={name} className="flex justify-between gap-4">
                <dt className="text-slate-500">{name}</dt>
                <dd className="tabular-nums">{formatCurrency(amount, currency)}</dd>
              </div>
            ),
        )}
        {left !== null && (
          <div className={cn("flex justify-between gap-4 text-base font-semibold", isOver && "text-red-700")}>
            <dt>{isOver ? "Over the limit by" : "Credit left after it"}</dt>
            <dd className="tabular-nums">{formatCurrency(Math.abs(left), currency)}</dd>
          </div>
        )}
      </dl>
      {problem && !hideProblem && (
        <Notice tone="warning">
          {isOver ? "There is not enough credit for this order as it stands." : `Credit does not allow this order as it stands: ${problem}`}
        </Notice>
      )}
    </>
  );
}

/** What an order takes from the customer's credit, and what that leaves. Not shown to traders. */
export default function CreditLeft({ terms, orderId, hideProblem = false }: CreditLeftProps) {
  const { entitlements } = useAuth();
  const settled = useSettled(terms);
  const isComplete = !!(
    settled.instrument &&
    settled.side &&
    hasQuantity(settled) &&
    settled.unit &&
    settled.counterparty &&
    (settled.price || hasMonthPrices(settled) || settled.order_type === "Market")
  );
  const { data, error } = useCreditRoom(settled, orderId, !isTrader(entitlements) && (!!orderId || isComplete));

  if (isTrader(entitlements) || (!orderId && !isComplete)) return null;
  // Figures for terms that have since been changed would be wrong
  const isCurrent = !!orderId || settled === terms;
  return (
    <section aria-label="Customer credit" className="space-y-3">
      {isCurrent && data ? (
        <Figures room={data} isOption={!!terms.option_type} hideProblem={hideProblem} />
      ) : (
        <p className="text-sm text-slate-500">
          {isCurrent && error ? `Credit cannot be worked out: ${error.message}` : "Working out the credit left..."}
        </p>
      )}
    </section>
  );
}
