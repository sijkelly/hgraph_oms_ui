import { Link } from "react-router-dom";
import { useOrderTrades } from "@/api/hooks";
import BookingStatus from "@/components/trades/BookingStatus";
import { formatQuantity } from "@/lib/utils";

/** An order's fills and whether each was booked. They are corrected and cancelled on the Trades page. */
export default function OrderFills({ orderId }: { orderId: string }) {
  const { data: trades = [] } = useOrderTrades(orderId);
  if (trades.length === 0) return null;
  return (
    <div className="space-y-2 text-sm">
      <ul aria-label="Fills" className="space-y-2">
        {trades.map((trade) => (
          <li key={trade.trade_id} className="flex flex-wrap items-start justify-between gap-x-4">
            <span>
              {formatQuantity(trade.quantity)} at {trade.price}
            </span>
            <span>
              <BookingStatus trade={trade} />
            </span>
          </li>
        ))}
      </ul>
      <Link to={`/trades?order=${encodeURIComponent(orderId)}`} className="text-blue-600 hover:text-blue-800">
        Open these trades
      </Link>
    </div>
  );
}
