import { useCreditOptions, useProduct } from "@/api/hooks";
import type { Order, OrderProposal, OrderRequest, PricedTerms, PriceRequest, Product } from "@/api/types";
import { useAuth } from "@/auth/AuthContext";
import { isTrader } from "@/auth/isTrader";
import { isOnCreditHold } from "@/components/credit/creditChoices";
import CreditLeft from "@/components/credit/CreditLeft";
import CreditHold from "@/components/credit/CreditHold";
import OrderActions from "@/components/orders/OrderActions";
import { deliveryText, hasMonthPrices, optionText, orderPrice, orderQuantity, priceName, quantityText } from "@/components/orders/describeTerms";
import MonthTable from "@/components/orders/MonthTable";
import { OPEN_STATUSES } from "@/components/orders/OrderFields";
import PriceRequestDetail from "@/components/prices/PriceRequestDetail";
import DraftSource from "@/components/proposals/DraftSource";
import ProposalActions from "@/components/proposals/ProposalActions";
import Notice from "@/components/shared/Notice";
import type { DeskRow } from "./deskRows";
import DeskStatus from "./DeskStatus";
import OrderFills from "./OrderFills";
import Side from "./Side";

function priceLine(terms: OrderRequest, product: Product | undefined): [string, string] {
  if (terms.order_type === "Market") return ["Order type", terms.order_type];
  if (hasMonthPrices(terms)) return ["Average limit", orderPrice(terms, terms.price, product)];
  return [terms.option_type ? "Premium limit" : "Limit", orderPrice(terms, terms.price, product)];
}

function Terms({ terms, price, extra }: { terms: PricedTerms; price: [string, string]; extra: [string, string][] }) {
  const product = useProduct(terms.instrument);
  const lines: [string, string][] = [
    price,
    ["Portfolio", terms.portfolio],
    ["Book", terms.book],
    ...extra,
  ];
  return (
    <>
      <div>
        <p className="text-sm">{terms.counterparty}</p>
        <p className="text-xl font-bold">
          <Side side={terms.side} /> {quantityText(terms)}
        </p>
        <p className="font-medium">
          {terms.instrument}, {terms.delivery_period}
        </p>
        {product?.delivery_point && <p className="text-sm">{deliveryText(product)}</p>}
        {terms.option_type && <p className="text-lg font-bold">{optionText(terms)}</p>}
      </div>
      <dl className="space-y-1.5 border-y border-slate-200 py-3 text-sm">
        {lines.map(([name, value]) => (
          <div key={name} className="flex justify-between gap-4">
            <dt className="text-slate-500">{name}</dt>
            <dd className="text-right">{value || "—"}</dd>
          </div>
        ))}
      </dl>
      {terms.months.length > 0 && <MonthTable months={terms.months} unit={terms.unit} priceHeading={priceName(terms, product)} />}
    </>
  );
}

interface DeskPanelProps {
  /** Undefined once a draft or quote has become an order, which then takes its place in the list */
  row: DeskRow | undefined;
  order: Order | undefined;
  /** The draft picked, or the one that the order came from */
  proposal: OrderProposal | undefined;
  /** The price request picked, or the one that the order came from */
  priceRequest: PriceRequest | undefined;
}

/** The order, draft or price request picked in the list: its terms, and what this user can do about it. */
export default function DeskPanel({ row, order, proposal, priceRequest }: DeskPanelProps) {
  const { userId, entitlements } = useAuth();
  const { data: creditOptions } = useCreditOptions();
  const product = useProduct((order ?? proposal?.order ?? priceRequest?.terms)?.instrument);
  const id = order?.order_id ?? proposal?.proposal_id ?? priceRequest?.request_id;
  // A trader who entered the order is its salesperson, and has to know
  const hidesCredit = isTrader(entitlements) && !order?.entered_by.includes(userId);
  return (
    <section aria-label="Selected order" className="space-y-4 rounded-lg border border-blue-600 bg-white p-4">
      {id && (
        <div className="flex items-center justify-between gap-3">
          {row ? <DeskStatus label={row.label} tone={row.tone} /> : <span className="text-sm">{proposal?.status ?? priceRequest?.status}</span>}
          <span className="text-xs text-slate-500">{id}</span>
        </div>
      )}
      {!id && <p className="text-sm text-slate-500">Pick an order to see it here.</p>}

      {order && (
        <>
          <Terms
            terms={order}
            price={priceLine(order, product)}
            extra={[
              ["Entered by", `${order.created_by}, ${new Date(order.created_at).toLocaleString()}`],
              ["Changed by", `${order.updated_by}, ${new Date(order.updated_at).toLocaleString()}`],
              ...(proposal ? [["Drafted by", proposal.proposed_by] satisfies [string, string]] : []),
              ...(priceRequest ? [["Price quoted by", priceRequest.quoted_by] satisfies [string, string]] : []),
              ["Done so far", Number(order.filled_quantity) ? `${orderQuantity(order, order.filled_quantity)} at ${orderPrice(order, order.average_price, product)}` : "Nothing yet"],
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
          <OrderFills order={order} />
          {proposal && <DraftSource proposal={proposal} />}
        </>
      )}

      {!order && proposal && (
        <>
          <Terms terms={proposal.order} price={priceLine(proposal.order, product)} extra={[["Drafted by", proposal.proposed_by]]} />
          {proposal.status === "Proposed" && <CreditLeft terms={proposal.order} />}
          <DraftSource proposal={proposal} />
          <ProposalActions proposal={proposal} />
        </>
      )}

      {!order && priceRequest && (
        <>
          <Terms
            terms={priceRequest.terms}
            price={[priceRequest.terms.option_type ? "Premium" : "Price", orderPrice(priceRequest.terms, priceRequest.price, product) || "Not priced yet"]}
            extra={[["Asked by", `${priceRequest.asked_by}, ${new Date(priceRequest.asked_at).toLocaleString()}`]]}
          />
          <PriceRequestDetail request={priceRequest} />
        </>
      )}
    </section>
  );
}
