import type { UserEntitlements } from "@/api/types";

/**
 * Whether this user works orders for the desk, rather than only entering them or running the platform.
 * Credit is for Sales: once a trade is done it is done, so traders are not shown it.
 */
export function isTrader(entitlements: UserEntitlements | undefined): boolean {
  const may = (action: string) => entitlements?.allowed_actions.includes(action) ?? false;
  return may("execute_trade") && !may("manage_settings");
}
