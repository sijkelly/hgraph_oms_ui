import { expect, test } from "@playwright/test";
import {
  detail,
  enterOrder,
  expectStatus,
  fillTicket,
  GAS_ORDER,
  getJson,
  ORDER_FORM,
  openAs,
  openTrades,
  row,
  switchTo,
  tradeRows,
  workingOrder,
} from "./helpers";

test("an order goes from entry to booked trades", async ({ page }) => {
  await openAs(page, "admin", ORDER_FORM);
  const id = await enterOrder(page, GAS_ORDER);
  await expect(page.getByLabel("Instrument")).toHaveValue("");
  await expectStatus(page, id, "To accept");
  await switchTo(page, "demo"); // whoever entered it cannot fill it

  await row(page, id).click();
  await detail(page).getByRole("button", { name: "Accept Order" }).click();
  await expectStatus(page, id, "Working");

  await detail(page).getByLabel("Filled quantity").fill("4000");
  await detail(page).getByLabel("Fill price").fill("3.40");
  await detail(page).getByRole("button", { name: "Record Fill" }).click();
  await expectStatus(page, id, "Part filled");

  // The form now offers what is left, at the order's price
  await expect(detail(page).getByLabel("Filled quantity")).toHaveValue("6000");
  await expect(detail(page).getByLabel("Fill price")).toHaveValue("3.45");
  await detail(page).getByRole("button", { name: "Record Fill" }).click();
  await expect(detail(page).getByRole("button", { name: "Record Fill" })).toHaveCount(0);
  await expect(detail(page)).toContainText("Done so far10,000 at 3.43");
  await expect(detail(page).getByRole("listitem").filter({ hasText: "Booked" })).toHaveCount(2);

  await openTrades(page);
  const trades = tradeRows(page, id);
  await expect(trades).toHaveCount(2);
  await expect(trades.first()).toContainText("6000 MMBtu"); // latest first
  for (const trade of await trades.all()) {
    await expect(trade).toContainText("Booked");
    await expect(trade).toContainText("Henry Hub Natural Gas");
  }
});

test("an order over the credit limit is shown as refused, and stays in the form", async ({ page }) => {
  await openAs(page, "demo", ORDER_FORM);
  await fillTicket(page, { ...GAS_ORDER, quantity: "100000000" });
  await page.getByRole("button", { name: "Submit Order" }).click();

  await expect(page.getByRole("alert")).toContainText(/Order not submitted: .*credit/i);
  await expect(page.getByText(/ORD-\w+ submitted/)).toHaveCount(0);
  await expect(page.getByLabel("Quantity")).toHaveValue("100000000");
  await expect(page.getByRole("row").filter({ hasText: "100,000,000 MMBtu" })).toContainText("Rejected");
});

test("a fill the API refuses shows why, and can be corrected", async ({ page }) => {
  const id = await workingOrder(page, GAS_ORDER);

  await detail(page).getByLabel("Filled quantity").fill("10001");
  await detail(page).getByRole("button", { name: "Record Fill" }).click();
  await expect(page.getByRole("alert")).toContainText("exceeds remaining quantity");

  await detail(page).getByLabel("Filled quantity").fill("10000");
  await detail(page).getByRole("button", { name: "Record Fill" }).click();
  await expectStatus(page, id, "Filled");
});

test("trying again after a lost answer does not record a fill twice", async ({ page, request }) => {
  const id = await workingOrder(page, GAS_ORDER);

  // The API records the first fill, but its answer never reaches the browser
  await page.route("**/fills", async (route) => {
    await route.fetch();
    await route.abort();
  }, { times: 1 });
  await detail(page).getByLabel("Filled quantity").fill("4000");
  await detail(page).getByRole("button", { name: "Record Fill" }).click();
  await expect(page.getByRole("alert")).toContainText("Check whether the change was made");

  await detail(page).getByRole("button", { name: "Record Fill" }).click();
  await expect(detail(page).getByRole("status")).toContainText("not recorded again");
  await expect(detail(page).getByLabel("Filled quantity")).toHaveValue("6000");
  const order = await getJson<{ filled_quantity: string }>(request, `/api/v1/orders/${id}`);
  expect(order.filled_quantity).toBe("4000");
});

test("an open order can be amended, then cancelled after a part fill", async ({ page }) => {
  await openAs(page, "admin", ORDER_FORM);
  const id = await enterOrder(page, GAS_ORDER);
  await row(page, id).click();
  await detail(page).getByRole("button", { name: "Amend" }).click();
  await detail(page).getByLabel("New quantity").fill("12000");
  await detail(page).getByLabel("New price").fill("3.5");
  await detail(page).getByRole("button", { name: "Save Amendment" }).click();
  await expect(row(page, id)).toContainText("12,000 MMBtu");
  await expect(row(page, id)).toContainText("3.5");

  await switchTo(page, "demo"); // whoever amended it cannot fill it either
  await row(page, id).click();
  await detail(page).getByRole("button", { name: "Accept Order" }).click();
  await expectStatus(page, id, "Working");
  await detail(page).getByLabel("Filled quantity").fill("2000");
  await detail(page).getByRole("button", { name: "Record Fill" }).click();
  await expectStatus(page, id, "Part filled");
  await detail(page).getByRole("button", { name: "Cancel Order" }).click();
  await expectStatus(page, id, "Cancelled");
});

