import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { GAS_ORDER, openAs, switchTo } from "./helpers";

// A product no other test trades at the times and prices used here
const OIL = { ...GAS_ORDER, instrument: "WTI Crude Oil", quantity: "2", unit: "lots", price: "70" };
const profit = (page: Page) => page.getByRole("region", { name: "Profit and loss" });

function month(ahead: number): string {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + ahead, 1)).toISOString().slice(0, 7);
}

async function trade(request: APIRequestContext, terms: object) {
  const entered = await request.post("/api/v1/orders", { headers: { "X-User-Id": "sales1" }, data: { ...OIL, ...terms } });
  expect(entered.status(), await entered.text()).toBe(201);
  const { order_id, quantity, price } = (await entered.json()) as Record<string, string>;
  for (const data of [{ status: "Working" }, { status: "Filled", filled_quantity: quantity, fill_price: price }]) {
    const done = await request.patch(`/api/v1/orders/${order_id}`, { headers: { "X-User-Id": "demo" }, data });
    expect(done.ok(), await done.text()).toBe(true);
  }
}

test("an administrator prices two months, and a trader sees what the desk has made and lost", async ({ page, request }) => {
  await trade(request, { delivery_period: month(3) });
  await trade(request, { delivery_period: month(4), side: "Sell", quantity: "1" });

  await openAs(page, "admin", "/settings");
  await page.getByRole("button", { name: "Reference prices" }).click();
  await page.getByRole("button", { name: "Set a month's price" }).click();
  const form = page.getByRole("form", { name: "Set a month's price" });
  await form.getByLabel("Product").selectOption("WTI Crude Oil");
  await form.getByLabel("Month").fill(month(3));
  await form.getByLabel("Price").fill("71.5");
  await form.getByRole("button", { name: "Save" }).click();
  await expect(form).toContainText("is now 71.5");
  // It has moved on to the next month
  await expect(form.getByLabel("Month")).toHaveValue(month(4));
  await form.getByLabel("Price").fill("72");
  await form.getByRole("button", { name: "Save" }).click();
  await expect(form).toContainText("is now 72");

  await page.getByRole("link", { name: "Desk" }).click();
  await switchTo(page, "demo");
  const cells = profit(page).getByRole("row", { name: /^WTI Crude Oil/ }).getByRole("cell");
  await expect(cells.nth(4)).toHaveText("+3,000at 71.5"); // 2,000 bbl bought at 70
  await expect(cells.nth(5)).toHaveText("-2,000at 72"); // 1,000 bbl sold at 70
  await expect(cells.nth(0)).toHaveText("+1,000");
  await expect(profit(page).getByRole("row", { name: /^All in USD/ })).toBeVisible();

  // Taking a month's price away brings back the product's reference price
  await switchTo(page, "admin");
  await page.goto("/settings");
  await page.getByRole("button", { name: "Reference prices" }).click();
  const prices = page.getByRole("region", { name: "Prices by month" });
  await expect(prices.getByRole("row")).toHaveCount(3);
  for (const left of [2, 0]) {
    await prices.getByRole("button", { name: /^Remove WTI/ }).first().click();
    await expect(prices.getByRole("row")).toHaveCount(left);
  }
});

test("Sales does not see profit and loss, and only an administrator can set prices", async ({ page }) => {
  await openAs(page, "sales1", "/");
  await expect(page.getByRole("region", { name: "Orders" })).toBeVisible();
  await expect(profit(page)).toHaveCount(0);
  await switchTo(page, "demo");
  await expect(profit(page)).toBeVisible();
  await page.goto("/settings");
  await page.getByRole("button", { name: "Reference prices" }).click();
  await expect(page.getByRole("heading", { name: "Prices by month" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Set a month's price" })).toHaveCount(0);
});

test("it says what has no price, what is not valued and which prices are old", async ({ page }) => {
  const one = { month: month(1), currency: "USD", is_month_price: false, price_set_at: null };
  const json = {
    months: [
      { ...one, instrument: "Gas", price: 3.5, profit: -1200.4, price_set_at: "2026-01-01T09:00:00Z" },
      { ...one, instrument: "Gas", month: month(14), price: 3.5, profit: 200 },
      { ...one, instrument: "Power", price: null, profit: null },
      { ...one, instrument: "TTF", currency: "EUR", price: 30, profit: 50 },
    ],
    not_valued: [{ instrument: "Gas Option", reason: "Options are not valued: there are no option prices" }],
  };
  await page.route("**/api/v1/positions/profit", (route) => route.fulfill({ json }));
  await openAs(page, "demo", "/");
  await expect(profit(page)).toContainText("Prices more than a day old: Gas.");
  await expect(profit(page)).toContainText("Gas Option: Options are not valued");
  const line = (name: RegExp) => profit(page).getByRole("row", { name }).getByRole("cell");
  await expect(line(/^Gas/).first()).toHaveText("-1,000");
  await expect(line(/^Gas/).last()).toHaveText("+200");
  await expect(line(/^Power/).first()).toHaveText("No price");
  await expect(line(/^All in USD/).first()).toHaveText("-1,000");
  await expect(line(/^All in EUR/).first()).toHaveText("+50");
  await expect(profit(page)).toContainText("Totals leave out months with no price.");
});
