import { cn } from "@/lib/utils";

const statusColors: Record<string, string> = {
  Active: "bg-green-100 text-green-800",
  Suspended: "bg-yellow-100 text-yellow-800",
  Expired: "bg-red-100 text-red-800",
  "Under Review": "bg-blue-100 text-blue-800",
  // Orders
  Pending: "bg-slate-100 text-slate-700",
  Working: "bg-blue-100 text-blue-800",
  Filled: "bg-green-100 text-green-800",
  "Partially Filled": "bg-amber-100 text-amber-800",
  Rejected: "bg-red-100 text-red-800",
  Cancelled: "bg-gray-100 text-gray-500",
  // Proposals
  Proposed: "bg-amber-100 text-amber-800",
  Confirmed: "bg-green-100 text-green-800",
  Dismissed: "bg-gray-100 text-gray-500",
  // Trades
  Booked: "bg-green-100 text-green-800",
  Failed: "bg-red-100 text-red-800",
  "Not needed": "bg-gray-100 text-gray-500",
  Sent: "bg-green-100 text-green-800",
  Refused: "bg-red-100 text-red-800",
  // Limit extensions
  Requested: "bg-amber-100 text-amber-800",
  Approved: "bg-green-100 text-green-800",
  Declined: "bg-red-100 text-red-800",
};

interface StatusBadgeProps {
  status: string;
}

export default function StatusBadge({ status }: StatusBadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium",
        statusColors[status] ?? "bg-gray-100 text-gray-800",
      )}
    >
      {status}
    </span>
  );
}