test("a market order can be entered and filled at a price", async ({ page }) => {
  const id = await workingOrder(page, { ...GAS_ORDER, order_type: "Market", price: "" });
  await expect(detail(page).getByRole("button", { name: "Record Fill" })).toBeDisabled();
  await detail(page).getByLabel("Fill price").fill("3.41");
  await detail(page).getByRole("button", { name: "Record Fill" }).click();
  await expectStatus(page, id, "Filled");
});

test("a trade that cannot be booked is shown as failed, with the reason", async ({ page }) => {
  const id = await workingOrder(page, { ...GAS_ORDER, delivery_period: "next winter" });
  await detail(page).getByRole("button", { name: "Record Fill" }).click();
  await expect(detail(page)).toContainText("is not understood");

  await page.getByRole("link", { name: "Trades", exact: true }).click();
  await page.getByRole("button", { name: /Failed to book/ }).click();
  await expect(tradeRows(page, id)).toContainText("Failed");
  await page.getByRole("button", { name: /^Booked/ }).click();
  await expect(tradeRows(page, id)).toHaveCount(0);
});

test("a user without permission to trade is not offered the buttons", async ({ page }) => {
  await openAs(page, "admin", ORDER_FORM);
  const id = await enterOrder(page, GAS_ORDER);
  await switchTo(page, "sales1");
  await page.getByLabel("Only drafts and orders I entered").uncheck();
  await row(page, id).click();
  await expect(detail(page)).toContainText("Waiting for a trader to accept it");
  await expect(detail(page).getByRole("button", { name: "Accept Order" })).toHaveCount(0);
  await expect(detail(page).getByRole("button", { name: "Cancel Order" })).toHaveCount(0);
});

test("the parser's warnings are shown, and nothing is kept from an earlier order", async ({ page }) => {
  // A stand-in for the parser: the real one calls an AI model, which may cost money
  await page.route("**/parse-nlp", (route) =>
    route.fulfill({
      json: {
        instrument: { value: "WTI Crude Oil", confidence: 0.9 },
        side: { value: "Sell", confidence: 0.95 },
        quantity: { value: "5000", confidence: 0.9 },
        unit: { value: "bbl", confidence: 0.9 },
        order_type: { value: "Limit", confidence: 0.6 },
        notes: null,
        warnings: ["A Limit order needs a price"],
        raw_text: "sell 5000 bbl wti",
      },
    }),
  );
  await openAs(page, "demo", ORDER_FORM);
  await fillTicket(page, GAS_ORDER);
  await page.getByRole("button", { name: "Paste Chat" }).click();
  await page.getByRole("textbox").fill("sell 5000 bbl wti");
  await page.getByRole("button", { name: "Parse Order" }).click();

  await expect(page.getByText("A Limit order needs a price")).toBeVisible();
  await expect(page.getByLabel("Unit")).toHaveValue("bbl");
  await expect(page.getByLabel("Counterparty")).toHaveValue("");
});

test("whoever entered an order is not offered the fill form", async ({ page }) => {
  await openAs(page, "demo", ORDER_FORM);
  const id = await enterOrder(page, GAS_ORDER);
  await row(page, id).click();
  await detail(page).getByRole("button", { name: "Accept Order" }).click();
  await expectStatus(page, id, "Working");
  await expect(detail(page)).toContainText("someone else must record its fills");
  await expect(detail(page).getByRole("button", { name: "Record Fill" })).toHaveCount(0);
});

test("credit approvals are not offered where they are switched off", async ({ page }) => {
  await openAs(page, "demo", ORDER_FORM);
  await expect(page.getByRole("link", { name: "Trades", exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Credit Approvals" })).toHaveCount(0);
});

test("a typed order is read only when asked, and with no AI set up the reason is shown", async ({ page }) => {
  let readings = 0;
  await page.route("**/parse-nlp", (route) => {
    readings += 1;
    return route.fulfill({ status: 503, json: { detail: "Reading orders with AI is not set up" } });
  });
  await openAs(page, "demo", ORDER_FORM);
  await page.getByRole("button", { name: "Natural Language" }).click();
  await page.getByRole("textbox").fill("buy 10,000 MMBtu Henry Hub");
  await page.waitForTimeout(1500); // it used to send the text after a pause in typing
  expect(readings).toBe(0);

  await page.getByRole("textbox").press("Enter");
  await expect(page.getByText("Reading orders with AI is not set up")).toBeVisible();
  await expect(page.getByRole("textbox")).toHaveValue("buy 10,000 MMBtu Henry Hub");
  expect(readings).toBe(1);
});

test("F2 opens the order form from any page, and old links lead to the desk", async ({ page }) => {
  await openAs(page, "demo", "/trades");
  await expect(page.getByRole("heading", { name: "Trades" })).toBeVisible();
  await page.keyboard.press("F2");
  await page.getByLabel("Instrument").fill("Henry Hub Natural Gas");
  await page.keyboard.press("F2"); // the form is open already, and keeps what was typed
  await expect(page.getByLabel("Instrument")).toHaveValue("Henry Hub Natural Gas");
  await page.getByRole("button", { name: "Close order form" }).click();
  await expect(page.getByLabel("Instrument")).toHaveCount(0);

  for (const path of ["/orders", "/proposals"]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { name: "Trading desk" })).toBeVisible();
  }
  await expect(page.getByRole("link", { name: /^(Orders|Proposals)/ })).toHaveCount(0);
});
