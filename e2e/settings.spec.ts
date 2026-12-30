import { expect, test, type Page } from "@playwright/test";
import { openAs } from "./helpers";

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
  await expect(line(page, "WTI Crude Oil")).toContainText("market orders are refused");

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
