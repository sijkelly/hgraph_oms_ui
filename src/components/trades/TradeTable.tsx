import { useState } from "react";
import { useCurrentUser } from "@/api/hooks";
import type { Order, Trade } from "@/api/types";
import { useAuth } from "@/auth/AuthContext";
import { OPEN_STATUSES, remainingQuantity } from "@/components/orders/OrderFields";
import Notice from "@/components/shared/Notice";
import TradeRow from "./TradeRow";

interface TradeTableProps {
  trades: Trade[];
  /** Where a trade's terms come from: the API's trade record holds only the fill */
  orders: Order[];
}

const HEADINGS = [
  "Trade", "Executed", "Side", "Instrument", "Qty", "Price", "Counterparty", "Delivery", "Booked here", "Booked in ETRM", "",
];
const RIGHT_ALIGNED = new Set(["Qty", "Price"]);

export default function TradeTable({ trades, orders }: TradeTableProps) {
  const { userId } = useAuth();
  const { data: currentUser } = useCurrentUser(userId);
  const [changed, setChanged] = useState<Trade | null>(null);
  const ordersById = new Map(orders.map((o) => [o.order_id, o]));

  /** The API makes the same checks. */
  function canChange(order: Order | undefined): boolean {
    if (!order || !currentUser?.allowed_actions.includes("correct_trade")) return false;
    return currentUser.self_fill_allowed || !order.entered_by.includes(userId);
  }

  const changedOrder = changed && ordersById.get(changed.order_id);

  return (
    <div className="space-y-3">
      {changed && (
        <Notice tone="success">
          Trade {changed.trade_id} {changed.cancelled ? "cancelled" : "corrected"}.
          {changedOrder && OPEN_STATUSES.has(changedOrder.status) && (
            <>
              {" "}Order {changedOrder.order_id} is open for {remainingQuantity(changedOrder)}{" "}
              {changedOrder.unit}: cancel it too if that should not trade.
            </>
          )}
        </Notice>
      )}
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-slate-200 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
              {HEADINGS.map((heading) => (
                <th key={heading} className={`px-3 py-3 ${RIGHT_ALIGNED.has(heading) ? "text-right" : ""}`}>
                  {heading}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {trades.map((trade) => {
              const order = ordersById.get(trade.order_id);
              return (
                <TradeRow
                  key={trade.trade_id}
                  trade={trade}
                  order={order}
                  canChange={canChange(order)}
                  columns={HEADINGS.length}
                  onChanged={setChanged}
                />
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
