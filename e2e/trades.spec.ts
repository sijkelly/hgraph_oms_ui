import { expect, test, type Page } from "@playwright/test";
import {
  detail,
  enterOrder,
  expectStatus,
  GAS_ORDER,
  openAs,
  openDesk,
  openTrades,
  ORDER_FORM,
  type OrderTerms,
  row,
  switchTo,
  tradeRows,
  unbookableOrder,
  workingOrder,
} from "./helpers";

/** Enter an order as admin and fill all of it as demo, who then has it picked on the desk. */
async function filledOrder(page: Page, terms: OrderTerms = GAS_ORDER): Promise<string> {
  const id = await workingOrder(page, terms);
  await detail(page).getByRole("button", { name: "Record Fill" }).click();
  await expectStatus(page, id, "Filled");
  return id;
}

test("a trade can be corrected, and its history shows who changed what and why", async ({ page }) => {
  const id = await filledOrder(page);
  await openTrades(page);
  await tradeRows(page, id).getByRole("button", { name: "Correct" }).click();
  const form = page.getByRole("form", { name: "Correct trade" });
  await expect(form.getByLabel("Corrected portfolio")).toHaveValue("GAS-TRADING");
  await form.getByLabel("Corrected quantity").fill("6000");
  await form.getByLabel("Corrected portfolio").fill("GAS-BOOK-2");
  await expect(form.getByRole("button", { name: "Save Correction" })).toBeDisabled(); // no reason yet
  await form.getByLabel("Reason").fill("Filled 6,000, not 10,000");
  await form.getByRole("button", { name: "Save Correction" }).click();

  // The order has room again, and can be filled again
  await expect(page.getByRole("status")).toContainText(`Order ${id} is open for 4000 MMBtu`);
  await expect(tradeRows(page, id)).toContainText("Version 2, corrected by demo: Filled 6,000, not 10,000");

  await page.getByRole("button", { name: "History" }).click();
  const versions = page.getByRole("table", { name: /History of/ }).getByRole("row");
  await expect(versions.nth(1)).toContainText("Filled");
  await expect(versions.nth(1)).toContainText("10000");
  await expect(versions.nth(1)).toContainText("GAS-TRADING");
  await expect(versions.nth(2)).toContainText("Corrected");
  await expect(versions.nth(2)).toContainText("6000");
  await expect(versions.nth(2)).toContainText("GAS-BOOK-2");

  await openDesk(page);
  await expectStatus(page, id, "Part filled");
  await row(page, id).click();
  await expect(detail(page).getByLabel("Filled quantity")).toHaveValue("4000");
});

test("cancelling a trade on the Trades page opens its order again", async ({ page }) => {
  const id = await filledOrder(page);
  await page.getByRole("link", { name: "Trades", exact: true }).click();
  await tradeRows(page, id).getByRole("button", { name: "Cancel trade" }).click();
  const form = page.getByRole("form", { name: "Cancel trade" });
  await expect(form).toContainText("open for these 10000 MMBtu again");
  await form.getByLabel("Reason").fill("Done twice");
  await form.getByRole("button", { name: "Confirm Cancellation" }).click();

  await expect(page.getByRole("status")).toContainText(`Order ${id} is open for 10000 MMBtu`);
  await expect(tradeRows(page, id)).toContainText("cancelled by demo: Done twice");
  await expect(tradeRows(page, id).getByRole("button", { name: "Correct" })).toHaveCount(0);
  await page.getByRole("button", { name: /^Booked/ }).click();
  await expect(tradeRows(page, id)).toHaveCount(0);
  await page.getByRole("button", { name: /^Cancelled/ }).click();
  await expect(tradeRows(page, id)).toHaveCount(1);

  await openDesk(page);
  await expectStatus(page, id, "Working");
  await row(page, id).click();
  await detail(page).getByRole("button", { name: "Record Fill" }).click();
  await expectStatus(page, id, "Filled");
  await openTrades(page);
  await expect(tradeRows(page, id)).toHaveCount(2);
});

test("a correction the API refuses shows why, and keeps what was typed", async ({ page }) => {
  await filledOrder(page);
  await openTrades(page);
  await page.getByRole("button", { name: "Correct" }).click();
  const form = page.getByRole("form", { name: "Correct trade" });
  await form.getByLabel("Corrected quantity").fill("10001");
  await form.getByLabel("Reason").fill("Typing error");
  await form.getByRole("button", { name: "Save Correction" }).click();
  await expect(page.getByRole("alert")).toContainText("Trade not corrected: Quantity 10001 is more than");
  await expect(form.getByLabel("Corrected quantity")).toHaveValue("10001");
  await expect(form.getByLabel("Reason")).toHaveValue("Typing error");
});

