import { useUnconfirmedTrades } from "@/api/hooks";
import type { Trade } from "@/api/types";
import StatusBadge from "@/components/shared/StatusBadge";

/** What the ETRM answered about a version of a trade. */
function Reply({ trade }: { trade: Trade }) {
  const { data: unconfirmed } = useUnconfirmedTrades();
  if (trade.reply_status === "Waiting") {
    return (
      <>
        <StatusBadge status="Sent" />
        <p className="mt-1 text-xs text-slate-500">Waiting for its answer</p>
      </>
    );
  }
  if (trade.reply_status === "Acknowledged") {
    return (
      <>
        <StatusBadge status={trade.cancelled ? "Cancelled" : "Booked"} />
        <p className="mt-1 text-xs">Deal {trade.deal_number}</p>
        {trade.reply_detail && <p className="mt-1 text-xs text-amber-800">{trade.reply_detail}</p>}
      </>
    );
  }
  // A trade it never took needs no cancelling there, so refusing that is not a problem
  const isSettled = trade.cancelled && unconfirmed?.every((t) => t.trade_id !== trade.trade_id);
  return isSettled ? (
    <p className="text-xs text-slate-500">Never booked in the ETRM</p>
  ) : (
    <>
      <StatusBadge status="Refused" />
      <p className="mt-1 text-xs text-red-700">{trade.reply_detail}</p>
    </>
  );
}

/** Whether the ETRM has a version of a trade, and what it made of it. */
export default function DeliveryStatus({ trade }: { trade: Trade }) {
  if (trade.reply_status) return <Reply trade={trade} />;
  if (!trade.delivery_status) {
    return (
      <span className="text-xs text-slate-500">
        {trade.status === "Booked" ? "Not set up" : "\u2014"}
      </span>
    );
  }
  return (
    <>
      <StatusBadge status={trade.delivery_status} />
      {trade.delivery_status === "Pending" && trade.delivery_detail && (
        <p className="mt-1 text-xs text-amber-800">
          {trade.delivery_attempts} failed: {trade.delivery_detail}
        </p>
      )}
    </>
  );
}
