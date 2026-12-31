import { expect, test, type Page } from "@playwright/test";
import { getJson, openAs } from "./helpers";

const open = (page: Page, name: string) =>
  page.getByRole("navigation", { name: "Settings" }).getByRole("button", { name }).click();
const line = (page: Page, name: string) =>
  page.getByRole("row").filter({ has: page.getByRole("cell", { name, exact: true }) });

test("settings say whether everything is working", async ({ page }) => {
  await openAs(page, "viewer1", "/");
  await page.getByRole("link", { name: "Settings" }).click();
  await expect(line(page, "Order engine")).toContainText("Working");
  await expect(line(page, "Database")).toContainText("Every order and change is being saved");
  await expect(line(page, "Live market prices")).toContainText("Not available");
});

test("a part that has failed says so, and why", async ({ page }) => {
  await page.route("**/api/v1/status", (route) =>
    route.fulfill({
      json: {
        status: "failing",
        checks: [{ name: "order_engine", ok: false, detail: "It is running but not answering" }],
        needs_attention: ["2 trade(s) could not be booked"],
      },
    }),
  );
  await openAs(page, "demo", "/settings");
  await expect(line(page, "Order engine")).toContainText("Not working");
  await expect(line(page, "Order engine")).toContainText("It is running but not answering");
  await expect(page.getByRole("list", { name: "Needs attention" })).toContainText("2 trade(s) could not be booked");
});

test("settings that cannot be read are not shown as if they were", async ({ page }) => {
  await page.route("**/api/v1/settings", (route) => route.fulfill({ status: 503, json: { detail: "Database is away" } }));
  await openAs(page, "demo", "/settings");
  await open(page, "Trading and credit rules");
  await expect(page.getByRole("alert")).toContainText("Database is away");
  await expect(page.getByRole("table")).toHaveCount(0);
});

test("a reference price says who set it, and stands out once it is old", async ({ page }) => {
  await openAs(page, "demo", "/settings");
  await open(page, "Reference prices");
  await expect(line(page, "Henry Hub Natural Gas")).toContainText("3.5 USD per MMBtu");
  await expect(line(page, "Henry Hub Natural Gas")).toContainText("The platform's settings");
  await expect(line(page, "TTF Natural Gas")).toContainText("29.1 EUR per MWh");
  await expect(line(page, "TTF Natural Gas")).toContainText("Rae");
  await expect(line(page, "TTF Natural Gas")).not.toContainText("ago");
  await expect(line(page, "PJM Western Hub Power")).toContainText("market orders are refused");

  await page.clock.setFixedTime(Date.now() + 3.5 * 24 * 60 * 60 * 1000);
  await page.reload();
  await open(page, "Reference prices");
  await expect(line(page, "TTF Natural Gas")).toContainText("3 days ago");
});

test("products and rules are in plain words", async ({ page }) => {
  await openAs(page, "sales1", "/settings");
  await open(page, "Products");
  await expect(line(page, "Henry Hub Natural Gas")).toContainText("USD per MMBtu");
  await open(page, "Trading and credit rules");
  await expect(line(page, "A customer has no credit limit")).toContainText("Refuse the order");
  await expect(line(page, "Market orders are valued at")).toContainText("Reference price plus 20%");
  await expect(line(page, "Reading customer messages")).toContainText("Built-in rules, no AI");
});

test("only an administrator sees who has which role", async ({ page }) => {
  await openAs(page, "admin", "/settings");
  await open(page, "People and roles");
  await expect(line(page, "sales1")).toContainText("Enter orders and confirm drafts");
  await expect(line(page, "sales1")).not.toContainText("fill orders");
  await expect(line(page, "ai-agent")).toContainText("Read and draft only");

  await page.getByRole("button", { name: "Sign out" }).click();
  await page.getByRole("button", { name: "Tom (Trader)" }).click();
  await expect(page.getByRole("heading", { name: "Is everything working?" })).toBeVisible();
  await expect(page.getByRole("button", { name: "People and roles" })).toHaveCount(0);
});

