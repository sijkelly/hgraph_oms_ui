import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { COUNTERPARTY, openAs, switchTo } from "./helpers";

// Read from the app itself, so that a new page is checked without anybody having to remember
const paths = [...readFileSync("src/App.tsx", "utf8").matchAll(/<Route\s[^>]*?path="([^"]+)"/g)].map((found) => found[1]);
const pages = ["", ...paths.filter((path) => path !== "/auth/callback")];

test("no page shows anything, or asks the API for anything, before somebody signs in", async ({ page }) => {
  expect(pages.length).toBeGreaterThan(5);
  const asked: string[] = [];
  page.on("request", (request) => {
    const { pathname } = new URL(request.url());
    if (/^\/(api|ws)\//.test(pathname)) asked.push(pathname);
  });
  for (const path of pages) {
    await page.goto(`/${path.replace(/^\//, "").replace(/:\w+/g, "x")}`);
    await expect(page.getByText("Sign in", { exact: false }).first(), `/${path}`).toBeVisible();
    await expect(page.getByRole("navigation"), `/${path}`).toHaveCount(0);
  }
  expect(asked).toEqual([]);
});

test("the next person at the same computer is not shown what the last one saw", async ({ page }) => {
  await openAs(page, "sales1", "/parties");
  await expect(page.getByText(COUNTERPARTY).first()).toBeVisible();
  await page.route("**/api/v1/parties**", () => {}); // from here on the API does not answer
  await switchTo(page, "demo");
  await expect(page.getByRole("navigation")).toBeVisible();
  await expect(page.getByText(COUNTERPARTY)).toHaveCount(0);
});
