/**
 * React Query hooks for all API endpoints.
 */

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { get, post, patch } from "./client";
import type {
  CreditLimit,
  CreditOptions,
  CreditRoom,
  CreditUtilization,
  DeskPositions,
  DeskProfit,
  LegalEntity,
  TradingRelationship,
  Portfolio,
  Book,
  Order,
  OrderProposal,
  OrderRequest,
  PricedTerms,
  PositionLimits,
  PriceRequest,
  Trade,
  NLPParseResponse,
  UserEntitlements,
  CurrentUser,
  PermissionCheck,
  Person,
  PlatformSettings,
  PlatformStatus,
  Product,
  RateKind,
  SettingChange,
} from "./types";

// ---------------------------------------------------------------------------
// Credit
// ---------------------------------------------------------------------------

export function useCreditLimits(counterparty?: string) {
  const params = counterparty ? `?counterparty=${encodeURIComponent(counterparty)}` : "";
  return useQuery({
    queryKey: ["credit-limits", counterparty ?? "all"],
    queryFn: () => get<CreditLimit[]>(`/api/v1/credit/limits${params}`),
    refetchInterval: 10_000,
  });
}

export function useCreditUtilizations() {
  return useQuery({
    queryKey: ["credit-utilizations"],
    queryFn: () => get<CreditUtilization[]>("/api/v1/credit/utilizations"),
    refetchInterval: 10_000,
  });
}

// ---------------------------------------------------------------------------
// Parties
// ---------------------------------------------------------------------------

export function useEntities() {
  return useQuery({
    queryKey: ["entities"],
    queryFn: () => get<LegalEntity[]>("/api/v1/parties/entities"),
  });
}

export function useEntity(symbol: string) {
  return useQuery({
    queryKey: ["entity", symbol],
    queryFn: () => get<LegalEntity>(`/api/v1/parties/entities/${encodeURIComponent(symbol)}`),
    enabled: !!symbol,
  });
}

export function useRelationships() {
  return useQuery({
    queryKey: ["relationships"],
    queryFn: () => get<TradingRelationship[]>("/api/v1/parties/relationships"),
  });
}

export function useRelationship(internal: string, external: string) {
  return useQuery({
    queryKey: ["relationship", internal, external],
    queryFn: () =>
      get<TradingRelationship>(
        `/api/v1/parties/relationships/${encodeURIComponent(internal)}/${encodeURIComponent(external)}`,
      ),
    enabled: !!internal && !!external,
  });
}

// ---------------------------------------------------------------------------
// Portfolios
// ---------------------------------------------------------------------------

export function usePortfolios() {
  return useQuery({
    queryKey: ["portfolios"],
    queryFn: () => get<Portfolio[]>("/api/v1/portfolios"),
  });
}

export function usePortfolio(symbol: string) {
  return useQuery({
    queryKey: ["portfolio", symbol],
    queryFn: () => get<Portfolio>(`/api/v1/portfolios/${encodeURIComponent(symbol)}`),
    enabled: !!symbol,
  });
}

export function useBooks() {
  return useQuery({
    queryKey: ["books"],
    queryFn: () => get<Book[]>("/api/v1/books"),
  });
}

export function useBook(symbol: string) {
  return useQuery({
    queryKey: ["book", symbol],
    queryFn: () => get<Book>(`/api/v1/books/${encodeURIComponent(symbol)}`),
    enabled: !!symbol,
  });
}

// ---------------------------------------------------------------------------
// Products
// ---------------------------------------------------------------------------

/** The products an order can be for. The API reads its list when it starts. */
export function useProducts() {
  return useQuery({
    queryKey: ["products"],
    queryFn: () => get<Product[]>("/api/v1/products"),
    staleTime: 5 * 60_000,
  });
}

/** The product with this name, as orders and trades carry it. */
export function useProduct(instrument: string | undefined): Product | undefined {
  return useProducts().data?.find((product) => product.instrument === instrument);
}

// ---------------------------------------------------------------------------
// Orders
// ---------------------------------------------------------------------------

export function useOrders(enabled = true) {
  return useQuery({
    enabled,
    queryKey: ["orders"],
    queryFn: () => get<Order[]>("/api/v1/orders"),
    refetchInterval: 5_000,
    refetchIntervalInBackground: true, // for alerts while another window is in front
  });
}

/**
 * Refresh everything an order change can affect. Used after failures too: a refused order is
 * still recorded (as Rejected), and a request that got no answer may have taken effect.
 */
function useRefreshOrders() {
  const qc = useQueryClient();
  return () =>
    Promise.all(
      ["orders", "trades", "positions", "proposals", "price-requests", "credit-options", "credit-room"].map((key) => qc.invalidateQueries({ queryKey: [key] })),
    );
}

