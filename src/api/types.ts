/** API response types matching the FastAPI Pydantic schemas. */

export interface CreditLimit {
  counterparty_symbol: string;
  limit_type: string;
  limit_amount: number;
  limit_currency: string;
  effective_date: string | null;
  expiry_date: string | null;
  status: string;
  approved_by: string | null;
  last_review_date: string | null;
}

export interface CreditUtilization {
  counterparty_symbol: string;
  utilized_amount: number;
  utilization_currency: string;
  limit_amount: number;
  available_amount: number;
  utilization_percentage: number;
  as_of_timestamp: string;
}

export interface LegalEntity {
  symbol: string;
  name: string;
  classification: string;
  lei: string | null;
  jurisdiction: string | null;
}

export interface MasterAgreement {
  agreement_type: string;
  version: string | null;
  credit_support_annex: boolean;
  governing_law: string | null;
  threshold_amount: number | null;
  minimum_transfer_amount: number | null;
}

export interface TradingRelationship {
  internal_party_symbol: string;
  external_party_symbol: string;
  clearing_status: string;
  isda: MasterAgreement | null;
  dropcopy_enabled: boolean;
  internal_portfolio: string | null;
}

export interface Portfolio {
  symbol: string;
  name: string;
  portfolio_type: string;
  owner: string;
  base_currency: string;
  legal_entity_symbol: string | null;
  status: string;
}

export interface Book {
  symbol: string;
  name: string;
  book_type: string;
  owner: string;
  base_currency: string;
  portfolio_symbol: string;
  status: string;
}

export type OrderStatus =
  | "Pending"
  | "Working"
  | "Filled"
  | "Partially Filled"
  | "Rejected"
  | "Cancelled";

export interface Order extends OrderRequest {
  order_id: string;
  status: OrderStatus;
  filled_quantity: string;
  average_price: string;
  /** Why the order was rejected or cancelled, if a reason was given */
  reason: string;
  /** Why a Pending order cannot be accepted yet; empty if it can */
  credit_hold: string;
  /** Override approvals given so far */
  credit_approvals: CreditApproval[];
  /** Accepted on those approvals, with no credit limit behind it */
  credit_override: boolean;
  credit_extension: CreditExtension | null;
  version: number;
  created_by: string;
  /** Who entered the order, then anyone who amended it: by default they cannot fill it */
  entered_by: string[];
  updated_by: string;
  created_at: string;
  updated_at: string;
}

/** One approval towards letting an order go ahead with no credit limit. */
export interface CreditApproval {
  approval: string;
  user_id: string;
  reason: string;
  approved_at: string;
}

/** A request to raise the counterparty's limit so that an order fits, and what credit decided. */
export interface CreditExtension {
  requested_limit: number;
  current_limit: number | null;
  currency: string;
  order_value: number;
  status: "Requested" | "Approved" | "Declined";
  requested_by: string;
  reason: string;
  requested_at: string;
  decided_by: string;
  decision_reason: string;
  decided_at: string;
}

/** A message to the credit system or the credit officer, and whether it was delivered. */
export interface CreditMessage {
  message_id: string;
  recipient: string;
  order_id: string;
  message: { event: string };
  status: "Pending" | "Sent" | "Not sent";
  attempts: number;
  detail: string;
  updated_at: string;
}

/** Which credit options this deployment has switched on, and the messages sent about them. */
export interface CreditOptions {
  /** Empty when overrides are off */
  required_approvals: string[];
  limit_extensions: boolean;
  messages: CreditMessage[];
}

export interface OrderField {
  value: string;
  confidence: number;
}

export interface NLPParseResponse {
  instrument?: OrderField;
  side?: OrderField;
  quantity?: OrderField;
  unit?: OrderField;
  price?: OrderField;
  counterparty?: OrderField;
  delivery_period?: OrderField;
  order_type?: OrderField;
  portfolio?: OrderField;
  book?: OrderField;
  option_type?: OrderField;
  strike?: OrderField;
  /** Filled in for a strip that varies by month, which then has no quantity of its own */
  months?: StripMonth[];
  notes?: string | null;
  /** What a reviewer must fix or accept before the order would submit and book */
  warnings: string[];
  raw_text: string;
}

/** One month ("2027-01") of a strip. The price is empty if the order has one price for every month. */
export interface StripMonth {
  month: string;
  quantity: string;
  price: string;
}

