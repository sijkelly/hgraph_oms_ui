import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { chooseTenor, COUNTERPARTY, fillTicket, GAS_ORDER, getJson, openAs, ORDER_FORM } from "./helpers";

interface Entered {
  instrument: string;
  delivery_period: string;
  quantity: string;
  price: string;
  portfolio: string;
  months: { month: string; quantity: string }[];
}

const tenor = (page: Page) => page.getByLabel("Tenor", { exact: true });
const LOTS = { ...GAS_ORDER, quantity: "10", unit: "lots" };

async function submit(page: Page, request: APIRequestContext): Promise<Entered> {
  await page.getByRole("button", { name: "Submit Order" }).click();
  const message = page.getByRole("status").filter({ hasText: "submitted" });
  await expect(message).toContainText(/ORD-\w+/);
  return getJson<Entered>(request, `/api/v1/orders/${/ORD-\w+/.exec(await message.innerText())![0]}`);
}

test("submitting an unfinished order says what is missing, and then goes through", async ({ page, request }) => {
  await openAs(page, "sales1", ORDER_FORM);
  await fillTicket(page, { ...LOTS, quantity: "", price: "" });
  await expect(page.getByText("Still needed: quantity and price.")).toBeVisible();
  await page.getByRole("button", { name: "Submit Order" }).click();
  await expect(page.getByRole("alert")).toHaveText("Still needed: quantity and price.");
  await expect(page.getByLabel("Quantity")).toHaveClass(/ring-red-500/);
  await page.getByLabel("Quantity").fill("10");
  await expect(page.getByLabel("Quantity")).not.toHaveClass(/ring-red-500/);
  await page.getByLabel("Price", { exact: true }).fill("3.45");
  expect(await submit(page, request)).toMatchObject({ quantity: "10", price: "3.45", portfolio: "GAS-TRADING" });
});

test("asking for a price does not need one, and says what it does need", async ({ page }) => {
  await openAs(page, "sales1", ORDER_FORM);
  await fillTicket(page, { ...LOTS, quantity: "", price: "" });
  const ask = page.getByRole("region", { name: "Ask for a price" });
  await ask.getByRole("button").click();
  await expect(ask).toContainText("To ask for a price, fill in the quantity.");
  await page.getByLabel("Quantity").fill("10");
  await ask.getByRole("button").click();
  await expect(ask.getByRole("status")).toContainText(/PRQ-\w+/);
});

test("the instrument is the kind of deal, and narrows the products", async ({ page, request }) => {
  await openAs(page, "admin", ORDER_FORM);
  const instrument = page.getByLabel("Instrument");
  await expect(instrument.getByRole("option")).toHaveText(["Select...", "Swap", "Basis swap", "Future", "Option", "Physical"]);
  await fillTicket(page, LOTS);
  await expect(instrument).toHaveValue("swap");

  // The only future, on the same index
  await instrument.selectOption("Future");
  await expect(page.getByLabel("Product")).toHaveValue("Henry Hub Future");
  await expect(page.getByLabel("Unit")).toHaveValue("lots");
  await expect(page.getByLabel("Price", { exact: true })).toHaveValue("3.45");

  await instrument.selectOption("Basis swap");
  await expect(page.getByLabel("Product").getByRole("option")).toHaveText(["Select...", "Waha Basis"]);
  await expect(page.getByText(/differential to NATURAL GAS-HENRY HUB-NYMEX/)).toBeVisible();
  await expect(page.getByLabel(/^Differential/)).toHaveValue(""); // 3.45 was a price, not a differential
  await page.getByLabel(/^Differential/).fill("-0.45");
  expect(await submit(page, request)).toMatchObject({ instrument: "Waha Basis", price: "-0.45" });
  await expect(instrument).toHaveValue("");
});

test("a strip goes from its first month to its last", async ({ page, request }) => {
  await openAs(page, "admin", ORDER_FORM);
  await fillTicket(page, LOTS);
  await tenor(page).selectOption("Strip (start to end month)");
  await expect(page.getByLabel("Tenor start month")).toHaveValue("2028-01"); // carried over
  await page.getByLabel("Tenor start month").selectOption({ label: "Feb 2028" });
  await expect(page.getByText("The end is before the start.")).toBeVisible();
  await page.getByLabel("Tenor end month").selectOption({ label: "Nov 2028" });
  await expect(page.getByText("1 Feb 2028 to 30 Nov 2028")).toBeVisible();
  expect(await submit(page, request)).toMatchObject({ delivery_period: "Feb 2028 to Nov 2028", months: [] });
});

