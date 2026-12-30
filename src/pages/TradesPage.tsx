import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useOrders, useTrades, useUnconfirmedTrades } from "@/api/hooks";
import type { Trade } from "@/api/types";
import Card from "@/components/shared/Card";
import Notice from "@/components/shared/Notice";
import TradeTable from "@/components/trades/TradeTable";
import { cn } from "@/lib/utils";

interface Filter {
  label: string;
  /** `refused` and `unanswered` are the IDs of trades that stand so in the ETRM */
  matches: (trade: Trade, refused: ReadonlySet<string>, unanswered: ReadonlySet<string>) => boolean;
}

const FILTERS: Filter[] = [
  { label: "All", matches: () => true },
  { label: "Booked", matches: (t) => t.status === "Booked" && !t.cancelled },
  { label: "Failed to book", matches: (t) => t.status === "Failed" },
  { label: "Cancelled", matches: (t) => t.cancelled },
  { label: "Waiting to send", matches: (t) => t.delivery_status === "Pending" },
];

/** Only where the ETRM answers */
const REPLY_FILTERS: Filter[] = [
  { label: "Waiting for an answer", matches: (t, _, unanswered) => unanswered.has(t.trade_id) },
  { label: "Refused", matches: (t, refused) => refused.has(t.trade_id) },
];

const idsOf = (trades: Trade[]) => new Set(trades.map((t) => t.trade_id));

export default function TradesPage() {
  const { data: allTrades = [], isLoading, error } = useTrades();
  const [params] = useSearchParams();
  const orderId = params.get("order");
  const trades = orderId ? allTrades.filter((t) => t.order_id === orderId) : allTrades;
  const { data: orders = [] } = useOrders();
  const { data: unconfirmed = [], error: unconfirmedError } = useUnconfirmedTrades();
  const refused = idsOf(unconfirmed.filter((t) => t.reply_status === "Rejected"));
  const unanswered = idsOf(unconfirmed.filter((t) => t.reply_status === "Waiting"));
  const filters = allTrades.some((t) => t.reply_status) ? [...FILTERS, ...REPLY_FILTERS] : FILTERS;
  const [filter, setFilter] = useState(FILTERS[0]);

  // The API lists the oldest first; a trader looks for the latest
  const shown = trades.filter((t) => filter.matches(t, refused, unanswered)).reverse();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Trades</h1>
        <p className="text-sm text-slate-500 mt-1">
          Every fill becomes a trade, which is booked and then sent to the ETRM. So is every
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
        {filters.map((option) => (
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
            {option.label} ({trades.filter((t) => option.matches(t, refused, unanswered)).length})
          </button>
        ))}
      </div>

      {trades.some((t) => refused.has(t.trade_id)) && (
        <Notice tone="error">
          The ETRM refused some trades. Each has to be put right and processed again there, or cancelled
          here.
        </Notice>
      )}

      <Card>
        {unconfirmedError && (
          <Notice tone="error">The ETRM's answers could not be refreshed: {unconfirmedError.message}</Notice>
        )}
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
