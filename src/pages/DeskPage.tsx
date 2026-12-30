import { useState } from "react";
import { useLocation, useSearchParams } from "react-router-dom";
import {
  useCreditOptions,
  useCreditUtilizations,
  useOrders,
  usePriceRequests,
  useProposals,
  useTrades,
  useUnconfirmedTrades,
} from "@/api/hooks";
import { useAuth } from "@/auth/AuthContext";
import { isTrader } from "@/auth/isTrader";
import CreditSummary from "@/components/credit/CreditSummary";
import DeskLimits from "@/components/desk/DeskLimits";
import DeskList from "@/components/desk/DeskList";
import DeskPanel from "@/components/desk/DeskPanel";
import DeskPosition from "@/components/desk/DeskPosition";
import DeskProfit from "@/components/desk/DeskProfit";
import { deskRows } from "@/components/desk/deskRows";
import OrderTicket from "@/components/orders/OrderTicket";
import Notice from "@/components/shared/Notice";
import { primaryButton, secondaryButton } from "@/components/shared/styles";

/** The first screen for sales and trading: one list of orders, drafts and price requests, and the one picked beside it. */
export default function DeskPage() {
  const { userId, entitlements } = useAuth();
  const orders = useOrders();
  const proposals = useProposals();
  const priceRequests = usePriceRequests();
  const trades = useTrades();
  const unconfirmed = useUnconfirmedTrades();
  const { data: creditOptions } = useCreditOptions();
  const { data: utilizations = [] } = useCreditUtilizations();

  const may = (action: string) => entitlements?.allowed_actions.includes(action) ?? false;
  // Traders work every order; whoever only enters them starts with their own
  const entersOnly = may("place_order") && !may("execute_trade");
  const [mineOnly, setMineOnly] = useState(entersOnly);
  // In the address, so that the F2 key opens the form from any page
  const [params, setParams] = useSearchParams();
  const entering = may("place_order") && params.has("new");
  // Only a click changes this. The list is refreshed all the time, and the order under someone's
  // Accept button must never be swapped for another.
  const [selectedId, setSelectedId] = useState("");
  // A click on an alert is one
  const { state, key } = useLocation();
  const [followed, setFollowed] = useState("");
  const alerted = (state as { open?: string } | null)?.open;
  if (alerted && followed !== key) {
    setFollowed(key);
    setSelectedId(alerted);
  }

  const rows = deskRows({
    orders: orders.data ?? [],
    proposals: proposals.data ?? [],
    priceRequests: priceRequests.data ?? [],
    trades: trades.data ?? [],
    unconfirmed: unconfirmed.data ?? [],
    creditOptions,
    userId,
    entitlements,
  }).filter((row) => !mineOnly || row.isMine);
  const error = orders.error ?? proposals.error ?? priceRequests.error ?? trades.error ?? unconfirmed.error;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-slate-900">{entersOnly ? "Sales desk" : "Trading desk"}</h1>
        <div className="flex flex-wrap items-center gap-4">
          <label className="flex items-center gap-2 text-sm text-slate-600">
            <input type="checkbox" checked={mineOnly} onChange={(e) => setMineOnly(e.target.checked)} />
            Only drafts and what I entered
          </label>
          {may("place_order") && (
            <button
              onClick={() => setParams(entering ? {} : { new: "" }, { replace: true })}
              aria-expanded={entering}
              className={entering ? secondaryButton : primaryButton}
            >
              {entering ? "Close order form" : "New order"}
            </button>
          )}
        </div>
      </div>

      {error && <Notice tone="error">The desk could not be refreshed: {error.message}</Notice>}
      {entering && <OrderTicket />}

      <div className="flex flex-wrap items-start gap-4">
        <div className="min-w-0 flex-[999_1_640px] space-y-4">
          <DeskList rows={rows} selectedId={selectedId} onSelect={setSelectedId} />
        </div>
        <div className="min-w-0 flex-[1_1_340px]">
          <DeskPanel
            key={selectedId}
            row={rows.find((r) => r.id === selectedId)}
            order={orders.data?.find((o) => o.order_id === selectedId)}
            proposal={proposals.data?.find((p) => selectedId && [p.proposal_id, p.order_id].includes(selectedId))}
            priceRequest={priceRequests.data?.find((r) => selectedId && [r.request_id, r.order_id].includes(selectedId))}
          />
        </div>
      </div>

      {!entersOnly && <DeskPosition />}
      {(may("execute_trade") || may("view_financials")) && <DeskProfit />}
      {!entersOnly && <DeskLimits />}

      {!isTrader(entitlements) && (
        <section>
          <h2 className="text-lg font-semibold text-slate-800">Credit room</h2>
          <p className="mb-3 text-sm text-slate-500">As the credit system last reported it, without open orders.</p>
          <CreditSummary
            utilizations={[...utilizations].sort((a, b) => b.utilization_percentage - a.utilization_percentage)}
          />
        </section>
      )}
    </div>
  );
}
