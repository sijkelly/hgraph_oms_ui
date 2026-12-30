import { useState } from "react";
import { describeError } from "@/api/client";
import { useConfirmProposal, useDismissProposal } from "@/api/hooks";
import type { OrderProposal } from "@/api/types";
import { useAuth } from "@/auth/AuthContext";
import SubmittedNotice from "@/components/orders/SubmittedNotice";
import Notice from "@/components/shared/Notice";
import { dangerButton, inputClass, primaryButton } from "@/components/shared/styles";
import { cn } from "@/lib/utils";

/** Why this user may not decide the proposal, or "" if they may. The API makes the same checks. */
function useCannotDecide(proposal: OrderProposal): { confirm: string; dismiss: string } {
  const { userId, entitlements } = useAuth();
  if (!entitlements?.allowed_actions.includes("place_order")) {
    const reason = "Your role does not allow you to confirm or dismiss proposals.";
    return { confirm: reason, dismiss: reason };
  }
  if (userId === proposal.proposed_by) {
    return { confirm: "You drafted this proposal, so someone else must confirm it.", dismiss: "" };
  }
  return { confirm: "", dismiss: "" };
}

interface ProposalActionsProps {
  proposal: OrderProposal;
  className?: string;
}

/** Confirm or dismiss a proposal, or see what was decided. Only a person's click places the order. */
export default function ProposalActions({ proposal, className }: ProposalActionsProps) {
  const confirmProposal = useConfirmProposal();
  const dismissProposal = useDismissProposal();
  const [reason, setReason] = useState("");
  const cannot = useCannotDecide(proposal);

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
    <div className={cn("space-y-3 text-sm", className)}>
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
        <SubmittedNotice order={confirmProposal.data} />
      )}
      {failure && (
        <Notice tone="error">
          {confirmProposal.isError ? "Order not submitted" : "Proposal not dismissed"}:{" "}
          {describeError(failure)}
        </Notice>
      )}
    </div>
  );
}
