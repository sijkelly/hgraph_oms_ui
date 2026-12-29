import type { Trade } from "@/api/types";
import StatusBadge from "@/components/shared/StatusBadge";

/** Whether a version of a trade was booked, and if not, why. */
export default function BookingStatus({ trade }: { trade: Trade }) {
  // A cancellation is booked too, but "Booked" beside a cancelled trade would mislead
  const status = trade.cancelled && trade.status === "Booked" ? "Cancelled" : trade.status;
  return (
    <>
      <StatusBadge status={status} />
      {trade.status !== "Booked" && (
        <p className={`mt-1 text-xs ${trade.status === "Failed" ? "text-red-700" : "text-slate-500"}`}>
          {trade.detail}
        </p>
      )}
    </>
  );
}
