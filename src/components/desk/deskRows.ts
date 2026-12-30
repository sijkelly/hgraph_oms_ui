import type { CreditOptions, Order, OrderProposal, OrderRequest, Trade, UserEntitlements } from "@/api/types";
import { isTrader } from "@/auth/isTrader";
import { creditChoices, isOnCreditHold } from "@/components/credit/creditChoices";

/** What a status colour tells the user: amber to act, red for a problem, green when finished, grey under way. */
export type Tone = "act" | "problem" | "done" | "underway";

/** One line of the desk's list: an order, or a proposal that has not become one. */
export interface DeskRow {
  /** The order or proposal ID */
  id: string;
  label: string;
  tone: Tone;
  terms: OrderRequest;
  /** Percentage of the quantity filled */
  done: number;
  booking: string;
  needsUser: boolean;
  isUnderway: boolean;
  isProblem: boolean;
  isFinished: boolean;
  /** Whether this user entered it, or it is a draft that anyone on the desk can take */
  isMine: boolean;
}

export interface DeskData {
  orders: Order[];
  proposals: OrderProposal[];
  trades: Trade[];
  creditOptions: CreditOptions | undefined;
  userId: string;
  entitlements: UserEntitlements | undefined;
}

export const VIEWS: { name: string; matches: (row: DeskRow) => boolean }[] = [
  { name: "All", matches: () => true },
  { name: "Needs you", matches: (r) => r.needsUser },
  { name: "Under way", matches: (r) => r.isUnderway },
  { name: "Problems", matches: (r) => r.isProblem },
  { name: "Finished", matches: (r) => r.isFinished },
];

const UNDERWAY_LABELS: Partial<Record<Order["status"], string>> = {
  Pending: "With trader",
  Working: "Working",
  "Partially Filled": "Part filled",
};

/** How an order's trades stand, worst first: the desk needs to know about the one that is stuck. */
function bookingOf(trades: Trade[]): { text: string; failed: boolean } {
  if (trades.some((t) => t.status === "Failed")) return { text: "Not booked", failed: true };
  if (trades.some((t) => t.delivery_status === "Pending")) return { text: "Waiting to send", failed: false };
  const live = trades.filter((t) => !t.cancelled);
  if (live.length === 0) return { text: "Nothing yet", failed: false };
  return { text: live.every((t) => t.delivery_status === "Sent") ? "Sent" : "Booked", failed: false };
}

function isToday(timestamp: string): boolean {
  return new Date(timestamp).toDateString() === new Date().toDateString();
}

/** Whether a draft is waiting for this user, who may enter orders and did not draft it. */
export function isToConfirm(
  proposal: OrderProposal,
  userId: string,
  entitlements: UserEntitlements | undefined,
): boolean {
  const canPlace = entitlements?.allowed_actions.includes("place_order") ?? false;
  return proposal.status === "Proposed" && canPlace && proposal.proposed_by !== userId;
}

function proposalRow(proposal: OrderProposal, data: DeskData): DeskRow {
  const isOpen = proposal.status === "Proposed";
  const needsUser = isToConfirm(proposal, data.userId, data.entitlements);
  let label = isOpen ? "Draft" : proposal.status;
  if (needsUser) label = "To confirm";
  return {
    id: proposal.proposal_id,
    label,
    tone: needsUser ? "act" : "underway",
    terms: proposal.order,
    done: 0,
    booking: "Nothing yet",
    needsUser,
    isUnderway: isOpen && !needsUser,
    isProblem: false,
    isFinished: !isOpen,
    isMine: true,
  };
}

function orderRow(order: Order, trades: Trade[], data: DeskData): DeskRow {
  const { userId, entitlements, creditOptions } = data;
  const booking = bookingOf(trades);
  const isHeld = isOnCreditHold(order, creditOptions);
  const canAccept =
    order.status === "Pending" && !isHeld && (entitlements?.allowed_actions.includes("execute_trade") ?? false);
  const needsUser = canAccept || creditChoices(order, creditOptions, userId, entitlements).isWaitingForUser;
  const underway = UNDERWAY_LABELS[order.status];

  let label = underway ?? order.status;
  if (isHeld) label = isTrader(entitlements) ? "Not ready" : "Credit hold";
  else if (canAccept) label = "To accept";

  let tone: Tone = underway ? "underway" : "done";
  if (needsUser) tone = "act";
  else if (order.status === "Rejected") tone = "problem";
  else if (order.status === "Cancelled") tone = "underway";

  return {
    id: order.order_id,
    label,
    tone,
    terms: order,
    done: Math.floor((100 * Number(order.filled_quantity || 0)) / Number(order.quantity)) || 0,
    booking: booking.text,
    needsUser,
    isUnderway: !!underway && !needsUser,
    // A refusal is news on the day; a trade that is not booked stays a problem until someone fixes it
    isProblem: booking.failed || (order.status === "Rejected" && isToday(order.updated_at)),
    isFinished: order.status === "Filled" || order.status === "Cancelled",
    isMine: order.entered_by.includes(userId),
  };
}

/**
 * Whether credit or another check refused the order as it was entered, so that no trader could ever work it.
 * A trader who rejects an order is its last user, and did not enter it.
 */
function refusedOnEntry(order: Order): boolean {
  return order.status === "Rejected" && order.entered_by.includes(order.updated_by);
}

/** Everything on the desk, what needs this user first and otherwise as the API lists it: latest first. */
export function deskRows(data: DeskData): DeskRow[] {
  const byOrder = new Map<string, Trade[]>();
  for (const trade of data.trades) {
    const found = byOrder.get(trade.order_id);
    if (found) found.push(trade);
    else byOrder.set(trade.order_id, [trade]);
  }
  const orders = isTrader(data.entitlements)
    ? data.orders.filter((o) => o.entered_by.includes(data.userId) || !refusedOnEntry(o))
    : data.orders;
  const rows = [
    ...data.proposals.filter((p) => p.status !== "Confirmed").map((p) => proposalRow(p, data)),
    ...orders.map((o) => orderRow(o, byOrder.get(o.order_id) ?? [], data)),
  ];
  return [...rows.filter((r) => r.needsUser), ...rows.filter((r) => !r.needsUser)];
}