test("a tenor can be a calendar year or any dates", async ({ page, request }) => {
  await openAs(page, "admin", ORDER_FORM);
  await fillTicket(page, LOTS);
  await tenor(page).selectOption("Calendar year");
  await page.getByLabel("Tenor year").selectOption("Cal 2029");
  await expect(page.getByText("1 Jan 2029 to 31 Dec 2029")).toBeVisible();
  await tenor(page).selectOption("Custom dates");
  await page.getByLabel("Tenor start date").fill("2028-02-12");
  await page.getByLabel("Tenor end date").fill("2028-11-14");
  await expect(page.getByText("12 Feb 2028 to 14 Nov 2028")).toBeVisible();
  await expect(page.getByText(/count by their days/)).toBeVisible();
  await expect(page.getByLabel("Volume varies by month")).toHaveCount(0);
  expect((await submit(page, request)).delivery_period).toBe("12 Feb 2028 to 14 Nov 2028");
});

test("several months can be picked, with or without a gap", async ({ page, request }) => {
  await openAs(page, "admin", ORDER_FORM);
  await fillTicket(page, LOTS);
  await tenor(page).selectOption("Pick several months");
  const month = (name: string) => page.getByRole("button", { name, exact: true });
  await month("Feb 2028").click();
  await expect(page.getByText("1 Jan 2028 to 29 Feb 2028")).toBeVisible();
  await expect(page.getByLabel("Quantity")).toHaveValue("10");
  await month("Apr 2028").click();
  await expect(page.getByText("1 Jan 2028 to 30 Apr 2028, without Mar 2028")).toBeVisible();
  await expect(page.getByLabel("Volume for Mar 28")).toHaveValue("0");
  await expect(page.getByLabel("Volume for Apr 28")).toHaveValue("10");
  await month("Mar 2028").click(); // no gap any more: one volume again
  await expect(page.getByLabel("Quantity")).toHaveValue("10");
  await month("Mar 2028").click();
  await page.getByLabel("Same in every month").fill("20");
  const entered = await submit(page, request);
  expect(entered.delivery_period).toBe("Jan 2028 to Apr 2028");
  expect(entered.months.map(({ quantity }) => quantity)).toEqual(["20", "20", "0", "20"]);
});

test("a pasted chat fills in the instrument, product and tenor", async ({ page, request }) => {
  await openAs(page, "sales1", ORDER_FORM);
  async function paste(text: string) {
    await page.getByRole("button", { name: "Paste Chat" }).click();
    await page.getByRole("textbox").fill(text);
    await page.getByRole("button", { name: "Parse Order" }).click();
  }
  await paste(`[09:15] J. Doe (${COUNTERPARTY}): we'd like to buy 10 lots of HH swap, 12th Feb 28 to 14th Nov 28 at 3.45 please, book GAS-1`);
  await expect(page.getByLabel("Instrument")).toHaveValue("swap");
  await expect(tenor(page)).toHaveValue("dates");
  await expect(page.getByLabel("Tenor end date")).toHaveValue("2028-11-14");
  await expect(page.getByLabel("Portfolio")).toHaveValue("GAS-1");

  await paste(`sell 10 lots Waha basis swap Feb28 to Nov28 at -0.45 to ${COUNTERPARTY}`);
  await expect(page.getByLabel("Instrument")).toHaveValue("basis_swap");
  await expect(tenor(page)).toHaveValue("strip");
  await expect(page.getByLabel("Tenor end month")).toHaveValue("2028-11");
  expect(await submit(page, request)).toMatchObject({ instrument: "Waha Basis", delivery_period: "Feb 2028 to Nov 2028" });
});

test("clearing the form forgets a tenor that was half chosen", async ({ page }) => {
  await openAs(page, "admin", ORDER_FORM);
  await chooseTenor(page, "January 2028");
  await tenor(page).selectOption("Strip (start to end month)");
  await page.getByRole("button", { name: "Clear" }).click();
  await expect(tenor(page)).toHaveValue("month");
  await expect(page.getByLabel("Tenor month")).toHaveValue("");
});
