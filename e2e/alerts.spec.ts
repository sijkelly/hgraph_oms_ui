/// <reference lib="dom" />
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { detail, GAS_ORDER, openAs, ORDER_FORM, propose } from "./helpers";

const alerts = (page: Page) => page.getByRole("log", { name: "Alerts" });
const NEWS = { timeout: 12_000 }; // the desk is refreshed every 5 seconds

async function call(request: APIRequestContext, user: string, method: "post" | "patch", path: string, data: object) {
  const response = await request[method](`/api/v1/${path}`, { headers: { "X-User-Id": user }, data });
  expect(response.ok()).toBe(true);
  return (await response.json()) as { order_id: string; request_id: string };
}

/** Count the notes played and keep the pop-ups shown, as a test can neither hear nor see them. */
async function listen(page: Page, isInFront = true) {
  await page.addInitScript((isInFront) => {
    const seen = { notes: 0, popUps: [] as string[] };
    Object.assign(window, { seen });
    const start = OscillatorNode.prototype.start;
    OscillatorNode.prototype.start = function (when) {
      seen.notes += 1;
      start.call(this, when);
    };
    class FakeNotification {
      static permission = "default";
      static requestPermission() {
        FakeNotification.permission = "granted";
        return Promise.resolve("granted");
      }
      onclick: (() => void) | null = null;
      constructor(title: string, options: { body: string }) {
        seen.popUps.push(`${title}: ${options.body}`);
        Object.assign(window, { lastPopUp: this });
      }
      close() {}
    }
    Object.assign(window, { Notification: FakeNotification });
    if (!isInFront) document.hasFocus = () => false;
  }, isInFront);
}

const heard = (page: Page) =>
  page.evaluate(() => (window as unknown as { seen: { notes: number; popUps: string[] } }).seen);

test("a trader is alerted to a new order, and opens it from any page", async ({ page, request }) => {
  await listen(page);
  const waiting = await call(request, "sales1", "post", "orders", { ...GAS_ORDER, quantity: "12101" });
  await openAs(page, "demo", "/trades");
  await expect(page.getByRole("link", { name: "Desk" })).toBeVisible();
  await page.waitForTimeout(1_500); // for the first answers: what is there already is not news
  const { order_id } = await call(request, "sales1", "post", "orders", { ...GAS_ORDER, quantity: "12102" });

  await expect(alerts(page)).toContainText("Buy 12,102 MMBtu", NEWS);
  await expect(alerts(page)).toContainText("To accept");
  await expect(alerts(page)).not.toContainText("12,101");
  expect(await heard(page)).toEqual({ notes: 2, popUps: [] });

  await alerts(page).getByRole("button", { name: /12,102/ }).click();
  await expect(detail(page)).toContainText(order_id);
  await expect(alerts(page)).not.toContainText("12,102");
  expect(waiting.order_id).not.toBe(order_id);
});

test("Sales is alerted to each price, and to a refusal, without losing the order being typed", async ({ page, request }) => {
  await listen(page);
  const terms = Object.fromEntries(Object.entries(GAS_ORDER).filter(([key]) => !["price", "order_type"].includes(key)));
  const { request_id } = await call(request, "sales1", "post", "price-requests", { ...terms, quantity: "12201" });
  const declined = await call(request, "sales1", "post", "price-requests", { ...terms, quantity: "12202" });
  await openAs(page, "sales1", ORDER_FORM);
  await page.getByLabel("Product").selectOption("WTI Crude Oil");
  await page.waitForTimeout(1_500);

  const quote = { price: "3.5", valid_minutes: 5 };
  await call(request, "demo", "post", `price-requests/${request_id}/quote`, quote);
  await expect(alerts(page)).toContainText("Price ready", NEWS);
  await alerts(page).getByRole("button", { name: `Dismiss Price ready ${request_id}` }).click();
  await expect(alerts(page)).not.toContainText("12,201");
  await call(request, "demo", "post", `price-requests/${request_id}/quote`, { ...quote, price: "3.6" });
  await expect(alerts(page)).toContainText("12,201", NEWS);

  await call(request, "demo", "post", `price-requests/${declined.request_id}/decline`, { reason: "No market" });
  await expect(alerts(page)).toContainText("Declined", NEWS);
  await alerts(page).getByRole("button", { name: /^Declined/ }).click();
  await expect(detail(page)).toContainText("No market");
  await expect(page.getByLabel("Product")).toHaveValue("WTI Crude Oil");
});

test("nobody is alerted to what they did themselves", async ({ page, request }) => {
  await openAs(page, "demo", "/");
  await expect(page.getByRole("region", { name: "Orders" })).toBeVisible();
  await page.waitForTimeout(1_500);
  await call(request, "demo", "post", "orders", { ...GAS_ORDER, quantity: "12301" });
  await expect(page.getByRole("region", { name: "Orders" })).toContainText("12,301", NEWS);
  await expect(alerts(page)).not.toContainText("12,301");
});

test("a draft handled by someone else stops alerting", async ({ page, request }) => {
  await openAs(page, "sales1", "/");
  await expect(page.getByRole("region", { name: "Orders" })).toBeVisible();
  await page.waitForTimeout(1_500);
  const draft = await propose(request, { quantity: "12401" });
  await expect(alerts(page)).toContainText("12,401", NEWS);
  await call(request, "admin", "post", `proposals/${draft}/dismiss`, {});
  await expect(alerts(page)).not.toContainText("12,401", NEWS);
});

test("with the desk behind another window, a pop-up leaves the customer out, and sound can be off", async ({ page, request }) => {
  await listen(page, false);
  await openAs(page, "demo", "/trades");
  await page.getByLabel("Alert sound").uncheck();
  await page.getByRole("button", { name: "Also alert me outside this window" }).click();
  await expect(page.getByRole("button", { name: "Also alert me outside this window" })).toHaveCount(0);
  await page.waitForTimeout(1_500);
  const { order_id } = await call(request, "sales1", "post", "orders", { ...GAS_ORDER, quantity: "12501" });
  await expect(alerts(page)).toContainText("12,501", NEWS);
  expect(await heard(page)).toEqual({
    notes: 0,
    popUps: ["To accept: Buy 12,501 MMBtu, Henry Hub Natural Gas, January 2028"],
  });
  await page.evaluate(() => (window as unknown as { lastPopUp: { onclick: () => void } }).lastPopUp.onclick());
  await expect(detail(page)).toContainText(order_id);
  await page.reload();
  await expect(page.getByLabel("Alert sound")).not.toBeChecked();
});
