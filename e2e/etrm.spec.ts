import { expect, test, type Page } from "@playwright/test";
import { detail, GAS_ORDER, openAs, openTrades, row, tradeRows } from "./helpers";

interface Trade {
  trade_id: string;
  order_id: string;
  version: number;
  cancelled: boolean;
}

/**
 * Stand in for the ETRM: the API's own trades, with an answer added to one order's. The real answers
 * come over Kafka, which these tests do not have; the backend's tests cover how the API records them.
 *
 * @param unconfirmed Whether the API still counts the trade as refused or unanswered
 */
async function answer(page: Page, orderId: string, reply: Record<string, unknown>, unconfirmed: boolean) {
  await page.route(/\/api\/v1\/(orders\/[^/]+\/)?trades(\?.*)?$/, async (route) => {
    const url = new URL(route.request().url());
    const wantsUnconfirmed = url.searchParams.has("unconfirmed");
    url.search = "";
    const response = await route.fetch({ url: url.toString() });
    const trades = ((await response.json()) as Trade[]).map((trade) => {
      expect(trade).toHaveProperty("reply_status"); // the API must still have the fields filled in here
      expect(trade).toHaveProperty("deal_number");
      expect(trade).toHaveProperty("reply_detail");
      return trade.order_id === orderId ? { ...trade, delivery_status: "Sent", ...reply } : trade;
    });
    await route.fulfill({
      json: wantsUnconfirmed ? trades.filter((t) => unconfirmed && t.order_id === orderId) : trades,
    });
  });
}

/** An order entered by Sales and filled by the trader, through the API. */
async function filledOrder(page: Page, quantity: string): Promise<{ orderId: string; tradeId: string }> {
  const request = page.request;
  const headers = { "X-User-Id": "demo" };
  const entered = await request.post("/api/v1/orders", {
    headers: { "X-User-Id": "sales1" },
    data: { ...GAS_ORDER, quantity },
  });
  const { order_id: orderId } = (await entered.json()) as { order_id: string };
  await request.patch(`/api/v1/orders/${orderId}`, { headers, data: { status: "Working" } });
  const filled = await request.post(`/api/v1/orders/${orderId}/fills`, { headers, data: { quantity, price: "3.45" } });
  expect(filled.ok()).toBe(true);
  const trades = await request.get(`/api/v1/orders/${orderId}/trades`, { headers });
  return { orderId, tradeId: ((await trades.json()) as Trade[])[0].trade_id };
}

const view = (page: Page, name: RegExp) => page.getByRole("button", { name }).click();

test("a trade that was booked in the ETRM shows its deal number", async ({ page }) => {
  const { orderId } = await filledOrder(page, "12100");
  await answer(page, orderId, { reply_status: "Acknowledged", deal_number: "100001" }, false);
  await openAs(page, "demo", "/");
  await expect(row(page, orderId)).toContainText("Deal 100001");
  await row(page, orderId).click();
  await expect(detail(page).getByRole("listitem")).toContainText("Deal 100001");

  await openTrades(page);
  await expect(tradeRows(page, orderId)).toContainText("Deal 100001");
  await expect(page.getByRole("button", { name: /^Refused/ })).toContainText("(0)");
});

test("a trade refused by the ETRM is a problem on the desk, with the reason", async ({ page }) => {
  const { orderId } = await filledOrder(page, "12200");
  await answer(page, orderId, { reply_status: "Rejected", reply_detail: "No template for this product" }, true);
  await openAs(page, "demo", "/");
  await view(page, /^Problems/);
  await expect(row(page, orderId)).toContainText("Refused");
  await row(page, orderId).click();
  await expect(detail(page).getByRole("listitem")).toContainText("No template for this product");

  await openTrades(page);
  await expect(page.getByRole("alert")).toContainText("refused some trades");
  await view(page, /^Refused/);
  await expect(tradeRows(page, orderId)).toContainText("No template for this product");
  await view(page, /^Waiting for an answer/);
  await expect(tradeRows(page, orderId)).toHaveCount(0);
});

test("a trade not yet answered for says so, and is not a problem", async ({ page }) => {
  const { orderId } = await filledOrder(page, "12300");
  await answer(page, orderId, { reply_status: "Waiting" }, true);
  await openAs(page, "demo", "/");
  await expect(row(page, orderId)).toContainText("No answer yet");
  await view(page, /^Problems/);
  await expect(row(page, orderId)).toHaveCount(0);

  await page.goto(`/trades?order=${orderId}`);
  await view(page, /^Waiting for an answer/);
  await expect(tradeRows(page, orderId)).toContainText("Waiting for its answer");
});

test("a trade that cannot be sent is a problem", async ({ page }) => {
  const { orderId } = await filledOrder(page, "12400");
  const failed = { delivery_status: "Pending", delivery_attempts: 3, delivery_detail: "Connection refused" };
  await answer(page, orderId, failed, false);
  await openAs(page, "demo", "/");
  await view(page, /^Problems/);
  await expect(row(page, orderId)).toContainText("Cannot be sent");
  await row(page, orderId).click();
  await expect(detail(page).getByRole("listitem")).toContainText("3 failed: Connection refused");
});

test("cancelling a trade that was never booked in the ETRM leaves no problem", async ({ page }) => {
  const { orderId, tradeId } = await filledOrder(page, "12500");
  const cancelled = await page.request.post(`/api/v1/trades/${tradeId}/cancel`, {
    headers: { "X-User-Id": "demo" },
    data: { reason: "Refused, so entered again" },
  });
  expect(cancelled.ok()).toBe(true);
  await answer(page, orderId, { reply_status: "Rejected", reply_detail: "There is no deal to cancel" }, false);
  await openAs(page, "demo", "/");
  await expect(row(page, orderId)).toContainText("Working");
  await view(page, /^Problems/);
  await expect(row(page, orderId)).toHaveCount(0);
  await page.goto(`/trades?order=${orderId}`);
  await expect(tradeRows(page, orderId)).toContainText("Never booked in the ETRM");
});
