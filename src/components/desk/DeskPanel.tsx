import { useCreditOptions } from "@/api/hooks";
import type { Order, OrderProposal, OrderRequest } from "@/api/types";
import { useAuth } from "@/auth/AuthContext";
import { isTrader } from "@/auth/isTrader";
import { isOnCreditHold } from "@/components/credit/creditChoices";
import CreditLeft from "@/components/credit/CreditLeft";
import CreditHold from "@/components/credit/CreditHold";
import OrderActions from "@/components/orders/OrderActions";
import { OPEN_STATUSES } from "@/components/orders/OrderFields";
import DraftSource from "@/components/proposals/DraftSource";
import ProposalActions from "@/components/proposals/ProposalActions";
import Notice from "@/components/shared/Notice";
import { formatQuantity } from "@/lib/utils";
import type { DeskRow } from "./deskRows";
import DeskStatus from "./DeskStatus";
import OrderFills from "./OrderFills";
import Side from "./Side";

function Terms({ terms, extra }: { terms: OrderRequest; extra: [string, string][] }) {
  const lines: [string, string][] = [
    [terms.order_type === "Market" ? "Order type" : "Limit", terms.price || terms.order_type],
    ["Portfolio", terms.portfolio],
    ["Book", terms.book],
    ...extra,
  ];
  return (
    <>
      <div>
        <p className="text-sm">{terms.counterparty}</p>
        <p className="text-xl font-bold">
          <Side side={terms.side} /> {formatQuantity(terms.quantity)} {terms.unit}
        </p>
        <p className="font-medium">
          {terms.instrument}, {terms.delivery_period}
        </p>
      </div>
      <dl className="space-y-1.5 border-y border-slate-200 py-3 text-sm">
        {lines.map(([name, value]) => (
          <div key={name} className="flex justify-between gap-4">
            <dt className="text-slate-500">{name}</dt>
            <dd className="text-right">{value || "—"}</dd>
          </div>
        ))}
      </dl>
    </>
  );
}

interface DeskPanelProps {
  /** Undefined once a draft has been confirmed, since its order then takes its place in the list */
  row: DeskRow | undefined;
  order: Order | undefined;
  /** The draft picked, or the one that the order came from */
  proposal: OrderProposal | undefined;
}

/** The order or draft picked in the list: its terms, and what this user can do about it. */
export default function DeskPanel({ row, order, proposal }: DeskPanelProps) {
  const { userId, entitlements } = useAuth();
  const { data: creditOptions } = useCreditOptions();
  const id = order?.order_id ?? proposal?.proposal_id;
  // A trader who entered the order is its salesperson, and has to know
  const hidesCredit = isTrader(entitlements) && !order?.entered_by.includes(userId);
  return (
    <section aria-label="Selected order" className="space-y-4 rounded-lg border border-blue-600 bg-white p-4">
      {id && (
        <div className="flex items-center justify-between gap-3">
          {row ? <DeskStatus label={row.label} tone={row.tone} /> : <span className="text-sm">{proposal?.status}</span>}
          <span className="text-xs text-slate-500">{id}</span>
        </div>
      )}
      {!id && <p className="text-sm text-slate-500">Pick an order to see it here.</p>}

      {order && (
        <>
          <Terms
            terms={order}
            extra={[
              ["Entered by", `${order.created_by}, ${new Date(order.created_at).toLocaleString()}`],
              ["Changed by", `${order.updated_by}, ${new Date(order.updated_at).toLocaleString()}`],
              ...(proposal ? [["Drafted by", proposal.proposed_by] satisfies [string, string]] : []),
              ["Done so far", Number(order.filled_quantity) ? `${formatQuantity(order.filled_quantity)} at ${order.average_price}` : "Nothing yet"],
            ]}
          />
          {order.reason && <Notice tone="error">{order.reason}</Notice>}
          {OPEN_STATUSES.has(order.status) && (
            <CreditLeft terms={order} orderId={order.order_id} hideProblem={order.status !== "Pending" || !!order.credit_hold} />
          )}
          {hidesCredit ? (
            isOnCreditHold(order, creditOptions) && (
              <p className="text-sm text-slate-600">Not ready to trade yet. Sales is sorting it out.</p>
            )
          ) : (
            <CreditHold order={order} />
          )}
          <OrderActions order={order} />
          <OrderFills orderId={order.order_id} />
          {proposal && <DraftSource proposal={proposal} />}
        </>
      )}

      {!order && proposal && (
        <>
          <Terms terms={proposal.order} extra={[["Drafted by", proposal.proposed_by]]} />
          {proposal.status === "Proposed" && <CreditLeft terms={proposal.order} />}
          <DraftSource proposal={proposal} />
          <ProposalActions proposal={proposal} />
        </>
      )}
    </section>
  );
}
