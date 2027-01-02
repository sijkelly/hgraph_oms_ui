import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { chooseTenor, detail, enterOrder, expectStatus, fillTicket, GAS_ORDER, getJson, openAs, openTrades, ORDER_FORM, row, switchTo, tradeRows } from "./helpers";

interface EnteredOrder {
  quantity: string;
  price: string;
  option_type: string;
  strike: string;
  months: { month: string; quantity: string; price: string }[];
}

const read = (request: APIRequestContext, id: string) => getJson<EnteredOrder>(request, `/api/v1/orders/${id}`);
const months = (page: Page) => detail(page).getByRole("table", { name: "Months" });

const CALL = { ...GAS_ORDER, instrument: "WTI Average Option", quantity: "3000", unit: "bbl", price: "2.5" };

/** Type a strip of oil over a quarter with a volume, and perhaps a price, for each month. */
async function fillStrip(page: Page, volumes: string[], prices: string[] = []) {
  const terms = { ...GAS_ORDER, instrument: "WTI Crude Oil", quantity: "", unit: "bbl/month", price: "70" };
  await fillTicket(page, { ...terms, delivery_period: "Q1 2028", price: prices.length > 0 ? "" : terms.price });
  await page.getByLabel("Volume varies by month").check();
  for (const [i, month] of ["Jan 28", "Feb 28", "Mar 28"].entries()) {
    await page.getByLabel(`Volume for ${month}`).fill(volumes[i]);
    if (prices[i]) await page.getByLabel(`Price for ${month}`).fill(prices[i]);
  }
}

async function submit(page: Page): Promise<string> {
  await page.getByRole("button", { name: "Submit Order" }).click();
  const message = page.getByRole("status").filter({ hasText: "submitted" });
  await expect(message).toContainText(/Order ORD-\w+ submitted/);
  return /ORD-\w+/.exec(await message.innerText())![0];
}

test("an option is entered with its strike, which the trader sees before accepting it", async ({ page, request }) => {
  await openAs(page, "admin", ORDER_FORM);
  await expect(page.getByLabel("Strike")).toHaveCount(0);
  await page.getByLabel("Product").selectOption(CALL.instrument);
  await page.getByLabel("Call or put").selectOption("Call");
  await page.getByLabel("Strike").fill("80");
  await page.getByLabel("Premium").fill(CALL.price);
  const id = await enterOrder(page, { ...CALL, price: "" });
  expect(await read(request, id)).toMatchObject({ option_type: "Call", strike: "80", price: "2.5", months: [] });

  await switchTo(page, "demo");
  await expect(row(page, id)).toContainText("Call, strike 80");
  await row(page, id).click();
  await expect(detail(page)).toContainText("Call, strike 80");
  await expect(detail(page)).toContainText("Premium limit");
  await detail(page).getByRole("button", { name: "Accept Order" }).click();
  await expectStatus(page, id, "Working");
  await detail(page).getByLabel("Fill premium").fill("2.4");
  await detail(page).getByRole("button", { name: "Record Fill" }).click();
  await expectStatus(page, id, "Filled");

  const position = page.getByRole("region", { name: "Position in lots" });
  await expect(position.getByRole("row", { name: /^WTI Average Option, Call 80/ })).toContainText("+3");
  await openTrades(page);
  await expect(tradeRows(page, id)).toContainText("Call, strike 80");
});

test("changing the product away from an option takes its strike with it", async ({ page, request }) => {
  await openAs(page, "admin", ORDER_FORM);
  await page.getByLabel("Product").selectOption(CALL.instrument);
  await page.getByLabel("Call or put").selectOption("Put");
  await page.getByLabel("Strike").fill("80");
  await page.getByLabel("Instrument").selectOption("Swap");
  await expect(page.getByLabel("Product")).toHaveValue("WTI Crude Oil"); // the swap on the same index
  const id = await enterOrder(page, GAS_ORDER);
  expect(await read(request, id)).toMatchObject({ option_type: "", strike: "" });
});

test("a strip has a volume for each month, at one price", async ({ page, request }) => {
  await openAs(page, "admin", ORDER_FORM);
  await fillStrip(page, ["1000", "2000", "3000"]);
  const id = await submit(page);
  expect((await read(request, id)).months).toEqual([
    { month: "2028-01", quantity: "1000", price: "" },
    { month: "2028-02", quantity: "2000", price: "" },
    { month: "2028-03", quantity: "3000", price: "" },
  ]);

  await switchTo(page, "demo");
  await expect(row(page, id)).toContainText("Varies by month");
  await row(page, id).click();
  await expect(detail(page)).toContainText("on average");
  await expect(months(page).getByRole("row", { name: /^Feb 28/ })).toContainText("2,000");
  await expect(months(page).getByRole("columnheader")).toHaveText(["Month", "bbl/month"]);

  // Its volumes cannot be amended, so only the price is offered
  await switchTo(page, "admin");
  await row(page, id).click();
  await detail(page).getByRole("button", { name: "Amend" }).click();
  await expect(detail(page).getByLabel("New price")).toBeVisible();
  await expect(detail(page).getByLabel(/New quantity/)).toHaveCount(0);
});

