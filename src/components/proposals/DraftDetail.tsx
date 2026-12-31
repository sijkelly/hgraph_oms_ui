import { useState } from "react";
import { useProduct } from "@/api/hooks";
import type { OrderProposal, OrderRequest } from "@/api/types";
import CreditLeft from "@/components/credit/CreditLeft";
import Terms from "@/components/desk/Terms";
import { priceLine } from "@/components/orders/describeTerms";
import StructuredOrderForm from "@/components/orders/StructuredOrderForm";
import ChangedTerms from "./ChangedTerms";
import DraftSource from "./DraftSource";
import ProposalActions from "./ProposalActions";
import { termChanges, toForm } from "./termChanges";

/** A draft: its terms beside the message they were read from. The person confirming can change them first. */
export default function DraftDetail({ proposal }: { proposal: OrderProposal }) {
  const [edited, setEdited] = useState<OrderRequest | null>(null);
  const isOpen = proposal.status === "Proposed";
  const shown = proposal.confirmed_order ?? proposal.order;
  const product = useProduct(shown.instrument);
  const editing = isOpen ? edited : null;
  const changes = editing ? termChanges(proposal.order, editing) : [];

  return (
    <>
      {editing ? (
        <>
          <DraftSource proposal={proposal} />
          <StructuredOrderForm data={editing} onChange={setEdited} />
          {changes.length > 0 && <ChangedTerms heading="Changed from the draft" changes={changes} />}
          <CreditLeft terms={editing} />
        </>
      ) : (
        <>
          <Terms terms={shown} price={priceLine(shown, product)} extra={[["Drafted by", proposal.proposed_by]]} />
          {isOpen && <CreditLeft terms={proposal.order} />}
          <DraftSource proposal={proposal} />
        </>
      )}
      <ProposalActions
        proposal={proposal}
        changed={editing}
        onChange={() => setEdited(toForm(proposal.order))}
        onUndo={() => setEdited(null)}
      />
    </>
  );
}
