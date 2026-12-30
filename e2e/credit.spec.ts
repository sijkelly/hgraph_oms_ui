import { expect, test, type Page } from "@playwright/test";
import {
  detail,
  expectStatus,
  fillTicket,
  GAS_ORDER,
  NO_LIMIT_COUNTERPARTY,
  openAs,
  row,
  switchTo,
  type OrderTerms,
} from "./helpers";

// The API with overrides and limit extensions switched on (see playwright.config.ts)
const API = "http://localhost:8011";

test.beforeEach(async ({ page }) => {
  await page.route("**/api/v1/**", (route) => {
    const { pathname, search } = new URL(route.request().url());
    return route.continue({ url: `${API}${pathname}${search}` });
  });
});

function heldOrder(page: Page, id: string) {
  return page.getByRole("article", { name: `Order ${id}` });
}

/** Enter an order that credit does not cover, as Sales, and return its ID. */
async function enterHeldOrder(page: Page, terms: OrderTerms): Promise<string> {
  await openAs(page, "sales1", "/orders");
  await fillTicket(page, terms);
  await page.getByRole("button", { name: "Submit Order" }).click();
  const message = page.getByRole("status").filter({ hasText: "is on credit hold" });
  await expect(message).toBeVisible();
  return /ORD-\w+/.exec(await message.innerText())![0];
}

async function openApprovals(page: Page, user: string) {
  await switchTo(page, user);
  await page.getByRole("link", { name: "Credit Approvals" }).click();
}

async function openOrders(page: Page) {
  await page.getByRole("link", { name: "Orders" }).click();
  // The page being left has rows with order IDs too
  await expect(page.getByRole("heading", { name: "Order Entry" })).toBeVisible();
}

test("an order with no credit limit goes ahead once three people approve it", async ({ page }) => {
  const id = await enterHeldOrder(page, { ...GAS_ORDER, counterparty: NO_LIMIT_COUNTERPARTY });
  await expect(row(page, id)).toContainText("On credit hold");

  // The person who entered it can see where it stands, but not approve it
  await page.getByRole("link", { name: "Credit Approvals" }).click();
  await expect(heldOrder(page, id)).toContainText("No credit limit is set");
  await expect(heldOrder(page, id).getByRole("button", { name: /^Approve|^Decline/ })).toHaveCount(0);

  await openApprovals(page, "compliance1");
  const approve = heldOrder(page, id).getByRole("button", { name: "Approve for compliance" });
  await expect(approve).toBeDisabled(); // a reason is needed
  await heldOrder(page, id).getByLabel("Reason for your override decision").fill("Checks are clear");
  await approve.click();
  await expect(heldOrder(page, id)).toContainText("approved by compliance1");
  await expect(approve).toHaveCount(0);

  // It cannot be accepted yet: the trader's desk says so without the credit detail, and the API says what is missing
  await switchTo(page, "demo");
  await page.getByRole("link", { name: "Desk" }).click();
  const onDesk = page.getByRole("row").filter({ has: page.getByRole("button", { name: `Open ${id},` }) });
  await expect(onDesk).toContainText("Not ready");
  await onDesk.click();
  const panel = page.getByRole("region", { name: "Selected order" });
  await expect(panel).toContainText("Not ready to trade yet");
  await expect(panel).not.toContainText(/credit/i);
  await openOrders(page);
  await row(page, id).click();
  await detail(page).getByRole("button", { name: "Accept Order" }).click();
  await expect(detail(page).getByRole("alert")).toContainText("credit, senior_management");

  for (const [user, approval] of [
    ["credit1", "credit"],
    ["senior1", "senior management"],
  ]) {
    await openApprovals(page, user);
    await heldOrder(page, id).getByLabel("Reason for your override decision").fill("Agreed");
    await heldOrder(page, id).getByRole("button", { name: `Approve for ${approval}` }).click();
    await expect(heldOrder(page, id)).toContainText(`approved by ${user}`);
  }
  await expect(heldOrder(page, id)).toContainText("a trader can now accept the order");

  await switchTo(page, "demo");
  await page.getByRole("link", { name: "Desk" }).click();
  await expect(onDesk).toContainText("To accept");
  await openOrders(page);
  await row(page, id).click();
  await detail(page).getByRole("button", { name: "Accept Order" }).click();
  await expectStatus(page, id, "Working");
  await expect(detail(page)).toContainText("Accepted with no credit limit");
  await expect(detail(page)).toContainText("approved by senior1");

  await switchTo(page, "sales1");
  await page.getByRole("link", { name: "Credit Approvals" }).click();
  const message = page.getByRole("row").filter({ hasText: id });
  await expect(message).toContainText("Order accepted on an override");
  await expect(message).toContainText("Credit system");
});

