import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { fillTicket, GAS_ORDER, getJson, NO_LIMIT_COUNTERPARTY, openAs, propose } from "./helpers";

async function enter(request: APIRequestContext, user: string, quantity: string): Promise<string> {
  const response = await request.post("/api/v1/orders", {
    headers: { "X-User-Id": user },
    data: { ...GAS_ORDER, quantity },
  });
  return ((await response.json()) as { order_id: string }).order_id;
}

const list = (page: Page) => page.getByRole("region", { name: "Orders" });
const panel = (page: Page) => page.getByRole("region", { name: "Selected order" });
const line = (page: Page, id: string) =>
  list(page).getByRole("row").filter({ has: page.getByRole("button", { name: `Open ${id},` }) });
const view = (page: Page, name: string) => list(page).getByRole("button", { name: new RegExp(`^${name}`) }).click();

test("a trader takes an order from accepting it to filled, on the desk", async ({ page, request }) => {
  const id = await enter(request, "sales1", "11000");
  await openAs(page, "demo", "/");
  await expect(page.getByRole("heading", { name: "Trading desk" })).toBeVisible();
  await view(page, "Needs you");
  await expect(line(page, id)).toContainText("To accept");

  // Nothing is picked until the trader picks it
  await expect(panel(page)).toContainText("Pick an order");
  await line(page, id).click();
  await expect(panel(page)).toContainText("Buy 11,000 MMBtu");
  await panel(page).getByRole("button", { name: "Accept Order" }).click();

  // It leaves this view, but stays beside it
  await expect(line(page, id)).toHaveCount(0);
  await panel(page).getByLabel("Filled quantity").fill("5500");
  await panel(page).getByRole("button", { name: "Record Fill" }).click();
  await view(page, "Under way");
  await expect(line(page, id)).toContainText("Part filled");
  await expect(line(page, id)).toContainText("50%");
  await expect(line(page, id)).toContainText("Booked");

  await panel(page).getByRole("button", { name: "Record Fill" }).click();
  await view(page, "Finished");
  await expect(line(page, id)).toContainText("Filled");
  await expect(panel(page).getByRole("listitem")).toHaveCount(2);
});

test("Sales confirms a draft on the desk, and then sees it with the trader", async ({ page, request }) => {
  const id = await propose(request, { quantity: "10303" });
  await openAs(page, "sales1", "/");
  await expect(page.getByRole("heading", { name: "Sales desk" })).toBeVisible();
  await line(page, id).click();
  await expect(panel(page)).toContainText("can you get me 10,000 mmbtu of hub");
  await panel(page).getByRole("button", { name: "Confirm and Submit Order" }).click();
  await expect(panel(page).getByRole("status")).toContainText(/Order ORD-\w+ submitted/);

  const { order_id } = await getJson<{ order_id: string }>(request, `/api/v1/proposals/${id}`);
  await expect(line(page, id)).toHaveCount(0);
  await expect(line(page, order_id)).toContainText("With trader");
  await line(page, order_id).click();
  await expect(panel(page)).toContainText("Waiting for a trader to accept it");
  await expect(panel(page).getByRole("button", { name: "Accept Order" })).toHaveCount(0);
});

test("Sales starts with their own orders, and can see everyone's", async ({ page, request }) => {
  const own = await enter(request, "sales1", "11100");
  const other = await enter(request, "admin", "11200");
  await openAs(page, "sales1", "/");
  await expect(line(page, own)).toBeVisible();
  await expect(line(page, other)).toHaveCount(0);
  await page.getByLabel("Only drafts and orders I entered").uncheck();
  await expect(line(page, other)).toBeVisible();
});

test("an order refused for credit is a problem, with the reason", async ({ page, request }) => {
  const response = await request.post("/api/v1/orders", {
    headers: { "X-User-Id": "demo" },
    data: { ...GAS_ORDER, quantity: "300000000" },
  });
  expect(response.ok()).toBe(false);
  await openAs(page, "demo", "/");
  await view(page, "Problems");
  const refused = list(page).getByRole("row").filter({ hasText: "300,000,000 MMBtu" }).first();
  await expect(refused).toContainText("Rejected");
  await refused.click();
  await expect(panel(page).getByRole("alert")).toContainText(/credit/i);
});

/** The first day of the month this many from now, as the API writes a period: "2027-01" */
function monthsFromNow(count: number): string {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + count, 1)).toISOString().slice(0, 7);
}

