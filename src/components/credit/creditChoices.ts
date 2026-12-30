import type { CreditOptions, Order, UserEntitlements } from "@/api/types";

/** What a user can do about an order on credit hold. The API makes the same checks. */
export interface CreditChoices {
  /** Whether the order can go ahead on approvals: only when its counterparty has no limit at all */
  canOverride: boolean;
  /** Override approvals this user can give now */
  approvals: string[];
  canDeclineOverride: boolean;
  canRequestExtension: boolean;
  canDecideExtension: boolean;
  isWaitingForUser: boolean;
}

export function hasCreditOptions(options: CreditOptions | undefined): options is CreditOptions {
  return !!options && (options.required_approvals.length > 0 || options.limit_extensions);
}

/** "senior_management" -> "senior management" */
export function approvalName(approval: string): string {
  return approval.replaceAll("_", " ");
}

/**
 * Whether credit still has something to decide about the order. Its hold itself is only taken off when a trader
 * accepts it, so once credit has agreed, the order is the trader's to accept.
 */
export function isOnCreditHold(order: Order, options: CreditOptions | undefined): boolean {
  if (order.status !== "Pending" || !order.credit_hold) return false;
  if (order.credit_extension?.status === "Approved") return false;
  const required = options?.required_approvals ?? [];
  const given = order.credit_approvals.map((a) => a.approval);
  return required.length === 0 || !required.every((approval) => given.includes(approval));
}

export function creditChoices(
  order: Order,
  options: CreditOptions | undefined,
  userId: string,
  entitlements: UserEntitlements | undefined,
): CreditChoices {
  const may = (action: string) => entitlements?.allowed_actions.includes(action) ?? false;
  const isHeld = order.status === "Pending" && !!order.credit_hold;
  const isOwn = order.entered_by.includes(userId);
  const required = options?.required_approvals ?? [];
  const held = required.filter((approval) => may(`approve_override_${approval}`));
  const extension = order.credit_extension;

  // The API does not say which kind of hold this is other than in its reason
  const canOverride =
    isHeld && required.length > 0 && order.credit_hold.startsWith("No credit limit is set");
  const hasApproved = order.credit_approvals.some((a) => a.user_id === userId);
  const approvals =
    canOverride && !isOwn && !hasApproved
      ? held.filter((approval) => !order.credit_approvals.some((a) => a.approval === approval))
      : [];

  const extensionsOn = isHeld && !!options?.limit_extensions;
  const canDecideExtension =
    extensionsOn &&
    extension?.status === "Requested" &&
    may("approve_override_credit") &&
    !isOwn &&
    extension.requested_by !== userId;

  return {
    canOverride,
    approvals,
    canDeclineOverride: canOverride && held.length > 0,
    canRequestExtension:
      extensionsOn &&
      extension?.status !== "Requested" &&
      may("place_order") &&
      (may("execute_trade") || isOwn),
    canDecideExtension,
    isWaitingForUser: approvals.length > 0 || canDecideExtension,
  };
}
