import type { OrderProposal } from "@/api/types";
import Field from "@/components/shared/Field";
import StatusBadge from "@/components/shared/StatusBadge";
import ProposalActions from "./ProposalActions";

export default function ProposalCard({ proposal }: { proposal: OrderProposal }) {
  const { order } = proposal;

  return (
    <article
      aria-label={`Proposal ${proposal.proposal_id}`}
      className="rounded-lg border border-slate-200 bg-white shadow-sm"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-3">
        <h3 className="text-sm font-semibold text-slate-900">
          {order.side} {order.quantity} {order.unit} {order.instrument}
        </h3>
        <div className="flex items-center gap-3 text-xs text-slate-500">
          <span>
            {proposal.proposal_id}, drafted by {proposal.proposed_by} at{" "}
            {new Date(proposal.created_at).toLocaleString()}
          </span>
          <StatusBadge status={proposal.status} />
        </div>
      </div>

      <div className="p-4 grid gap-6 lg:grid-cols-2">
        <dl className="grid grid-cols-2 gap-4 text-sm content-start">
          <Field label="Side" value={order.side} />
          <Field label="Instrument" value={order.instrument} />
          <Field label="Quantity" value={`${order.quantity} ${order.unit}`} />
          <Field
            label="Price"
            value={order.order_type === "Market" ? "Market" : `${order.price} (${order.order_type})`}
          />
          <Field label="Counterparty" value={order.counterparty} />
          <Field label="Delivery Period" value={order.delivery_period} />
          <Field label="Portfolio" value={order.portfolio} />
          <Field label="Book" value={order.book} />
        </dl>

        <div className="space-y-4 text-sm">
          <div>
            <h4 className="text-xs font-medium text-slate-500">Original message</h4>
            {proposal.source_text ? (
              <blockquote className="mt-1 whitespace-pre-wrap rounded-md bg-slate-50 border border-slate-200 p-3 text-slate-900">
                {proposal.source_text}
              </blockquote>
            ) : (
              <p className="mt-1 text-amber-800">
                None was supplied, so there is nothing to check these terms against.
              </p>
            )}
          </div>
          {proposal.rationale && (
            <div>
              <h4 className="text-xs font-medium text-slate-500">Drafter&rsquo;s explanation</h4>
              <p className="mt-1 whitespace-pre-wrap text-slate-700">{proposal.rationale}</p>
            </div>
          )}
        </div>
      </div>

      <ProposalActions proposal={proposal} className="border-t border-slate-200 p-4" />
    </article>
  );
}
