import type { CreditOptions, Order, OrderProposal, OrderRequest, PriceRequest, Trade, UserEntitlements } from "@/api/types";
import { isTrader } from "@/auth/isTrader";
import { creditChoices, isOnCreditHold } from "@/components/credit/creditChoices";

/** What a status colour tells the user: amber to act, red for a problem, green when finished, grey under way. */
export type Tone = "act" | "problem" | "done" | "underway";

/** One line of the desk's list: an order, or a proposal or price request that has not become one. */
export interface DeskRow {
  /** The order, proposal or price request ID */
  id: string;
  label: string;
  tone: Tone;
  terms: OrderRequest;
  /** Percentage of the quantity filled */
  done: number;
  booking: string;
  /** Whether a trade of it is stuck: not booked, not sent, or refused by the ETRM */
  isTradeStuck: boolean;
  needsUser: boolean;
  isUnderway: boolean;
  isProblem: boolean;
  isFinished: boolean;
  /** Whether this user entered it or asked for its price, or it is a draft that anyone on the desk can take */
  isMine: boolean;
  /** Names what this user should be alerted to, and changes when there is something new; empty if nothing */
  alertKey: string;
}

export interface DeskData {
  orders: Order[];
  proposals: OrderProposal[];
  priceRequests: PriceRequest[];
  trades: Trade[];
  /** Versions of trades that the ETRM refused or has not answered for */
  unconfirmed: Trade[];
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
function bookingOf(trades: Trade[], unconfirmed: Trade[]): { text: string; failed: boolean } {
  if (trades.some((t) => t.status === "Failed")) return { text: "Not booked", failed: true };
  if (unconfirmed.some((t) => t.reply_status === "Rejected")) return { text: "Refused", failed: true };
  if (trades.some((t) => t.delivery_status === "Pending" && t.delivery_attempts > 0)) {
    return { text: "Cannot be sent", failed: true };
  }
  if (trades.some((t) => t.delivery_status === "Pending")) return { text: "Waiting to send", failed: false };
  const live = trades.filter((t) => !t.cancelled);
  if (live.length === 0) return { text: "Nothing yet", failed: false };
  if (live.every((t) => t.reply_status === "Acknowledged")) {
    return { text: live.length === 1 ? `Deal ${live[0].deal_number}` : `${live.length} deals`, failed: false };
  }
  if (unconfirmed.length > 0) return { text: "No answer yet", failed: false };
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
    isTradeStuck: false,
    needsUser,
    isUnderway: isOpen && !needsUser,
    isProblem: false,
    isFinished: !isOpen,
    isMine: true,
    alertKey: needsUser ? proposal.proposal_id : "",
  };
}

/** Whether a price request is this user's to answer: a trader's, unless they asked it themselves. */
export function canAnswer(request: PriceRequest, userId: string, entitlements: UserEntitlements | undefined): boolean {
  return isTrader(entitlements) && request.asked_by !== userId;
}

/** Whether a price request is waiting for this user: a trader to price it, or whoever asked to take the price. */
export function isPriceWaiting(
  request: PriceRequest,
  userId: string,
  entitlements: UserEntitlements | undefined,
): boolean {
  if (request.status === "Asked") return canAnswer(request, userId, entitlements);
  return request.status === "Quoted" && request.asked_by === userId;
}

function priceRequestRow(request: PriceRequest, data: DeskData): DeskRow {
  const isMine = request.asked_by === data.userId;
  const isAsked = request.status === "Asked";
  const isQuoted = request.status === "Quoted";
  const needsUser = isPriceWaiting(request, data.userId, data.entitlements);

  let label: string = request.status;
  if (isAsked) label = needsUser ? "To price" : "Price asked";
  else if (isQuoted && request.expired) label = "Price expired";
  else if (isQuoted) label = isMine ? "Price ready" : "Priced";

  // Whoever asked has to hear that there will be no price, on the day
  const isRefusal = request.status === "Declined" && isMine && isToday(request.closed_at);
  let tone: Tone = "underway";
  if (needsUser) tone = "act";
  else if (isRefusal) tone = "problem";

  return {
    id: request.request_id,
    label,
    tone,
    terms: { ...request.terms, price: request.price, order_type: "" },
    done: 0,
    booking: "Nothing yet",
    isTradeStuck: false,
    needsUser,
    isUnderway: (isAsked || isQuoted) && !needsUser,
    isProblem: isRefusal,
    isFinished: !isAsked && !isQuoted,
    isMine,
    // Each quote is news, also at the same price; that one has expired is not
    alertKey: (needsUser && !request.expired) || isRefusal ? `${request.request_id} ${request.status} ${request.valid_until}` : "",
  };
}

function orderRow(order: Order, trades: Trade[], unconfirmed: Trade[], data: DeskData): DeskRow {
  const { userId, entitlements, creditOptions } = data;
  const booking = bookingOf(trades, unconfirmed);
  const isHeld = isOnCreditHold(order, creditOptions);
  const canAccept =
    order.status === "Pending" && !isHeld && (entitlements?.allowed_actions.includes("execute_trade") ?? false);
  const needsUser = canAccept || creditChoices(order, creditOptions, userId, entitlements).isWaitingForUser;
  const underway = UNDERWAY_LABELS[order.status];
  const isMine = order.entered_by.includes(userId);
  // Whoever entered the order knows of it, and was told if it was refused at once
  const isRefusal = order.status === "Rejected" && isMine && order.updated_by !== userId && isToday(order.updated_at);
  const isNews = (needsUser && !(canAccept && isMine)) || isRefusal;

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
    isTradeStuck: booking.failed,
    needsUser,
    isUnderway: !!underway && !needsUser,
    // A refusal is news on the day; a trade that is not booked stays a problem until someone fixes it
    isProblem: booking.failed || (order.status === "Rejected" && isToday(order.updated_at)),
    isFinished: order.status === "Filled" || order.status === "Cancelled",
    isMine,
    alertKey: isNews ? `${order.order_id} ${label}` : "",
  };
}

/**
 * Whether credit or another check refused the order as it was entered, so that no trader could ever work it.
 * A trader who rejects an order is its last user, and did not enter it.
 */
function refusedOnEntry(order: Order): boolean {
  return order.status === "Rejected" && order.entered_by.includes(order.updated_by);
}

function byOrder(trades: Trade[]): Map<string, Trade[]> {
  const found = new Map<string, Trade[]>();
  for (const trade of trades) {
    const sameOrder = found.get(trade.order_id);
    if (sameOrder) sameOrder.push(trade);
    else found.set(trade.order_id, [trade]);
  }
  return found;
}

/** Everything on the desk, what needs this user first and otherwise as the API lists it: latest first. */
export function deskRows(data: DeskData): DeskRow[] {
  const trades = byOrder(data.trades);
  const unconfirmed = byOrder(data.unconfirmed);
  const orders = isTrader(data.entitlements)
    ? data.orders.filter((o) => o.entered_by.includes(data.userId) || !refusedOnEntry(o))
    : data.orders;
  const rows = [
    ...data.proposals.filter((p) => p.status !== "Confirmed").map((p) => proposalRow(p, data)),
    ...data.priceRequests.filter((r) => r.status !== "Ordered").map((r) => priceRequestRow(r, data)),
    ...orders.map((o) => orderRow(o, trades.get(o.order_id) ?? [], unconfirmed.get(o.order_id) ?? [], data)),
  ];
  return [...rows.filter((r) => r.needsUser), ...rows.filter((r) => !r.needsUser)];
}