export function useCreateOrder() {
  const refresh = useRefreshOrders();
  return useMutation({
    mutationFn: (data: OrderRequest) => post<Order>("/api/v1/orders", data),
    onSettled: () => void refresh(),
  });
}

/** Accept (Working) or reject a pending order. */
export function useDecideOrder() {
  const refresh = useRefreshOrders();
  return useMutation({
    mutationFn: ({ orderId, status }: { orderId: string; status: "Working" | "Rejected" }) =>
      patch<Order>(`/api/v1/orders/${encodeURIComponent(orderId)}`, { status }),
    onSettled: () => void refresh(),
  });
}

/** Change an open order's quantity and/or price; fields left out keep their value. */
export function useAmendOrder() {
  const refresh = useRefreshOrders();
  return useMutation({
    mutationFn: ({ orderId, ...changes }: { orderId: string; quantity?: string; price?: string }) =>
      patch<Order>(`/api/v1/orders/${encodeURIComponent(orderId)}`, changes),
    onSettled: () => void refresh(),
  });
}

/** Record one execution. The API refuses a repeated `fillId`, so a retry cannot double-count. */
export function useFillOrder() {
  const refresh = useRefreshOrders();
  return useMutation({
    mutationFn: (fill: { orderId: string; quantity: string; price: string; fillId: string }) =>
      post<Order>(`/api/v1/orders/${encodeURIComponent(fill.orderId)}/fills`, {
        quantity: fill.quantity,
        price: fill.price,
        fill_id: fill.fillId,
      }),
    onSettled: () => void refresh(),
  });
}

export function useCancelOrder() {
  const refresh = useRefreshOrders();
  return useMutation({
    mutationFn: (orderId: string) =>
      post<Order>(`/api/v1/orders/${encodeURIComponent(orderId)}/cancel`),
    onSettled: () => void refresh(),
  });
}

// ---------------------------------------------------------------------------
// Credit overrides and limit extensions
// ---------------------------------------------------------------------------

/** Which credit options are switched on; both are off unless the deployment asks for them. */
export function useCreditOptions() {
  return useQuery({
    queryKey: ["credit-options"],
    queryFn: () => get<CreditOptions>("/api/v1/overrides"),
    refetchInterval: 10_000,
  });
}

export type CreditDecision =
  | { action: "approve"; approval: string }
  | { action: "decline" | "request-extension" | "approve-extension" | "decline-extension" };

/** Approve or decline an override, or ask for or decide a limit extension. Each needs a reason. */
export function useCreditDecision(orderId: string) {
  const refresh = useRefreshOrders();
  return useMutation({
    mutationFn: ({ action, ...body }: CreditDecision & { reason: string }) =>
      post<Order>(`/api/v1/overrides/${encodeURIComponent(orderId)}/${action}`, body),
    onSettled: () => void refresh(),
  });
}

// ---------------------------------------------------------------------------
// Trades
// ---------------------------------------------------------------------------

export function useTrades() {
  return useQuery({
    queryKey: ["trades"],
    queryFn: () => get<Trade[]>("/api/v1/trades"),
    refetchInterval: 5_000,
  });
}

/**
 * Every version of a trade that the ETRM rejected or has not answered for, unless a later answer
 * settled it. More than the latest version is needed to tell, so the API works this out.
 */
export function useUnconfirmedTrades() {
  return useQuery({
    queryKey: ["trades", "unconfirmed"],
    queryFn: () => get<Trade[]>("/api/v1/trades?unconfirmed=true"),
    refetchInterval: 5_000,
  });
}

/** What an order takes from credit: one already entered if `orderId` is given, otherwise one with these terms. */
export function useCreditRoom(terms: OrderRequest, orderId: string | undefined, enabled: boolean) {
  const { instrument, side, unit, price, counterparty, delivery_period, order_type, option_type, strike, months } = terms;
  const quantity = months.length > 0 ? "" : terms.quantity; // it follows from the months
  const params = new URLSearchParams({
    instrument, side, quantity, unit, price, counterparty, delivery_period, order_type, option_type, strike,
  });
  for (const month of months) {
    params.append("months", [month.month, month.quantity, ...(month.price ? [month.price] : [])].join(":"));
  }
  const path = orderId ? `orders/${encodeURIComponent(orderId)}` : `check?${params.toString()}`;
  return useQuery({
    queryKey: ["credit-room", path],
    queryFn: () => get<CreditRoom>(`/api/v1/credit/${path}`),
    enabled,
    refetchInterval: 5_000,
  });
}

