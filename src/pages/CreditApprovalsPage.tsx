import { useCreditOptions, useOrders } from "@/api/hooks";
import { useAuth } from "@/auth/AuthContext";
import CreditHold from "@/components/credit/CreditHold";
import CreditMessages from "@/components/credit/CreditMessages";
import { creditChoices, hasCreditOptions } from "@/components/credit/creditChoices";
import Card from "@/components/shared/Card";
import Field from "@/components/shared/Field";
import Notice from "@/components/shared/Notice";

export default function CreditApprovalsPage() {
  const { userId, entitlements } = useAuth();
  const { data: options, isLoading: optionsLoading, error: optionsError } = useCreditOptions();
  const { data: orders = [], isLoading: ordersLoading, error: ordersError } = useOrders();
  const error = optionsError ?? ordersError;

  // Orders waiting for this user come first
  const isWaiting = (o: (typeof orders)[number]) =>
    creditChoices(o, options, userId, entitlements).isWaitingForUser;
  const held = orders
    .filter((o) => o.status === "Pending" && o.credit_hold)
    .sort((a, b) => Number(isWaiting(b)) - Number(isWaiting(a)));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Credit Approvals</h1>
        <p className="text-sm text-slate-500 mt-1">
          Orders the credit limit does not cover. None can be accepted until it is approved or the
          limit is raised.
        </p>
      </div>

      {error && <Notice tone="error">This page could not be refreshed: {error.message}</Notice>}

      {optionsLoading || ordersLoading ? (
        <p className="text-sm text-slate-500">Loading...</p>
      ) : options && !hasCreditOptions(options) ? (
        <Card>
          <p className="text-sm text-slate-500">
            Credit overrides and limit extensions are switched off here, so an order that fails the
            credit check is refused.
          </p>
        </Card>
      ) : (
        <>
          {held.map((order) => (
            <article key={order.order_id} aria-label={`Order ${order.order_id}`}>
              <Card title={`${order.order_id}: ${order.side} ${order.quantity} ${order.unit} ${order.instrument}`}>
                <dl className="mb-4 grid grid-cols-2 md:grid-cols-5 gap-4 text-sm">
                  <Field label="Counterparty" value={order.counterparty} />
                  <Field label="Price" value={order.price || order.order_type} />
                  <Field label="Delivery Period" value={order.delivery_period} />
                  <Field label="Entered By" value={order.created_by} />
                  <Field label="Entered" value={new Date(order.created_at).toLocaleString()} />
                </dl>
                <CreditHold order={order} />
              </Card>
            </article>
          ))}
          {held.length === 0 && !error && (
            <Card>
              <p className="text-sm text-slate-500">No orders are on credit hold.</p>
            </Card>
          )}
          {options && (
            <Card title="Messages to Credit">
              <CreditMessages messages={options.messages} />
            </Card>
          )}
        </>
      )}
    </div>
  );
}
