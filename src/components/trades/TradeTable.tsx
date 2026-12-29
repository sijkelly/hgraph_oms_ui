import type { Order, Trade } from "@/api/types";
import StatusBadge from "@/components/shared/StatusBadge";

interface TradeTableProps {
  trades: Trade[];
  /** Where a trade's terms come from: the API's trade record holds only the fill */
  orders: Order[];
}

export default function TradeTable({ trades, orders }: TradeTableProps) {
  const ordersById = new Map(orders.map((o) => [o.order_id, o]));

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-slate-200 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
            <th className="px-3 py-3">Trade</th>
            <th className="px-3 py-3">Executed</th>
            <th className="px-3 py-3">Side</th>
            <th className="px-3 py-3">Instrument</th>
            <th className="px-3 py-3 text-right">Qty</th>
            <th className="px-3 py-3 text-right">Price</th>
            <th className="px-3 py-3">Counterparty</th>
            <th className="px-3 py-3">Delivery</th>
            <th className="px-3 py-3">Booking</th>
            <th className="px-3 py-3">Sent downstream</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {trades.map((trade) => {
            const order = ordersById.get(trade.order_id);
            return (
              <tr key={trade.trade_id} className="align-top">
                <td className="px-3 py-2.5 text-xs font-mono">{trade.trade_id}</td>
                <td className="px-3 py-2.5 text-xs text-slate-500 whitespace-nowrap">
                  {trade.executed_at ? new Date(trade.executed_at).toLocaleString() : "\u2014"}
                </td>
                <td className="px-3 py-2.5">{order?.side ?? "\u2014"}</td>
                <td className="px-3 py-2.5 font-medium text-slate-900">
                  {order?.instrument ?? "\u2014"}
                </td>
                <td className="px-3 py-2.5 text-right font-mono whitespace-nowrap">
                  {trade.quantity} {order?.unit}
                </td>
                <td className="px-3 py-2.5 text-right font-mono">{trade.price}</td>
                <td className="px-3 py-2.5">{order?.counterparty || "\u2014"}</td>
                <td className="px-3 py-2.5">{order?.delivery_period || "\u2014"}</td>
                <td className="px-3 py-2.5">
                  <StatusBadge status={trade.status} />
                  {trade.status === "Failed" && (
                    <p className="mt-1 text-xs text-red-700">{trade.detail}</p>
                  )}
                </td>
                <td className="px-3 py-2.5">
                  {trade.delivery_status ? (
                    <StatusBadge status={trade.delivery_status} />
                  ) : (
                    <span className="text-xs text-slate-500">
                      {trade.status === "Failed" ? "\u2014" : "Not set up"}
                    </span>
                  )}
                  {trade.delivery_status === "Pending" && trade.delivery_detail && (
                    <p className="mt-1 text-xs text-amber-800">
                      {trade.delivery_attempts} failed: {trade.delivery_detail}
                    </p>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