test("an administrator changes a reference price, and it is recorded", async ({ page }) => {
  await openAs(page, "admin", "/settings");
  await open(page, "Reference prices");
  await page.getByRole("button", { name: "Change WTI Crude Oil" }).click();
  const form = page.getByRole("form", { name: "Change WTI Crude Oil" });
  await expect(form.getByRole("button", { name: "Save" })).toBeDisabled();
  await form.getByLabel("New value").fill("68.5");
  await form.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("status")).toContainText("WTI Crude Oil is now 68.5 USD per bbl");
  await expect(line(page, "WTI Crude Oil")).toContainText("admin");

  // A slip of the decimal point stands out before it is saved
  await page.getByRole("button", { name: "Change WTI Crude Oil" }).click();
  await form.getByLabel("New value").fill("685");
  await expect(form).toContainText("900% higher than now");
  await form.getByRole("button", { name: "Leave as it is" }).click();
  await expect(line(page, "WTI Crude Oil")).toContainText("68.5 USD per bbl");

  await open(page, "What has been changed");
  const change = page.getByRole("row").filter({ hasText: "WTI Crude Oil (reference price)" });
  await expect(change).toHaveCount(1);
  await expect(change).toContainText("68.5");
  await expect(change).toContainText("admin");
});

test("a change the API refuses shows why, and keeps what was typed", async ({ page }) => {
  await page.route("**/api/v1/settings/prices", (route) =>
    route.fulfill({ status: 503, json: { detail: "The database is away" } }),
  );
  await openAs(page, "admin", "/settings");
  await open(page, "Reference prices");
  await page.getByRole("button", { name: "Change PJM Western Hub Power" }).click();
  const form = page.getByRole("form", { name: "Change PJM Western Hub Power" });
  await form.getByLabel("New value").fill("47");
  await form.getByRole("button", { name: "Save" }).click();
  await expect(form.getByRole("alert")).toContainText("Not changed: The database is away");
  await expect(form.getByLabel("New value")).toHaveValue("47");
});

test("an administrator adds someone, changes their role and takes it away", async ({ page, request }) => {
  await openAs(page, "admin", "/settings");
  await open(page, "People and roles");
  await page.getByRole("button", { name: "Add a person" }).click();
  const add = page.getByRole("form", { name: "Add a person" });
  await add.getByLabel("User ID").fill("sales1");
  await add.getByLabel("New role").selectOption("Trader");
  await expect(add).toContainText("sales1 already has the role Sales");
  await expect(add.getByRole("button", { name: "Save" })).toBeDisabled();
  await add.getByLabel("User ID").fill("new-person");
  await expect(add).toContainText("Accept, reject and fill orders");
  await add.getByRole("button", { name: "Save" }).click();
  await expect(line(page, "new-person")).toContainText("Trader");

  const change = page.getByRole("form", { name: "Change new-person" });
  await page.getByRole("button", { name: "Change new-person" }).click();
  await change.getByLabel("New role").selectOption("Sales");
  await change.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("status")).toContainText("new-person now has the role Sales");
  expect(await getJson(request, "/api/v1/entitlements/new-person", "admin")).toMatchObject({ role: "Sales" });

  await page.getByRole("button", { name: "Change new-person" }).click();
  await change.getByLabel("New role").selectOption("No access at all");
  await change.getByRole("button", { name: "Save" }).click();
  await expect(line(page, "new-person")).toHaveCount(0);
});

test("your own role and an AI agent's cannot be changed, and others are offered no buttons", async ({ page }) => {
  await openAs(page, "admin", "/settings");
  await open(page, "People and roles");
  await expect(line(page, "admin")).toContainText("ask another administrator");
  await expect(line(page, "ai-agent")).toContainText("Fixed");
  await expect(line(page, "admin").getByRole("button")).toHaveCount(0);
  await expect(line(page, "ai-agent").getByRole("button")).toHaveCount(0);

  await page.getByRole("button", { name: "Sign out" }).click();
  await page.getByRole("button", { name: "Tom (Trader)" }).click();
  await open(page, "Reference prices");
  await expect(line(page, "WTI Crude Oil")).toBeVisible();
  await expect(page.getByRole("button", { name: /^Change/ })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "What has been changed" })).toHaveCount(0);
});
