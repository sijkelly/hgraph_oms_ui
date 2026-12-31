import type { OrderProposal } from "@/api/types";
import ChangedTerms from "./ChangedTerms";
import { termChanges } from "./termChanges";

/** What a draft was read from: the original message, how its drafter understood it, and what a person then changed. */
export default function DraftSource({ proposal }: { proposal: OrderProposal }) {
  return (
    <div className="space-y-2 text-sm">
      <h3 className="text-xs text-slate-500">Original message</h3>
      {proposal.source_text ? (
        <blockquote className="rounded-md bg-slate-50 p-3 whitespace-pre-wrap">{proposal.source_text}</blockquote>
      ) : (
        <p className="text-amber-800">None was supplied, so there is nothing to check these terms against.</p>
      )}
      {proposal.rationale && <p className="whitespace-pre-wrap text-slate-600">{proposal.rationale}</p>}
      {proposal.confirmed_order && (
        <ChangedTerms
          heading={`Changed by ${proposal.decided_by} when confirming`}
          changes={termChanges(proposal.order, proposal.confirmed_order)}
        />
      )}
    </div>
  );
}
