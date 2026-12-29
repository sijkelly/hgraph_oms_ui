import { useState } from "react";
import { describeError } from "@/api/client";
import { useConfirmProposal, useDismissProposal } from "@/api/hooks";
import type { OrderProposal } from "@/api/types";
import { useAuth } from "@/auth/AuthContext";
import Field from "@/components/shared/Field";
import Notice from "@/components/shared/Notice";
import StatusBadge from "@/components/shared/StatusBadge";
import { dangerButton, inputClass, primaryButton } from "@/components/shared/styles";

/** Why this user may not decide the proposal, or "" if they may. The API makes the same checks. */
function useCannotDecide(proposal: OrderProposal): { confirm: string; dismiss: string } {
  const { userId, entitlements } = useAuth();
  if (!entitlements?.allowed_actions.includes("execute_trade")) {
    const reason = "Your role does not allow you to confirm or dismiss proposals.";
    return { confirm: reason, dismiss: reason };
  }
  if (userId === proposal.proposed_by) {
    return { confirm: "You drafted this proposal, so someone else must confirm it.", dismiss: "" };
  }
  return { confirm: "", dismiss: "" };
}

export default function ProposalCard({ proposal }: { proposal: OrderProposal }) {
  const confirmProposal = useConfirmProposal();
  const dismissProposal = useDismissProposal();
  const [reason, setReason] = useState("");
  const cannot = useCannotDecide(proposal);

  const { order } = proposal;
  const isOpen = proposal.status === "Proposed";
  const busy = confirmProposal.isPending || dismissProposal.isPending;
  const failure = confirmProposal.error ?? dismissProposal.error;

  function confirm() {
    dismissProposal.reset();
    confirmProposal.mutate(proposal.proposal_id);
  }

  function dismiss() {
    confirmProposal.reset();
    dismissProposal.mutate({ proposalId: proposal.proposal_id, reason: reason.trim() });
  }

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

      <div className="border-t border-slate-200 p-4 space-y-3 text-sm">
        {isOpen ? (
          <>
            {cannot.confirm && <p className="text-slate-600">{cannot.confirm}</p>}
            <div className="flex flex-wrap items-end gap-3">
              {!cannot.confirm && (
                <button onClick={confirm} disabled={busy} className={primaryButton}>
                  {confirmProposal.isPending ? "Submitting..." : "Confirm and Submit Order"}
                </button>
              )}
              {!cannot.dismiss && (
                <>
                  <label className="text-xs font-medium text-slate-600">
                    Reason for dismissing (optional)
                    <input
                      type="text"
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                      className={`${inputClass} w-64`}
                    />
                  </label>
                  <button onClick={dismiss} disabled={busy} className={dangerButton}>
                    Dismiss
                  </button>
                </>
              )}
            </div>
          </>
        ) : (
          <p className="text-slate-600">
            {proposal.status} by {proposal.decided_by} at{" "}
            {new Date(proposal.decided_at).toLocaleString()}
            {proposal.order_id && `, as order ${proposal.order_id}`}
            {proposal.reason && `: ${proposal.reason}`}
          </p>
        )}

        {confirmProposal.isSuccess && (
          <Notice tone="success">
            Order {confirmProposal.data.order_id} submitted for a trader to accept.
          </Notice>
        )}
        {failure && (
          <Notice tone="error">
            {confirmProposal.isError ? "Order not submitted" : "Proposal not dismissed"}:{" "}
            {describeError(failure)}
          </Notice>
        )}
      </div>
    </article>
  );
}