test("a strip with a price for each month is filled at those prices", async ({ page, request }) => {
  await openAs(page, "admin", ORDER_FORM);
  await fillStrip(page, ["1000", "2000", "3000"], ["70", "71", "72"]);
  await expect(page.getByLabel("Price", { exact: true })).toBeDisabled();
  const id = await submit(page);
  expect((await read(request, id)).months.map((month) => month.price)).toEqual(["70", "71", "72"]);
  await row(page, id).click();
  await expect(detail(page).getByRole("button", { name: "Amend" })).toHaveCount(0);

  await switchTo(page, "demo");
  await row(page, id).click();
  await expect(months(page).getByRole("row", { name: /^Mar 28/ })).toContainText("72");
  await detail(page).getByRole("button", { name: "Accept Order" }).click();
  await expect(detail(page)).toContainText("at each month's own price (71.3333 on average)");
  await expect(detail(page).getByLabel("Fill price")).toHaveCount(0);
  await detail(page).getByRole("button", { name: "Record Fill" }).click();
  await expectStatus(page, id, "Filled");
  await openTrades(page);
  await tradeRows(page, id).getByRole("button", { name: "Correct" }).click();
  await expect(page.getByLabel("Corrected portfolio")).toBeVisible();
  await expect(page.getByLabel("Corrected price")).toHaveCount(0);
});

test("a shorter period drops its extra months, and a single month cannot vary", async ({ page }) => {
  await openAs(page, "admin", ORDER_FORM);
  await fillStrip(page, ["1000", "2000", "3000"]);
  await page.getByLabel("Price for Jan 28").fill("70");
  await page.getByLabel("Order Type").selectOption("Market");
  await expect(page.getByLabel(/^Price for/)).toHaveCount(0);
  await page.getByLabel("Order Type").selectOption("Limit");
  await expect(page.getByLabel("Price for Jan 28")).toHaveValue(""); // not sent while it was out of sight
  await chooseTenor(page, "Q2 2028");
  await expect(page.getByLabel(/^Volume for/)).toHaveCount(3);
  await expect(page.getByLabel("Volume for Apr 28")).toBeVisible();
  await chooseTenor(page, "April 2028");
  await expect(page.getByLabel(/^Volume for/)).toHaveCount(0);
  await expect(page.getByLabel("Volume varies by month")).toHaveCount(0);

  // An exchange's contract is one month in whole lots
  await page.getByLabel("Instrument").selectOption("Option");
  await page.getByLabel("Product").selectOption("Henry Hub Option");
  await expect(page.getByLabel("Tenor", { exact: true }).getByRole("option")).toHaveText(["Single month"]);
  await expect(page.getByLabel("Volume varies by month")).toHaveCount(0);
});

test("Sales sees the credit a strip would take before entering it", async ({ page }) => {
  await openAs(page, "sales1", ORDER_FORM);
  await fillStrip(page, ["1000", "2000", "3000"], ["70", "71", "72"]);
  // 70,000 + 142,000 + 216,000
  await expect(page.getByRole("region", { name: "Customer credit" })).toContainText("This order is worth$428,000");
});

test("Sales asks for a price on a strip and on an option, and orders at the answer", async ({ page, request }) => {
  async function ask(): Promise<string> {
    const form = page.getByRole("region", { name: "Ask for a price" });
    await form.getByRole("button", { name: "Ask for a Price" }).click();
    await expect(form.getByRole("status")).toContainText(/PRQ-\w+/);
    return /PRQ-\w+/.exec(await form.getByRole("status").innerText())![0];
  }
  await openAs(page, "sales1", ORDER_FORM);
  await fillStrip(page, ["1000", "2000", "3000"]);
  const strip = await ask();
  await page.goto(ORDER_FORM);
  await page.getByLabel("Product").selectOption(CALL.instrument);
  await page.getByLabel("Call or put").selectOption("Put");
  await page.getByLabel("Strike").fill("60");
  await fillTicket(page, { ...CALL, price: "" });
  const option = await ask();

  await switchTo(page, "demo");
  await row(page, strip).click();
  await expect(months(page).getByRole("row", { name: /^Mar 28/ })).toContainText("3,000");
  await expect(detail(page)).toContainText("Your price is for every month");
  await detail(page).getByLabel("Your price").fill("71");
  await detail(page).getByRole("button", { name: "Send Price" }).click();
  await expectStatus(page, strip, "Priced");
  await row(page, option).click();
  await expect(detail(page)).toContainText("Put, strike 60");
  await detail(page).getByLabel("Your premium").fill("1.9");
  await detail(page).getByRole("button", { name: "Send Price" }).click();
  await expectStatus(page, option, "Priced");

  await switchTo(page, "sales1");
  for (const [id, expected] of [
    [strip, { price: "71", option_type: "", strike: "" }],
    [option, { price: "1.9", option_type: "Put", strike: "60", months: [] }],
  ] as const) {
    await row(page, id).click();
    await detail(page).getByRole("button", { name: `Buy at ${expected.price}` }).click();
    await expect
      .poll(async () => (await getJson<{ order_id: string }>(request, `/api/v1/price-requests/${id}`)).order_id)
      .toMatch(/^ORD-/);
    const { order_id } = await getJson<{ order_id: string }>(request, `/api/v1/price-requests/${id}`);
    const order = await read(request, order_id);
    expect(order).toMatchObject(expected);
    if (id === strip) expect(order.months.map((month) => month.quantity)).toEqual(["1000", "2000", "3000"]);
  }
});