test("any one approver can decline an override, which rejects the order", async ({ page }) => {
  const id = await enterHeldOrder(page, { ...GAS_ORDER, counterparty: NO_LIMIT_COUNTERPARTY });
  await openApprovals(page, "senior1");
  await heldOrder(page, id).getByLabel("Reason for your override decision").fill("Too risky");
  await heldOrder(page, id).getByRole("button", { name: "Decline and Reject Order" }).click();
  await expect(heldOrder(page, id)).toHaveCount(0);

  await openOrders(page);
  await expectStatus(page, id, "Rejected");
  await row(page, id).click();
  await expect(detail(page)).toContainText("Credit override declined: Too risky");
});

test("the desk asks for a higher limit and credit approves it", async ({ page }) => {
  // $69m against a limit of $50m
  const id = await enterHeldOrder(page, { ...GAS_ORDER, quantity: "20000000" });
  await row(page, id).click();
  await detail(page).getByLabel("Reason for asking").fill("Client wants the full size");
  await detail(page).getByRole("button", { name: "Ask Credit to Raise the Limit" }).click();
  await expect(detail(page)).toContainText("Raise the limit from $50,000,000 to");
  await expect(detail(page)).toContainText("for an order worth $69,000,000");
  await expect(detail(page).getByText("Requested", { exact: true })).toBeVisible();

  // An override is only for a missing limit, and only credit decides an extension
  await openApprovals(page, "senior1");
  await expect(heldOrder(page, id)).toContainText("Client wants the full size");
  await expect(heldOrder(page, id).getByRole("button")).toHaveCount(0);

  await openApprovals(page, "credit1");
  await heldOrder(page, id).getByLabel("Reason for your limit decision").fill("Good payer");
  await heldOrder(page, id).getByRole("button", { name: "Approve Higher Limit" }).click();
  await expect(heldOrder(page, id)).toContainText("Approved by credit1");
  await expect(heldOrder(page, id)).toContainText("once the credit system has raised the limit");

  // Accepting is what asks the credit system again, so the trader has to be offered it
  await switchTo(page, "demo");
  await page.getByRole("link", { name: "Desk" }).click();
  await expect(page.getByRole("row").filter({ hasText: "20,000,000 MMBtu" })).toContainText("To accept");
  await openOrders(page);
  await row(page, id).click();
  await detail(page).getByRole("button", { name: "Accept Order" }).click();
  await expect(detail(page).getByRole("alert")).toContainText("has not raised the limit enough yet");
});

test("credit declines a higher limit, which rejects the order", async ({ page }) => {
  const id = await enterHeldOrder(page, { ...GAS_ORDER, quantity: "30000000" });
  await row(page, id).click();
  await detail(page).getByLabel("Reason for asking").fill("One-off");
  await detail(page).getByRole("button", { name: "Ask Credit to Raise the Limit" }).click();
  await expect(detail(page).getByText("Requested", { exact: true })).toBeVisible();

  await openApprovals(page, "credit1");
  await heldOrder(page, id).getByLabel("Reason for your limit decision").fill("Not this quarter");
  await heldOrder(page, id).getByRole("button", { name: "Decline and Reject Order" }).click();
  await expect(heldOrder(page, id)).toHaveCount(0);
  await openOrders(page);
  await expectStatus(page, id, "Rejected");
});
