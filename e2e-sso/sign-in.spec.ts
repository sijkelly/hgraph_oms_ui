import { expect, test, type Page } from "@playwright/test";
import { detail, enterOrder, expectStatus, fillTicket, GAS_ORDER, row, tradeRows } from "../e2e/helpers";

const PASSWORD = "local-only"; // in realm/oms-realm.json

/** Press the button in the app, then type the password on Keycloak's own page. */
async function signIn(page: Page, user: string) {
  await page.getByRole("button", { name: "Sign in with SSO" }).click();
  await page.getByLabel("Username or email").fill(user);
  await page.getByRole("textbox", { name: "Password" }).fill(PASSWORD);
  await page.getByRole("button", { name: "Sign In" }).click();
}

const signOut = (page: Page) => page.getByRole("button", { name: "Sign out" }).click();

/** Wait for the app to renew its token. */
const renewal = (page: Page) =>
  page.waitForResponse((r) => r.url().endsWith("/token") && !!r.request().postData()?.includes("refresh_token"));

test("an order goes from sales to a trader, each signed in as themselves", async ({ page }) => {
  await page.goto("/");
  await signIn(page, "sales1");
  await expect(page.getByText("Sam Sales")).toBeVisible();
  await page.getByRole("button", { name: "New order" }).click();
  const id = await enterOrder(page, GAS_ORDER);

  // At a shared computer, the next person must not carry on as the last one
  await signOut(page);
  await signIn(page, "demo");
  await expect(page.getByText("Terry Trader")).toBeVisible();
  await row(page, id).click();
  await detail(page).getByRole("button", { name: "Accept Order" }).click();
  await expectStatus(page, id, "Working");
  await detail(page).getByLabel("Filled quantity").fill(GAS_ORDER.quantity);
  await detail(page).getByLabel("Fill price").fill(GAS_ORDER.price);
  await detail(page).getByRole("button", { name: "Record Fill" }).click();
  await expectStatus(page, id, "Filled");
  await page.goto("/trades");
  await expect(tradeRows(page, id)).toHaveCount(1);
});

test("someone filling in an order is not interrupted when their token expires", async ({ page }) => {
  await page.goto("/");
  await signIn(page, "sales1");
  await page.getByRole("button", { name: "New order" }).click();
  await fillTicket(page, GAS_ORDER);
  await renewal(page);
  await renewal(page); // the renewed token is renewed in turn
  await expect(page.getByLabel("Counterparty")).toHaveValue(GAS_ORDER.counterparty);
  await page.getByRole("button", { name: "Submit Order" }).click();
  await expect(page.getByRole("status").filter({ hasText: "submitted" })).toBeVisible();
});

test("signing in lasts across a reload, and into a new tab without a password", async ({ page, context }) => {
  await page.goto("/");
  await signIn(page, "sales1");
  await expect(page.getByText("Sam Sales")).toBeVisible();
  await page.reload();
  await expect(page.getByText("Sam Sales")).toBeVisible();

  const tab = await context.newPage();
  await tab.goto("/");
  await tab.getByRole("button", { name: "Sign in with SSO" }).click();
  await expect(tab.getByText("Sam Sales")).toBeVisible();
});

test("live credit figures arrive over the signed-in connection", async ({ page }) => {
  const received = page
    .waitForEvent("websocket", (ws) => ws.url().endsWith("/ws/credit"))
    .then((ws) => ws.waitForEvent("framereceived"));
  await page.goto("/");
  await signIn(page, "sales1");
  await page.getByRole("link", { name: "Credit", exact: true }).click();
  expect(String((await received).payload)).toContain("credit.limits");
});

test("someone with no role is told so, and what to ask for", async ({ page }) => {
  await page.goto("/");
  await signIn(page, "newcomer");
  await expect(page.getByRole("heading", { name: "No access yet" })).toBeVisible();
  await expect(page.getByText("newcomer", { exact: true })).toBeVisible();
});
