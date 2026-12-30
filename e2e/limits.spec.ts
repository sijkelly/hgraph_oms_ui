import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { GAS_ORDER, openAs } from "./helpers";

// In the seed: 100 lots in one month, 150 in all
const FUTURE = { ...GAS_ORDER, instrument: "Henry Hub Future", unit: "lots" };
const limits = (page: Page) => page.getByRole("region", { name: /exchange limits/ });

function nextMonth(ahead: number) {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + ahead, 1));
}
const named = (month: Date) => month.toLocaleString("en-US", { month: "long", year: "numeric", timeZone: "UTC" });

async function order(request: APIRequestContext, side: string, quantity: string, month: Date, isFilled = false) {
  const terms = { ...FUTURE, side, quantity, delivery_period: named(month) };
  const entered = await request.post("/api/v1/orders", { headers: { "X-User-Id": "sales1" }, data: terms });
  expect(entered.status(), await entered.text()).toBe(201);
  const { order_id } = (await entered.json()) as { order_id: string };
  if (!isFilled) return;
  for (const data of [{ status: "Working" }, { status: "Filled", filled_quantity: quantity, fill_price: "3.45" }]) {
    const done = await request.patch(`/api/v1/orders/${order_id}`, { headers: { "X-User-Id": "demo" }, data });
    expect(done.ok(), await done.text()).toBe(true);
  }
}

test("a trader sees how close a future is to its exchange limits", async ({ page, request }) => {
  await order(request, "Sell", "60", nextMonth(2), true);
  await order(request, "Sell", "25", nextMonth(2));
  await order(request, "Buy", "10", nextMonth(3), true);
  await openAs(page, "demo", "/");

  await expect(limits(page)).toContainText("Trades made on this platform only.");
  const cells = limits(page).getByRole("row", { name: /^Henry Hub Future/ }).getByRole("cell");
  await expect(cells.nth(0)).toHaveText("-5075 of 150"); // -50 held, and 75 short if the open order fills
  await expect(cells.nth(3)).toHaveText("-6085 of 100Near limit");
  await expect(cells.nth(4)).toHaveText("+1010 of 100");
  await expect(cells.nth(1)).toHaveText("0");

  await order(request, "Sell", "15", nextMonth(2));
  await expect(cells.nth(3)).toHaveText("-60100 of 100Limit reached", { timeout: 12_000 });
});

test("Sales does not see exchange limits", async ({ page }) => {
  await openAs(page, "sales1", "/");
  await expect(page.getByRole("region", { name: "Orders" })).toBeVisible();
  await expect(limits(page)).toHaveCount(0);
});

test("it says when the firm's reports have not arrived, and how old they are", async ({ page }) => {
  // The tests have no Kafka for the firm to report on, so the API's answer is stood in for
  const all_months = { month: "", net: 900, most_long: 950, most_short: -900, limit: 1000, is_spot: false };
  const reported = {
    whole_firm: true,
    position_as_of: "2026-12-30T09:00:00Z",
    limits_as_of: "2026-12-29T17:00:00Z",
    missing: "",
    contracts: [{ instrument: "Henry Hub Future", months: [], all_months }],
  };
  let answer: object = { ...reported, missing: "The firm's position has not arrived from the ETRM yet", contracts: [] };
  await page.route("**/api/v1/positions/limits", (route) => route.fulfill({ json: answer }));
  await openAs(page, "demo", "/");
  await expect(limits(page)).toContainText("has not arrived from the ETRM yet. Until then, orders for futures");
  await expect(limits(page).getByRole("table")).toHaveCount(0);

  answer = reported;
  await expect(limits(page)).toContainText("950 of 1,000", { timeout: 12_000 });
  await expect(limits(page).getByRole("heading")).toHaveText("Whole firm against exchange limits");
  await expect(limits(page)).toContainText("as reported 30 Dec 2026");
  await expect(limits(page)).toContainText("Limits from the firm, 29 Dec 2026");
});
