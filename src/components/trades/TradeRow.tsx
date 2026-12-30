import { useState } from "react";
import { useProduct } from "@/api/hooks";
import type { Order, Trade } from "@/api/types";
import { optionText, orderPrice, orderQuantity } from "@/components/orders/describeTerms";
import { cn } from "@/lib/utils";
import BookingStatus from "./BookingStatus";
import CancelTradeForm from "./CancelTradeForm";
import CorrectTradeForm from "./CorrectTradeForm";
import DeliveryStatus from "./DeliveryStatus";
import TradeHistory from "./TradeHistory";

interface TradeRowProps {
  trade: Trade;
  order: Order | undefined;
  /** Whether this user may correct or cancel it */
  canChange: boolean;
  columns: number;
  onChanged: (trade: Trade) => void;
}

type Panel = "history" | "correct" | "cancel";

export default function TradeRow({ trade, order, canChange, columns, onChanged }: TradeRowProps) {
  const [panel, setPanel] = useState<Panel | null>(null);
  const product = useProduct(order?.instrument);
  const isChangeable = canChange && !!order && !trade.cancelled;
  // Someone else may have cancelled the trade while a form was open
  const shown = panel === "history" || isChangeable ? panel : null;

  function handleDone(changed: Trade) {
    setPanel(null);
    onChanged(changed);
  }

  function toggle(target: Panel, text: string, className: string) {
    return (
      <button
        onClick={() => setPanel(shown === target ? null : target)}
        aria-expanded={shown === target}
        className={cn("block text-xs font-medium whitespace-nowrap", className)}
      >
        {text}
      </button>
    );
  }

  const struck = trade.cancelled && "line-through text-slate-400";

  return (
    <>
      <tr className="align-top">
        <td className="px-3 py-2.5 text-xs">
          <span className="font-mono">{trade.trade_id}</span>
          {trade.version > 1 && (
            <p className="mt-1 text-slate-600">
              Version {trade.version}, {trade.cancelled ? "cancelled" : "corrected"} by{" "}
              {trade.changed_by}: {trade.change_reason}
            </p>
          )}
        </td>
        <td className="px-3 py-2.5 text-xs text-slate-500 whitespace-nowrap">
          {trade.executed_at ? new Date(trade.executed_at).toLocaleString() : "\u2014"}
        </td>
        <td className="px-3 py-2.5">{order?.side ?? "\u2014"}</td>
        <td className="px-3 py-2.5 font-medium text-slate-900">{order?.instrument ?? "\u2014"}
          {order?.option_type && <span className="block">{optionText(order)}</span>}
        </td>
        <td className={cn("px-3 py-2.5 text-right font-mono whitespace-nowrap", struck)}>
          {order?.months.length ? orderQuantity(order, trade.quantity) : trade.quantity} {order?.unit}
        </td>
        <td className={cn("px-3 py-2.5 text-right font-mono whitespace-nowrap", struck)}>{order ? orderPrice(order, trade.price, product) : trade.price}</td>
        <td className="px-3 py-2.5">{order?.counterparty || "\u2014"}</td>
        <td className="px-3 py-2.5">{order?.delivery_period || "\u2014"}
          {!!order?.months.length && <span className="block text-xs text-slate-500">Varies by month</span>}
        </td>
        <td className="px-3 py-2.5"><BookingStatus trade={trade} /></td>
        <td className="px-3 py-2.5"><DeliveryStatus trade={trade} /></td>
        <td className="px-3 py-2.5 space-y-1">
          {isChangeable && toggle("correct", "Correct", "text-blue-600 hover:text-blue-800")}
          {isChangeable && toggle("cancel", "Cancel trade", "text-red-600 hover:text-red-800")}
          {trade.version > 1 && toggle("history", "History", "text-slate-600 hover:text-slate-900")}
        </td>
      </tr>
      {shown && (
        <tr>
          <td colSpan={columns} className="bg-slate-50 px-3 py-4">
            {shown === "history" && <TradeHistory tradeId={trade.trade_id} />}
            {shown === "correct" && order && (
              <CorrectTradeForm trade={trade} order={order} onDone={handleDone} onClose={() => setPanel(null)} />
            )}
            {shown === "cancel" && order && (
              <CancelTradeForm trade={trade} order={order} onDone={handleDone} onClose={() => setPanel(null)} />
            )}
          </td>
        </tr>
      )}
    </>
  );
}
