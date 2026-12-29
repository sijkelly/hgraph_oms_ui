import type { CreditMessage } from "@/api/types";
import StatusBadge from "@/components/shared/StatusBadge";

const EVENTS: Record<string, string> = {
  "credit.override": "Order accepted on an override",
  "credit.extension_requested": "Higher limit asked for",
  "credit.extension_approved": "Higher limit approved",
  "credit.extension_declined": "Higher limit declined",
  "credit.extension_withdrawn": "Higher limit no longer needed",
};

const RECIPIENTS: Record<string, string> = {
  credit_system: "Credit system",
  credit_officer: "Credit officer",
};

/** Messages to credit, latest first, and whether each was delivered. */
export default function CreditMessages({ messages }: { messages: CreditMessage[] }) {
  if (messages.length === 0) {
    return <p className="text-sm text-slate-500">Nothing has been sent to credit yet.</p>;
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-slate-200 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
            <th className="px-3 py-3">Order</th>
            <th className="px-3 py-3">Message</th>
            <th className="px-3 py-3">To</th>
            <th className="px-3 py-3">Status</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {messages.toReversed().map((m) => (
            <tr key={`${m.message_id} ${m.recipient}`} className="align-top">
              <td className="px-3 py-2.5 text-xs font-mono">{m.order_id}</td>
              <td className="px-3 py-2.5">{EVENTS[m.message.event] ?? m.message.event}</td>
              <td className="px-3 py-2.5">{RECIPIENTS[m.recipient] ?? m.recipient}</td>
              <td className="px-3 py-2.5">
                <StatusBadge status={m.status} />
                {m.status === "Pending" && m.detail && (
                  <p className="mt-1 text-xs text-amber-800">
                    {m.attempts} failed: {m.detail}
                  </p>
                )}
                {m.status === "Not sent" && (
                  <p className="mt-1 text-xs text-slate-500">No address was set up.</p>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