test("a trader sees the position in lots, by underlying and month", async ({ page, request }) => {
  async function trade(terms: Partial<typeof GAS_ORDER>) {
    const order = { ...GAS_ORDER, instrument: "WTI Crude Oil", price: "70", unit: "lots", ...terms };
    const entered = await request.post("/api/v1/orders", { headers: { "X-User-Id": "sales1" }, data: order });
    const { order_id } = (await entered.json()) as { order_id: string };
    const headers = { "X-User-Id": "demo" };
    await request.patch(`/api/v1/orders/${order_id}`, { headers, data: { status: "Working" } });
    const fill = { quantity: order.quantity, price: order.price };
    const filled = await request.post(`/api/v1/orders/${order_id}/fills`, { headers, data: fill });
    expect(filled.ok()).toBe(true);
  }
  await trade({ quantity: "7", delivery_period: monthsFromNow(1) });
  await trade({ quantity: "5", delivery_period: monthsFromNow(2) });
  await trade({ quantity: "8000", unit: "bbl", delivery_period: monthsFromNow(2), side: "Sell" });
  await trade({ quantity: "4", delivery_period: monthsFromNow(11), side: "Sell" });
  await trade({ quantity: "2", delivery_period: monthsFromNow(12) });
  await trade({ quantity: "2", delivery_period: monthsFromNow(20) });

  await openAs(page, "demo", "/");
  const position = page.getByRole("region", { name: "Position in lots" });
  // Underlying, twelve months and what comes later
  await expect(position.getByRole("columnheader")).toHaveCount(14);
  const oil = position.getByRole("row", { name: /^WTI Crude Oil/ });
  await expect(oil.getByRole("cell")).toHaveText(["0", "+7", "-3", ...Array<string>(8).fill("0"), "-4", "+4"]);

  await page.getByRole("button", { name: "Sign out" }).click();
  await openAs(page, "sales1", "/");
  await expect(page.getByRole("heading", { name: "Sales desk" })).toBeVisible();
  await expect(position).toHaveCount(0);
});

test("Sales sees the credit left while entering an order, and once it is entered", async ({ page, request }) => {
  await openAs(page, "sales1", "/");
  await page.getByRole("button", { name: "New order" }).click();
  const credit = page.getByRole("region", { name: "Customer credit" });
  await expect(credit).toHaveCount(0); // nothing to work out yet
  await fillTicket(page, { ...GAS_ORDER, quantity: "11500" });
  await expect(credit).toContainText("This order is worth$39,675");
  await expect(credit).toContainText("Credit limit$50,000,000");
  await expect(credit).toContainText("Credit left after it");

  await page.getByLabel("Quantity").fill("20000000");
  await expect(credit).toContainText("This order is worth$69,000,000");
  await expect(credit).toContainText("Over the limit by");
  await expect(credit.getByRole("status")).toContainText("There is not enough credit for this order");

  await page.getByLabel("Counterparty").fill(NO_LIMIT_COUNTERPARTY);
  await expect(credit.getByRole("status")).toContainText("No credit limit is set");

  await page.getByRole("button", { name: "Close order form" }).click();
  const id = await enter(request, "sales1", "11600");
  await line(page, id).click();
  await expect(panel(page)).toContainText("This order is worth$40,020");
  const draft = await propose(request, { quantity: "11700" });
  await line(page, draft).click();
  await expect(panel(page)).toContainText("This order is worth$40,365");

  await page.getByRole("button", { name: "Sign out" }).click();
  await openAs(page, "demo", "/");
  await line(page, id).click();
  await expect(panel(page)).toContainText("Buy 11,600 MMBtu");
  await expect(credit).toHaveCount(0);
});

test("credit is shown to Sales and not to traders", async ({ page, request }) => {
  const response = await request.post("/api/v1/orders", {
    headers: { "X-User-Id": "sales1" },
    data: { ...GAS_ORDER, quantity: "310000000" },
  });
  expect(response.ok()).toBe(false);
  const own = await enter(request, "sales1", "11400");
  const refused = list(page).getByRole("row").filter({ hasText: "310,000,000 MMBtu" });
  const creditLink = page.getByRole("link", { name: "Credit" });

  await openAs(page, "sales1", "/");
  await expect(page.getByRole("heading", { name: "Credit room" })).toBeVisible();
  await expect(creditLink).toBeVisible();
  await expect(refused).toBeVisible();

  await page.getByRole("button", { name: "Sign out" }).click();
  await openAs(page, "demo", "/");
  await expect(line(page, own)).toBeVisible();
  await expect(refused).toHaveCount(0);
  await expect(creditLink).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Credit room" })).toHaveCount(0);
});

test("someone who can only read is offered nothing to do", async ({ page, request }) => {
  const id = await enter(request, "admin", "11300");
  await openAs(page, "viewer1", "/");
  await line(page, id).click();
  await expect(panel(page)).toContainText("Buy 11,300 MMBtu");
  await expect(panel(page).getByRole("button")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "New order" })).toHaveCount(0);
});