/** The terms of a new order, as the API takes them. */
export interface OrderRequest {
  instrument: string;
  side: string;
  quantity: string;
  unit: string;
  price: string;
  counterparty: string;
  delivery_period: string;
  order_type: string;
  portfolio: string;
  book: string;
  /** "Call" or "Put" for an option, whose price is its premium; empty for anything else */
  option_type: string;
  strike: string;
  /** Every month of a strip whose volume, and perhaps price, varies. Its quantity is then the even equivalent,
   * left out when it is entered, and its price the average. Empty for anything else */
  months: StripMonth[];
}

/** A product the desk trades. An order for anything else is refused. */
export interface Product {
  instrument: string;
  /** Other names an order may use for it */
  aliases: string[];
  asset: string;
  price_index: string;
  currency: string;
  price_unit: string;
  /** The units an order for it can be in, the one it is priced in first */
  units: string[];
  kind: "swap" | "future" | "option" | "physical";
  /** Where a physical product is delivered; empty for anything else */
  delivery_point: string;
  delivery_terms: string;
  /** An order's price is then a differential to price_index, and can be zero or less */
  index_priced: boolean;
  /** The exchange's code. Such a product trades in whole lots of one contract month; empty for anything else */
  contract_code: string;
  /** How much one lot is, in lot_unit; 0 if it is not traded in lots */
  lot_size: number;
  lot_unit: string;
}

export type PriceRequestStatus = "Asked" | "Quoted" | "Ordered" | "Declined" | "Withdrawn";

/** What is to be priced: an order without its price */
export type PricedTerms = Omit<OrderRequest, "price" | "order_type">;

/** Sales asking the desk for a price, and the trader's answer. */
export interface PriceRequest {
  request_id: string;
  status: PriceRequestStatus;
  terms: PricedTerms;
  note: string;
  asked_by: string;
  asked_at: string;
  /** The latest quote; empty until there is one */
  price: string;
  valid_until: string;
  /** Whether the quote's time has run out, by the API's clock */
  expired: boolean;
  quoted_by: string;
  quoted_at: string;
  closed_by: string;
  closed_at: string;
  /** Set once ordered */
  order_id: string;
  reason: string;
}

export type ProposalStatus = "Proposed" | "Confirmed" | "Dismissed";

/** An order drafted for a person to confirm or dismiss. */
export interface OrderProposal {
  proposal_id: string;
  status: ProposalStatus;
  /** As it was drafted, whatever was then changed */
  order: OrderRequest;
  /** What was ordered, if whoever confirmed it changed the terms */
  confirmed_order: OrderRequest | null;
  proposed_by: string;
  source_text: string;
  rationale: string;
  created_at: string;
  decided_by: string;
  decided_at: string;
  /** Set once confirmed */
  order_id: string;
  reason: string;
}

/** One version of a trade created from a fill, and whether it was booked and delivered. */
export interface Trade {
  trade_id: string;
  order_id: string;
  fill_id: string;
  quantity: string;
  price: string;
  portfolio: string;
  book: string;
  executed_at: string;
  /** "Not needed": cancelled before it could be booked, so there was nothing to send */
  status: "Booked" | "Failed" | "Not needed";
  /** The booked file, or why there is none */
  detail: string;
  updated_at: string;
  /** 1 as filled, then one more for each correction and for the cancellation */
  version: number;
  cancelled: boolean;
  /** Who made this version and why; empty for the first */
  changed_by: string;
  change_reason: string;
  /** Empty when delivery to an ETRM is not configured */
  delivery_status: "" | "Pending" | "Sent";
  delivery_attempts: number;
  delivery_detail: string;
  delivery_updated_at: string;
  /** What the ETRM said about this version once it had it; empty if it is not expected to answer */
  reply_status: "" | "Waiting" | "Acknowledged" | "Rejected";
  /** Its number for the deal, once acknowledged */
  deal_number: string;
  /** Why it was rejected, or what is odd about the answer */
  reply_detail: string;
  reply_updated_at: string;
}

/** What an order takes from its counterparty's credit. Amounts that cannot be worked out are null. */
export interface CreditRoom {
  counterparty: string;
  /** What every amount is in: the limit's currency, or the product's if there is no limit */
  currency: string;
  limit: number | null;
  /** Taken by our other orders and trades, and by what the credit system reports */
  used: number | null;
  order_value: number | null;
  /** What is left with the order counted; below zero when it does not fit */
  left: number | null;
  /** Why the credit check would refuse the order; empty if it would not */
  problem: string;
  /** False for an exchange's contract that is held to position limits and not to credit; absent from older APIs */
  checked?: boolean;
}

