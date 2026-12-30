import { Link } from "react-router-dom";
import { useOrderTrades, useProduct } from "@/api/hooks";
import type { Order, Trade } from "@/api/types";
import { orderPrice, orderQuantity } from "@/components/orders/describeTerms";
import BookingStatus from "@/components/trades/BookingStatus";
import DeliveryStatus from "@/components/trades/DeliveryStatus";

/** Once a trade is on its way to the ETRM, how it stands there says more than that it was booked here. */
function isWithEtrm(trade: Trade): boolean {
  return trade.status === "Booked" && !trade.cancelled && !!(trade.delivery_status || trade.reply_status);
}

/** An order's fills and whether each was booked. They are corrected and cancelled on the Trades page. */
export default function OrderFills({ order }: { order: Order }) {
  const { data: trades = [] } = useOrderTrades(order.order_id);
  const product = useProduct(order.instrument);
  if (trades.length === 0) return null;
  return (
    <div className="space-y-2 text-sm">
      <ul aria-label="Fills" className="space-y-2">
        {trades.map((trade) => (
          <li key={trade.trade_id} className="flex items-start justify-between gap-x-4">
            <span className="whitespace-nowrap">
              {orderQuantity(order, trade.quantity)} at {orderPrice(order, trade.price, product)}
            </span>
            <span className="text-right">
              {isWithEtrm(trade) ? <DeliveryStatus trade={trade} /> : <BookingStatus trade={trade} />}
            </span>
          </li>
        ))}
      </ul>
      <Link to={`/trades?order=${encodeURIComponent(order.order_id)}`} className="text-blue-600 hover:text-blue-800">
        Open these trades
      </Link>
    </div>
  );
}
