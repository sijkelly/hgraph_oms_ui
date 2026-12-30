import { useTradeHistory } from "@/api/hooks";
import type { Trade } from "@/api/types";
import Notice from "@/components/shared/Notice";
import BookingStatus from "./BookingStatus";
import DeliveryStatus from "./DeliveryStatus";

function whatHappened(version: Trade): string {
  if (version.cancelled) return "Cancelled";
  return version.version === 1 ? "Filled" : "Corrected";
}

/** Every version of a trade, oldest first. */
export default function TradeHistory({ tradeId }: { tradeId: string }) {
  const { data: versions, error } = useTradeHistory(tradeId);

  if (error) return <Notice tone="error">History could not be loaded: {error.message}</Notice>;
  if (!versions) return <p className="text-sm text-slate-500">Loading history...</p>;

  return (
    <table aria-label={`History of ${tradeId}`} className="w-full text-sm bg-white border border-slate-200">
      <thead>
        <tr className="border-b border-slate-200 text-left text-xs font-medium text-slate-500">
          <th className="px-3 py-2">Version</th>
          <th className="px-3 py-2">What happened</th>
          <th className="px-3 py-2">When</th>
          <th className="px-3 py-2">By</th>
          <th className="px-3 py-2">Reason</th>
          <th className="px-3 py-2 text-right">Qty</th>
          <th className="px-3 py-2 text-right">Price</th>
          <th className="px-3 py-2">Portfolio</th>
          <th className="px-3 py-2">Book</th>
          <th className="px-3 py-2">Booked here</th>
          <th className="px-3 py-2">Booked in ETRM</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-slate-100">
        {versions.map((version) => (
          <tr key={version.version} className="align-top">
            <td className="px-3 py-2">{version.version}</td>
            <td className="px-3 py-2">{whatHappened(version)}</td>
            <td className="px-3 py-2 text-xs text-slate-500 whitespace-nowrap">
              {new Date(version.updated_at).toLocaleString()}
            </td>
            <td className="px-3 py-2">{version.changed_by || "\u2014"}</td>
            <td className="px-3 py-2">{version.change_reason || "\u2014"}</td>
            <td className="px-3 py-2 text-right font-mono">{version.quantity}</td>
            <td className="px-3 py-2 text-right font-mono">{version.price}</td>
            <td className="px-3 py-2">{version.portfolio || "\u2014"}</td>
            <td className="px-3 py-2">{version.book || "\u2014"}</td>
            <td className="px-3 py-2"><BookingStatus trade={version} /></td>
            <td className="px-3 py-2"><DeliveryStatus trade={version} /></td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
