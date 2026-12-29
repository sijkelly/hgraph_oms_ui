import { useCreditOptions } from "@/api/hooks";
import type { CreditExtension, Order } from "@/api/types";
import { useAuth } from "@/auth/AuthContext";
import Notice from "@/components/shared/Notice";
import StatusBadge from "@/components/shared/StatusBadge";
import { formatCurrency } from "@/lib/utils";
import CreditDecisionForm from "./CreditDecisionForm";
import { approvalName, creditChoices } from "./creditChoices";

interface CreditHoldProps {
  order: Order;
  className?: string;
}

function ExtensionRequest({ extension }: { extension: CreditExtension }) {
  const { currency, current_limit, requested_limit, order_value } = extension;
  return (
    <div className="space-y-1">
      <p className="flex items-center gap-2">
        <span>
          Raise the limit from{" "}
          {current_limit === null ? "none" : formatCurrency(current_limit, currency)} to{" "}
          <strong>{formatCurrency(requested_limit, currency)}</strong>, for an order worth{" "}
          {formatCurrency(order_value, currency)}
        </span>
        <StatusBadge status={extension.status} />
      </p>
      <p className="text-slate-600">
        Asked for by {extension.requested_by} at{" "}
        {new Date(extension.requested_at).toLocaleString()}: {extension.reason}
      </p>
      {extension.decided_by && (
        <p className="text-slate-600">
          {extension.status} by {extension.decided_by} at{" "}
          {new Date(extension.decided_at).toLocaleString()}: {extension.decision_reason}
        </p>
      )}
    </div>
  );
}

/** Why an order is on credit hold, what has been decided about it, and what this user can decide. */
export default function CreditHold({ order, className }: CreditHoldProps) {
  const { userId, entitlements } = useAuth();
  const { data: options } = useCreditOptions();
  const choices = creditChoices(order, options, userId, entitlements);
  const extension = order.credit_extension;

  if (!order.credit_hold && !order.credit_approvals.length && !extension) return null;

  // While overrides can apply, list every approval needed; afterwards, only what was given
  const approvals = choices.canOverride
    ? (options?.required_approvals ?? [])
    : order.credit_approvals.map((a) => a.approval);
  const isComplete =
    choices.canOverride &&
    approvals.every((name) => order.credit_approvals.some((a) => a.approval === name));

  return (
    <div className={className}>
      <div className="space-y-4 text-sm">
        {order.credit_hold && <Notice tone="warning">On credit hold: {order.credit_hold}</Notice>}
        {order.credit_override && <p>Accepted with no credit limit, on these approvals.</p>}

        {approvals.length > 0 && (
          <section aria-label="Override approvals" className="space-y-3">
            <h4 className="font-semibold text-slate-900">Override approvals</h4>
            <ul className="space-y-1">
              {approvals.map((name) => {
                const given = order.credit_approvals.find((a) => a.approval === name);
                return (
                  <li key={name}>
                    <span className="font-medium capitalize">{approvalName(name)}:</span>{" "}
                    {given ? (
                      <span>
                        approved by {given.user_id} at{" "}
                        {new Date(given.approved_at).toLocaleString()}: {given.reason}
                      </span>
                    ) : (
                      <span className="text-slate-500">waiting</span>
                    )}
                  </li>
                );
              })}
            </ul>
            {isComplete && <p>Every approval is given, so a trader can now accept the order.</p>}
            {(choices.approvals.length > 0 || choices.canDeclineOverride) && (
              <CreditDecisionForm
                orderId={order.order_id}
                label="Reason for your override decision"
                choices={[
                  ...choices.approvals.map((approval) => ({
                    text: `Approve for ${approvalName(approval)}`,
                    decision: { action: "approve" as const, approval },
                  })),
                  ...(choices.canDeclineOverride
                    ? [
                        {
                          text: "Decline and Reject Order",
                          decision: { action: "decline" as const },
                          isRefusal: true,
                        },
                      ]
                    : []),
                ]}
              />
            )}
          </section>
        )}

        {(extension || choices.canRequestExtension) && (
          <section aria-label="Limit extension" className="space-y-3">
            <h4 className="font-semibold text-slate-900">Limit extension</h4>
            {extension && <ExtensionRequest extension={extension} />}
            {extension?.status === "Approved" && order.credit_hold && (
              <p>The order can be accepted once the credit system has raised the limit.</p>
            )}
            {choices.canDecideExtension && (
              <CreditDecisionForm
                orderId={order.order_id}
                label="Reason for your limit decision"
                choices={[
                  { text: "Approve Higher Limit", decision: { action: "approve-extension" } },
                  {
                    text: "Decline and Reject Order",
                    decision: { action: "decline-extension" },
                    isRefusal: true,
                  },
                ]}
              />
            )}
            {choices.canRequestExtension && (
              <CreditDecisionForm
                orderId={order.order_id}
                label={extension ? "Reason for asking again" : "Reason for asking"}
                choices={[
                  {
                    text: "Ask Credit to Raise the Limit",
                    decision: { action: "request-extension" },
                  },
                ]}
              />
            )}
          </section>
        )}
      </div>
    </div>
  );
}