test("a trade cancelled before it was booked is shown as not needed", async ({ page, request }) => {
  const id = await unbookableOrder(page, request);
  await detail(page).getByRole("button", { name: "Record Fill" }).click();
  await expectStatus(page, id, "Filled");
  await openTrades(page);
  await expect(tradeRows(page, id)).toContainText("Failed");
  await page.getByRole("button", { name: "Cancel trade" }).click();
  await page.getByLabel("Reason").fill("Wrong delivery period");
  await page.getByRole("button", { name: "Confirm Cancellation" }).click();
  await expect(tradeRows(page, id)).toContainText("Not needed");
});

test("whoever entered the order, or may not correct trades, is offered no buttons", async ({ page }) => {
  const id = await filledOrder(page);
  await openTrades(page);
  await expect(tradeRows(page, id).getByRole("button", { name: "Correct" })).toBeVisible();
  for (const user of ["admin", "sales1"]) {
    await page.getByRole("link", { name: "Trades", exact: true }).click();
    await switchTo(page, user);
    await expect(tradeRows(page, id)).toContainText("Booked");
    await expect(page.getByRole("link", { name: "Desk" })).toBeVisible();
    await page.waitForLoadState("networkidle"); // the buttons wait for the user's permissions
    await expect(tradeRows(page, id).getByRole("button")).toHaveCount(0);
  }
});

test("orders can be entered, amended and filled below zero and at zero", async ({ page }) => {
  await openAs(page, "admin", ORDER_FORM);
  const id = await enterOrder(page, { ...GAS_ORDER, side: "Sell", price: "-0.42" });
  await expect(row(page, id)).toContainText("-0.42");
  await row(page, id).click();
  await detail(page).getByRole("button", { name: "Amend" }).click();
  await detail(page).getByLabel("New price").fill("-1.5");
  await detail(page).getByRole("button", { name: "Save Amendment" }).click();
  await expect(row(page, id)).toContainText("-1.5");

  await switchTo(page, "demo");
  await row(page, id).click();
  await detail(page).getByRole("button", { name: "Accept Order" }).click();
  await expect(detail(page).getByLabel("Fill price")).toHaveValue("-1.5");
  await detail(page).getByLabel("Filled quantity").fill("4000");
  await detail(page).getByRole("button", { name: "Record Fill" }).click();
  await expectStatus(page, id, "Part filled");
  await detail(page).getByLabel("Fill price").fill("0");
  await detail(page).getByRole("button", { name: "Record Fill" }).click();
  await expectStatus(page, id, "Filled");
  await openTrades(page);
  await expect(tradeRows(page, id).filter({ hasText: "4000 MMBtu" })).toContainText("-1.5");
  await expect(tradeRows(page, id).filter({ hasText: "6000 MMBtu" }).getByRole("cell", { name: "0", exact: true })).toBeVisible();
});

test("the form offers the desk's products, the units each can be in, and the size of a lot", async ({ page }) => {
  await openAs(page, "admin", ORDER_FORM);
  const units = page.getByLabel("Unit").getByRole("option");
  await expect(page.getByLabel("Product").getByRole("option")).toHaveCount(11); // ten, and "Select..."
  await page.getByLabel("Product").selectOption("PJM Western Hub Power");
  await expect(units).toHaveText(["Select...", "MWh", "MWh/day", "MWh/month", "MW"]);
  await page.getByLabel("Unit").selectOption("MW");

  // It cannot be in MW, so the unit has to be chosen again
  await page.getByLabel("Product").selectOption("Henry Hub Natural Gas");
  await expect(page.getByLabel("Unit")).toHaveValue("");
  await page.getByLabel("Unit").selectOption("lots");
  await expect(page.getByText("1 lot is 10,000 MMBtu/month")).toBeVisible();

  const id = await enterOrder(page, { ...GAS_ORDER, unit: "lots", quantity: "3" });
  await expect(row(page, id)).toContainText("Henry Hub Natural Gas");
  await expect(row(page, id)).toContainText("3 lots");
});