test("a typed option and strip are shown in the form for review", async ({ page }) => {
  // A stand-in for the parser, so the answer does not depend on how it reads the text
  const field = (value: string) => ({ value, confidence: 0.9 });
  const answers = [
    { instrument: field("WTI Average Option"), option_type: field("Put"), strike: field("60"), months: [] },
    {
      instrument: field("WTI Crude Oil"),
      delivery_period: field("Q1 2028"),
      months: ["2028-01", "2028-02", "2028-03"].map((month) => ({ month, quantity: "4000", price: "" })),
    },
  ];
  await page.route("**/parse-nlp", (route) => route.fulfill({ json: { warnings: [], raw_text: "", ...answers.shift() } }));
  async function parse() {
    await page.getByRole("button", { name: "Paste Chat" }).click();
    await page.getByRole("textbox").fill("an order");
    await page.getByRole("button", { name: "Parse Order" }).click();
  }
  await openAs(page, "admin", ORDER_FORM);
  await parse();
  await expect(page.getByLabel("Call or put")).toHaveValue("Put");
  await expect(page.getByLabel("Strike")).toHaveValue("60");
  await parse();
  await expect(page.getByLabel("Strike")).toHaveCount(0);
  await expect(page.getByLabel("Volume for Mar 28")).toHaveValue("4000");
});

test("a physical deal shows where it is delivered, and an index-priced one its differential", async ({ page, request }) => {
  await openAs(page, "admin", ORDER_FORM);
  const fixed = await enterOrder(page, { ...GAS_ORDER, instrument: "Henry Hub Physical" });
  await page.goto(ORDER_FORM);
  await page.getByLabel("Product").selectOption("Henry Hub Physical Index");
  await expect(page.getByText("Physical, delivered at Henry Hub, Firm")).toBeVisible();
  await page.getByLabel(/^Differential to index/).fill("-0.05");
  const index = await enterOrder(page, { ...GAS_ORDER, instrument: "Henry Hub Physical Index", price: "" });
  expect(await read(request, index)).toMatchObject({ price: "-0.05" });

  await switchTo(page, "demo");
  await row(page, fixed).click();
  await expect(detail(page)).toContainText("Physical, delivered at Henry Hub, Firm");
  await expect(detail(page)).toContainText("Limit3.45");
  await expect(row(page, index)).toContainText("index -0.05");
  await row(page, index).click();
  await expect(detail(page)).toContainText("Limitindex -0.05");
  await detail(page).getByRole("button", { name: "Accept Order" }).click();
  await expect(detail(page).getByLabel("Fill differential")).toHaveValue("-0.05");
  await detail(page).getByLabel("Fill differential").fill("-0.06");
  await detail(page).getByRole("button", { name: "Record Fill" }).click();
  await expectStatus(page, index, "Filled");
  await expect(detail(page).getByRole("list", { name: "Fills" })).toContainText("10,000 at index -0.06");
  await openTrades(page);
  await expect(tradeRows(page, index)).toContainText("index -0.06");
});

test("a trader answers with a differential, and Sales orders at it", async ({ page }) => {
  await openAs(page, "sales1", ORDER_FORM);
  await fillTicket(page, { ...GAS_ORDER, instrument: "Henry Hub Physical Index", price: "" });
  const form = page.getByRole("region", { name: "Ask for a price" });
  await form.getByRole("button", { name: "Ask for a Price" }).click();
  await expect(form.getByRole("status")).toContainText(/PRQ-\w+/);
  const id = /PRQ-\w+/.exec(await form.getByRole("status").innerText())![0];
  await switchTo(page, "demo");
  await row(page, id).click();
  await detail(page).getByLabel("Your differential").fill("0");
  await detail(page).getByRole("button", { name: "Send Price" }).click();
  await expectStatus(page, id, "Priced");
  await switchTo(page, "sales1");
  await row(page, id).click();
  await detail(page).getByRole("button", { name: "Buy at index +0" }).click();
  await expect(detail(page).getByRole("status")).toContainText(/ORD-\w+/);
});

test("an exchange contract that is not held to credit says so", async ({ page }) => {
  // A stand-in for the API's answer
  await page.route("**/credit/check?*", (route) =>
    route.fulfill({
      json: {
        counterparty: "E2ECO", currency: "USD", limit: null, used: null, order_value: 34500, left: null, problem: "",
        checked: false,
      },
    }),
  );
  await openAs(page, "sales1", ORDER_FORM);
  await fillTicket(page, GAS_ORDER);
  const credit = page.getByRole("region", { name: "Customer credit" });
  await expect(credit).toContainText("Credit does not apply");
  await expect(credit).not.toContainText("$");
});
