import { useCreditOptions, useOrderTrades } from "@/api/hooks";
import type { Order, OrderProposal, OrderRequest } from "@/api/types";
import { useAuth } from "@/auth/AuthContext";
import { isTrader } from "@/auth/isTrader";
import { isOnCreditHold } from "@/components/credit/creditChoices";
import CreditLeft from "@/components/credit/CreditLeft";
import CreditHold from "@/components/credit/CreditHold";
import OrderActions from "@/components/orders/OrderActions";
import { OPEN_STATUSES } from "@/components/orders/OrderFields";
import ProposalActions from "@/components/proposals/ProposalActions";
import Notice from "@/components/shared/Notice";
import BookingStatus from "@/components/trades/BookingStatus";
import { formatQuantity } from "@/lib/utils";
import type { DeskRow } from "./deskRows";
import DeskStatus from "./DeskStatus";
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

function OrderFills({ orderId }: { orderId: string }) {
  const { data: trades = [] } = useOrderTrades(orderId);
  if (trades.length === 0) return null;
  return (
    <ul aria-label="Fills" className="space-y-2 border-t border-slate-200 pt-3 text-sm">
      {trades.map((trade) => (
        <li key={trade.trade_id} className="flex flex-wrap items-start justify-between gap-x-4">
          <span>
            {formatQuantity(trade.quantity)} at {trade.price}
          </span>
          <span>
            <BookingStatus trade={trade} />
          </span>
        </li>
      ))}
    </ul>
  );
}

interface DeskPanelProps {
  /** Undefined once a draft has been decided, since it then leaves the list */
  row: DeskRow | undefined;
  order: Order | undefined;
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
        </>
      )}

      {proposal && (
        <>
          <Terms terms={proposal.order} extra={[["Drafted by", proposal.proposed_by]]} />
          {proposal.status === "Proposed" && <CreditLeft terms={proposal.order} />}
          <div className="space-y-2 text-sm">
            <h3 className="text-xs text-slate-500">Original message</h3>
            {proposal.source_text ? (
              <blockquote className="rounded-md bg-slate-50 p-3 whitespace-pre-wrap">{proposal.source_text}</blockquote>
            ) : (
              <p className="text-amber-800">None was supplied, so there is nothing to check these terms against.</p>
            )}
            {proposal.rationale && <p className="whitespace-pre-wrap text-slate-600">{proposal.rationale}</p>}
          </div>
          <ProposalActions proposal={proposal} />
        </>
      )}
    </section>
  );
}