/** What the desk has traded in one product for one delivery month. */
export interface Position {
  instrument: string;
  /** The delivery month, as "2027-01" */
  month: string;
  /** What bought, sold and net are in */
  unit: string;
  bought: number;
  sold: number;
  /** Above zero when the desk is long, below when it is short */
  net: number;
  /** The same in lots, or null if the product has no lot size */
  net_lots: number | null;
  trades: number;
}

/** The same for the calls or puts at one strike. */
export interface OptionPosition extends Position {
  option_type: string;
  strike: number;
}

/** The desk's position, from trades made on this platform only. */
export interface DeskPositions {
  positions: Position[];
  options: OptionPosition[];
  /** Trades that are in no position, and why */
  uncounted: { trade_id: string; reason: string }[];
}

/** What counts towards an exchange's position limit, in lots. */
export interface LimitUse {
  /** The contract month, as "2027-01", or empty for all months together */
  month: string;
  /** Futures held, above zero when long. Options are only in most_long and most_short */
  net: number;
  /** The most the position could be long if every buy still open filled; below zero when short */
  most_long: number;
  most_short: number;
  /** Null if there is none */
  limit: number | null;
  /** Whether the limit is the one for the month about to expire */
  is_spot: boolean;
}

export interface PositionLimits {
  /** Whether trades made elsewhere should be in it; if not, it is this platform's trades only */
  whole_firm: boolean;
  position_as_of: string | null;
  limits_as_of: string | null;
  /** What the firm has not sent yet, so that there are no contracts here and orders are refused */
  missing: string;
  /** The months with a position or an open order, and all of them together */
  contracts: { instrument: string; months: LimitUse[]; all_months: LimitUse }[];
}

/** What the desk's trades in one product for one delivery month have made. */
export interface MonthProfit {
  instrument: string;
  /** The delivery month, as "2027-01" */
  month: string;
  currency: string;
  /** The price the trades are compared with, or null if there is none */
  price: number | null;
  /** Whether that is the month's own price, not the product's reference price */
  is_month_price: boolean;
  /** Null if the price comes from the deployment's settings, which do not say how old it is */
  price_set_at: string | null;
  /** Below zero for a loss; null without a price */
  profit: number | null;
}

/** What the desk has made or lost, on trades made on this platform only. */
export interface DeskProfit {
  months: MonthProfit[];
  /** Products with trades that are not in it at all, and why */
  not_valued: { instrument: string; reason: string }[];
}

export interface UserEntitlements {
  user_id: string;
  role: string;
  allowed_actions: string[];
}

export interface CurrentUser extends UserEntitlements {
  /** Whether one person may both enter and fill an order */
  self_fill_allowed: boolean;
}

export interface PermissionCheck {
  user_id: string;
  action: string;
  allowed: boolean;
}

// ---------------------------------------------------------------------------
// Settings and status
// ---------------------------------------------------------------------------

export interface PlatformStatus {
  status: "ok" | "failing";
  checks: { name: string; ok: boolean; detail: string }[];
  /** What someone should look at, in words */
  needs_attention: string[];
}

/** A reference price or exchange rate in use. */
export interface RateInUse {
  name: string;
  /** null for a product with no reference price: market orders for it are refused */
  value: number | null;
  /** What a price is in, such as "USD per MMBtu"; empty for an exchange rate */
  unit: string;
  /** Set while running, by set_by at updated_at; from the deployment's settings; or none */
  source: "set" | "settings" | "none";
  set_by: string;
  updated_at: string;
}

export interface TradingRules {
  /** Who must all approve an order with no credit limit; empty if it is refused */
  override_approvals: string[];
  limit_extensions: boolean;
  /** Added to a market order's reference price, as a fraction */
  market_order_buffer: number;
  self_fill_allowed: boolean;
  entitlements_enforced: boolean;
  ai_reading: boolean;
}

/** A product's price for one delivery month. It values the desk's trades, and credit does not use it. */
export interface MonthPrice {
  name: string;
  /** Such as "2027-01" */
  month: string;
  value: number;
  unit: string;
  set_by: string;
  updated_at: string;
}

export interface PlatformSettings {
  reference_prices: RateInUse[];
  month_prices: MonthPrice[];
  fx_rates: RateInUse[];
  rules: TradingRules;
}

export interface Person {
  user_id: string;
  role: string;
  allowed_actions: string[];
}

/** Which of the two a value is; also the API path that sets it */
export type RateKind = "prices" | "fx-rates";

export interface SettingChange {
  setting: string;
  name: string;
  /** Empty if there was none */
  old_value: string;
  /** Empty if it was taken away */
  new_value: string;
  changed_by: string;
  changed_at: string;
}
