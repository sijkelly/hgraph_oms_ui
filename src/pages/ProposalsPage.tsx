import { useState } from "react";
import { useProposals } from "@/api/hooks";
import ProposalCard from "@/components/proposals/ProposalCard";
import Card from "@/components/shared/Card";
import Notice from "@/components/shared/Notice";

export default function ProposalsPage() {
  const { data: proposals = [], isLoading, error } = useProposals();
  const [showDecided, setShowDecided] = useState(false);
  // Decided while this page was open: keep them in place so the user sees the outcome
  const [seenOpen, setSeenOpen] = useState<ReadonlySet<string>>(new Set());

  const newlyOpen = proposals.filter(
    (p) => p.status === "Proposed" && !seenOpen.has(p.proposal_id),
  );
  if (newlyOpen.length > 0) {
    setSeenOpen(new Set([...seenOpen, ...newlyOpen.map((p) => p.proposal_id)]));
  }

  const shown = proposals.filter(
    (p) => showDecided || p.status === "Proposed" || seenOpen.has(p.proposal_id),
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Order Proposals</h1>
          <p className="text-sm text-slate-500 mt-1">
            Orders drafted by an AI agent. Check each one against the original message. No order is
            placed until a person confirms it.
          </p>
        </div>
        <label className="flex items-center gap-2 text-sm text-slate-600">
          <input
            type="checkbox"
            checked={showDecided}
            onChange={(e) => setShowDecided(e.target.checked)}
          />
          Show decided proposals
        </label>
      </div>

      {error && <Notice tone="error">Proposals could not be refreshed: {error.message}</Notice>}

      {shown.map((proposal) => (
        <ProposalCard key={proposal.proposal_id} proposal={proposal} />
      ))}

      {shown.length === 0 && !error && (
        <Card>
          <p className="text-sm text-slate-500">
            {isLoading ? "Loading proposals..." : "No proposals are waiting for a decision."}
          </p>
        </Card>
      )}
    </div>
  );
}
