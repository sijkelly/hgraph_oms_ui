import { expect, type APIRequestContext, type Page } from "@playwright/test";

/** The one counterparty with a credit limit: $50m (see seed.py). */
export const COUNTERPARTY = "E2ECO";
export const NO_LIMIT_COUNTERPARTY = "E2ENOLIMIT";

export const GAS_ORDER = {
  instrument: "Henry Hub Natural Gas",
  side: "Buy",
  quantity: "10000",
  unit: "MMBtu",
  price: "3.45",
  counterparty: COUNTERPARTY,
  delivery_period: "January 2028",
  order_type: "Limit",
  portfolio: "GAS-TRADING",
  book: "GAS-BOOK-1",
};
export type OrderTerms = typeof GAS_ORDER;

const ACCOUNTS: Record<string, string> = {
  demo: "Tom (Trader)",
  sales1: "Sarah (Sales)",
  admin: "Alex (Admin)",
};

/** Sign in on the login screen: with a demo account, or by typing any other user in seed.py. */
async function signIn(page: Page, user: string) {
  if (ACCOUNTS[user]) {
    await page.getByRole("button", { name: ACCOUNTS[user] }).click();
  } else {
    await page.getByPlaceholder("Custom User ID").fill(user);
    await page.getByRole("button", { name: "Go", exact: true }).click();
  }
}

export async function openAs(page: Page, user: string, path: string) {
  await page.goto(path);
  await signIn(page, user);
}

/** Sign out and in again as someone else, staying on the same page. */
export async function switchTo(page: Page, user: string) {
  await page.getByRole("button", { name: "Sign out" }).click();
  await signIn(page, user);
}

export async function fillTicket(page: Page, terms: OrderTerms) {
  await page.getByLabel("Side").selectOption(terms.side);
  await page.getByLabel("Instrument").fill(terms.instrument);
  await page.getByLabel("Quantity").fill(terms.quantity);
  await page.getByLabel("Unit").selectOption(terms.unit);
  await page.getByLabel("Order Type").selectOption(terms.order_type);
  if (terms.price) await page.getByLabel("Price", { exact: true }).fill(terms.price);
  await page.getByLabel("Counterparty").fill(terms.counterparty);
  await page.getByLabel("Delivery Period").fill(terms.delivery_period);
  await page.getByLabel("Portfolio").fill(terms.portfolio);
  await page.getByLabel("Book").fill(terms.book);
}

/** The desk with its order form open. */
export const ORDER_FORM = "/?new";

/** Enter an order on screen and return its ID. */
export async function enterOrder(page: Page, terms: OrderTerms): Promise<string> {
  await fillTicket(page, terms);
  await page.getByRole("button", { name: "Submit Order" }).click();
  const message = page.getByRole("status").filter({ hasText: "submitted" });
  await expect(message).toContainText(/Order ORD-\w+ submitted/);
  return /ORD-\w+/.exec(await message.innerText())![0];
}

/** The line of an order or a draft in the desk's list. */
export function row(page: Page, id: string) {
  return page.getByRole("row").filter({ has: page.getByRole("button", { name: `Open ${id},` }) });
}

/** Go from the order picked on the desk to its trades on the Trades page. */
export async function openTrades(page: Page) {
  await detail(page).getByRole("link", { name: "Open these trades" }).click();
  await expect(page.getByRole("heading", { name: "Trades" })).toBeVisible();
}

export async function openDesk(page: Page) {
  await page.getByRole("link", { name: "Desk" }).click();
  await expect(page.getByRole("region", { name: "Orders" })).toBeVisible();
}

/** The rows of the trades made from an order's fills. */
export function tradeRows(page: Page, orderId: string) {
  return page.getByRole("row").filter({ hasText: `${orderId}-` });
}

export async function expectStatus(page: Page, orderId: string, status: string) {
  await expect(row(page, orderId).getByText(status, { exact: true })).toBeVisible();
}

/** The order or draft picked on the desk. */
export function detail(page: Page) {
  return page.getByRole("region", { name: "Selected order" });
}

/**
 * Enter an order as admin, then open and accept it as demo, who can fill it: the API does not let
 * whoever entered an order fill it.
 */
export async function workingOrder(page: Page, terms: OrderTerms): Promise<string> {
  await openAs(page, "admin", ORDER_FORM);
  const id = await enterOrder(page, terms);
  await switchTo(page, "demo");
  await row(page, id).click();
  await detail(page).getByRole("button", { name: "Accept Order" }).click();
  await expectStatus(page, id, "Working");
  return id;
}

/** Draft a proposal the way an AI agent does: through the API, as its own user. */
export async function propose(
  request: APIRequestContext,
  terms: Partial<OrderTerms> = {},
  proposedBy = "ai-agent",
): Promise<string> {
  const response = await request.post("/api/v1/proposals", {
    headers: { "X-User-Id": proposedBy },
    data: {
      ...GAS_ORDER,
      ...terms,
      source_text: "can you get me 10,000 mmbtu of hub for jan 28 at 3.45?",
      rationale: "Read 'hub' as Henry Hub.",
    },
  });
  expect(response.status()).toBe(201);
  return ((await response.json()) as { proposal_id: string }).proposal_id;
}

export async function getJson<T>(request: APIRequestContext, path: string, userId = "demo"): Promise<T> {
  const response = await request.get(path, { headers: { "X-User-Id": userId } });
  expect(response.ok()).toBe(true);
  return (await response.json()) as T;
}