export function usePositions() {
  return useQuery({
    queryKey: ["positions"],
    queryFn: () => get<DeskPositions>("/api/v1/positions"),
    refetchInterval: 5_000,
  });
}

export function usePositionLimits() {
  return useQuery({
    queryKey: ["positions", "limits"],
    queryFn: () => get<PositionLimits>("/api/v1/positions/limits"),
    refetchInterval: 5_000,
  });
}

/** What the desk has made or lost. The API only tells those who trade or do the accounts. */
export function useProfit() {
  return useQuery({
    queryKey: ["positions", "profit"],
    queryFn: () => get<DeskProfit>("/api/v1/positions/profit"),
    refetchInterval: 5_000,
  });
}

export function useOrderTrades(orderId: string) {
  return useQuery({
    queryKey: ["trades", orderId],
    queryFn: () => get<Trade[]>(`/api/v1/orders/${encodeURIComponent(orderId)}/trades`),
    refetchInterval: 5_000,
  });
}

/** Every version of a trade, oldest first. */
export function useTradeHistory(tradeId: string) {
  return useQuery({
    queryKey: ["trades", "history", tradeId],
    queryFn: () => get<Trade[]>(`/api/v1/trades/${encodeURIComponent(tradeId)}/history`),
    refetchInterval: 5_000,
  });
}

export interface TradeCorrection {
  quantity?: string;
  price?: string;
  portfolio?: string;
  book?: string;
}

/** Put a trade right; fields left out keep their value. Its order is worked out again. */
export function useCorrectTrade() {
  const refresh = useRefreshOrders();
  return useMutation({
    mutationFn: ({ tradeId, ...body }: TradeCorrection & { tradeId: string; reason: string }) =>
      post<Trade>(`/api/v1/trades/${encodeURIComponent(tradeId)}/correct`, body),
    onSettled: () => void refresh(),
  });
}

/** Take a trade away. Its quantity goes back to the order, which opens again unless it was cancelled. */
export function useCancelTrade() {
  const refresh = useRefreshOrders();
  return useMutation({
    mutationFn: ({ tradeId, reason }: { tradeId: string; reason: string }) =>
      post<Trade>(`/api/v1/trades/${encodeURIComponent(tradeId)}/cancel`, { reason }),
    onSettled: () => void refresh(),
  });
}

// ---------------------------------------------------------------------------
// Proposals
// ---------------------------------------------------------------------------

export function useProposals() {
  return useQuery({
    queryKey: ["proposals"],
    queryFn: () => get<OrderProposal[]>("/api/v1/proposals"),
    refetchInterval: 5_000,
    refetchIntervalInBackground: true, // for alerts while another window is in front
  });
}

/** Submit the proposed order as the signed-in user, or the terms they give in its place. */
export function useConfirmProposal() {
  const refresh = useRefreshOrders();
  return useMutation({
    mutationFn: ({ proposalId, order }: { proposalId: string; order?: OrderRequest }) =>
      post<Order>(`/api/v1/proposals/${encodeURIComponent(proposalId)}/confirm`, { order }),
    onSettled: () => void refresh(),
  });
}

export function useDismissProposal() {
  const refresh = useRefreshOrders();
  return useMutation({
    mutationFn: ({ proposalId, reason }: { proposalId: string; reason: string }) =>
      post<OrderProposal>(`/api/v1/proposals/${encodeURIComponent(proposalId)}/dismiss`, { reason }),
    onSettled: () => void refresh(),
  });
}

// ---------------------------------------------------------------------------
// Price requests
// ---------------------------------------------------------------------------

export function usePriceRequests() {
  return useQuery({
    queryKey: ["price-requests"],
    queryFn: () => get<PriceRequest[]>("/api/v1/price-requests"),
    refetchInterval: 5_000,
    refetchIntervalInBackground: true, // for alerts while another window is in front
  });
}

export function useAskForPrice() {
  const refresh = useRefreshOrders();
  return useMutation({
    mutationFn: (data: PricedTerms & { note: string }) => post<PriceRequest>("/api/v1/price-requests", data),
    onSettled: () => void refresh(),
  });
}

/** A trader's answer: a first price, or a new one in place of the last. */
export function useQuotePrice(requestId: string) {
  const refresh = useRefreshOrders();
  return useMutation({
    mutationFn: (data: { price: string; valid_minutes: number }) =>
      post<PriceRequest>(`/api/v1/price-requests/${encodeURIComponent(requestId)}/quote`, data),
    onSettled: () => void refresh(),
  });
}

/** Place the order as the signed-in user. The API refuses it if `price` is no longer the quote. */
export function useOrderAtQuote(requestId: string) {
  const refresh = useRefreshOrders();
  return useMutation({
    mutationFn: (price: string) =>
      post<Order>(`/api/v1/price-requests/${encodeURIComponent(requestId)}/order`, { price }),
    onSettled: () => void refresh(),
  });
}

