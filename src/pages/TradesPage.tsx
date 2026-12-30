import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useOrders, useTrades } from "@/api/hooks";
import type { Trade } from "@/api/types";
import Card from "@/components/shared/Card";
import Notice from "@/components/shared/Notice";
import TradeTable from "@/components/trades/TradeTable";
import { cn } from "@/lib/utils";

const FILTERS: { label: string; matches: (trade: Trade) => boolean }[] = [
  { label: "All", matches: () => true },
  { label: "Booked", matches: (t) => t.status === "Booked" && !t.cancelled },
  { label: "Failed to book", matches: (t) => t.status === "Failed" },
  { label: "Cancelled", matches: (t) => t.cancelled },
  { label: "Waiting to send", matches: (t) => t.delivery_status === "Pending" },
];

export default function TradesPage() {
  const { data: allTrades = [], isLoading, error } = useTrades();
  const [params] = useSearchParams();
  const orderId = params.get("order");
  const trades = orderId ? allTrades.filter((t) => t.order_id === orderId) : allTrades;
  const { data: orders = [] } = useOrders();
  const [filter, setFilter] = useState(FILTERS[0]);

  // The API lists the oldest first; a trader looks for the latest
  const shown = trades.filter(filter.matches).reverse();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Trades</h1>
        <p className="text-sm text-slate-500 mt-1">
          Every fill becomes a trade, which is booked and then sent to the downstream system. So is every
          correction and cancellation.
        </p>
      </div>

      {orderId && (
        <p className="text-sm text-slate-700">
          Only the trades of order {orderId}.{" "}
          <Link to="/trades" className="text-blue-600 hover:text-blue-800">
            Show all trades
          </Link>
        </p>
      )}

      <div className="flex flex-wrap gap-2">
        {FILTERS.map((option) => (
          <button
            key={option.label}
            onClick={() => setFilter(option)}
            aria-pressed={option === filter}
            className={cn(
              "rounded-full border px-3 py-1 text-sm",
              option === filter
                ? "border-blue-600 bg-blue-600 text-white"
                : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50",
            )}
          >
            {option.label} ({trades.filter(option.matches).length})
          </button>
        ))}
      </div>

      <Card>
        {error && <Notice tone="error">Trades could not be refreshed: {error.message}</Notice>}
        {isLoading ? (
          <p className="text-sm text-slate-500">Loading trades...</p>
        ) : trades.length > 0 ? (
          <>
            <TradeTable trades={shown} orders={orders} />
            {shown.length === 0 && (
              <p className="mt-3 text-sm text-slate-500">No trades match this filter.</p>
            )}
          </>
        ) : (
          !error && (
            <p className="text-sm text-slate-500">
              No trades yet. Recording a fill on an order creates one.
            </p>
          )
        )}
      </Card>
    </div>
  );
}
