import type { Trade } from "@/api/types";
import StatusBadge from "@/components/shared/StatusBadge";

/** Whether the downstream system has a version of a trade. */
export default function DeliveryStatus({ trade }: { trade: Trade }) {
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