/** Ask for a fresh price, decline to give one, or withdraw the request. */
export function useChangePriceRequest(requestId: string) {
  const refresh = useRefreshOrders();
  return useMutation({
    mutationFn: ({ action, reason }: { action: "ask-again" | "decline" | "withdraw"; reason?: string }) =>
      post<PriceRequest>(
        `/api/v1/price-requests/${encodeURIComponent(requestId)}/${action}`,
        action === "ask-again" ? undefined : { reason: reason ?? "" },
      ),
    onSettled: () => void refresh(),
  });
}

// ---------------------------------------------------------------------------
// Entitlements
// ---------------------------------------------------------------------------

export function useUserEntitlements(userId: string) {
  return useQuery({
    queryKey: ["entitlements", userId],
    queryFn: () => get<UserEntitlements>(`/api/v1/entitlements/${encodeURIComponent(userId)}`),
    enabled: !!userId,
    retry: false,
  });
}

/** The signed-in user, with the rules that apply to them. */
export function useCurrentUser(userId: string) {
  return useQuery({
    queryKey: ["me", userId],
    queryFn: () => get<CurrentUser>("/api/v1/me"),
    enabled: !!userId,
  });
}

export function usePermissionCheck(userId: string, action: string) {
  return useQuery({
    queryKey: ["permission", userId, action],
    queryFn: () =>
      get<PermissionCheck>(
        `/api/v1/entitlements/${encodeURIComponent(userId)}/check/${encodeURIComponent(action)}`,
      ),
    enabled: !!userId && !!action,
  });
}

// ---------------------------------------------------------------------------
// Order parsing
// ---------------------------------------------------------------------------

export function useParseNLP() {
  return useMutation({
    mutationFn: (params: { text: string; context?: string }) =>
      post<NLPParseResponse>("/api/v1/orders/parse-nlp", params),
  });
}

// ---------------------------------------------------------------------------
// Settings and status
// ---------------------------------------------------------------------------

export function usePlatformStatus() {
  return useQuery({
    queryKey: ["status"],
    queryFn: () => get<PlatformStatus>("/api/v1/status"),
    refetchInterval: 10_000,
  });
}

export function useSettings() {
  return useQuery({
    queryKey: ["settings"],
    queryFn: () => get<PlatformSettings>("/api/v1/settings"),
    refetchInterval: 30_000,
  });
}

/** Everyone who has a role. The API refuses anyone without manage_settings. */
export function usePeople() {
  return useQuery({
    queryKey: ["people"],
    queryFn: () => get<Person[]>("/api/v1/settings/people"),
  });
}

/** Every role there is, with its actions. */
export function useRoles() {
  return useQuery({
    queryKey: ["roles"],
    queryFn: async () => (await get<{ roles: Record<string, string[]> }>("/api/v1/entitlements/")).roles,
    staleTime: 5 * 60_000,
  });
}

/** What was changed on the settings screen, latest first. Needs manage_settings, like the changes themselves. */
export function useSettingChanges() {
  return useQuery({
    queryKey: ["setting-changes"],
    queryFn: () => get<SettingChange[]>("/api/v1/settings/changes"),
  });
}

/** Read these again after a change, and after a failed one too: with no answer it may have been made. */
function useRefreshSettings() {
  const queryClient = useQueryClient();
  return () =>
    Promise.all(
      ["settings", "people", "setting-changes"].map((key) => queryClient.invalidateQueries({ queryKey: [key] })),
    );
}

export function useSetRate() {
  const refresh = useRefreshSettings();
  return useMutation({
    mutationFn: ({ kind, name, value }: { kind: RateKind; name: string; value: number }) =>
      post<PlatformSettings>(`/api/v1/settings/${kind}`, { name, value }),
    onSettled: () => void refresh(),
  });
}

/** Set a product's price for one delivery month; null takes it away. */
export function useSetMonthPrice() {
  const refresh = useRefreshSettings();
  return useMutation({
    mutationFn: (price: { name: string; month: string; value: number | null }) =>
      post<PlatformSettings>("/api/v1/settings/month-prices", price),
    onSettled: () => void refresh(),
  });
}

/** Give someone a role; an empty one takes theirs away. */
export function useSetRole() {
  const refresh = useRefreshSettings();
  return useMutation({
    mutationFn: ({ userId, role }: { userId: string; role: string }) =>
      post<Person[]>("/api/v1/settings/people", { user_id: userId, role }),
    onSettled: () => void refresh(),
  });
}
