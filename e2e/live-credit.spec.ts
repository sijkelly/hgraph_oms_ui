import { expect, test, type WebSocketRoute } from "@playwright/test";
import { COUNTERPARTY, openAs } from "./helpers";

test("credit figures are not called live once the connection is lost", async ({ page }) => {
  let connection: WebSocketRoute | undefined;
  let lost = false;
  await page.routeWebSocket(/\/ws\/credit/, (ws) => {
    if (lost) return void ws.close();
    connection = ws;
    ws.connectToServer();
  });
  // What the API answers when asked, which is not what was last sent over the connection
  let apiDown = false;
  await page.route("**/api/v1/credit/limits*", async (route) => {
    if (apiDown) return route.fulfill({ status: 503, json: { detail: "The API is down" } });
    const response = await route.fetch();
    const limits = (await response.json()) as { limit_amount: number }[];
    await route.fulfill({ response, json: limits.map((limit) => ({ ...limit, limit_amount: 1_000_000 })) });
  });

  await openAs(page, "admin", "/credit");
  const limit = page.getByRole("row").filter({ hasText: COUNTERPARTY });
  await expect(page.getByText("Live", { exact: true })).toBeVisible();
  await expect(limit).toContainText("$50,000,000");

  lost = true;
  await connection!.close();
  await expect(page.getByText("Polling", { exact: true })).toBeVisible();
  await expect(limit).toContainText("$1,000,000");

  apiDown = true;
  await expect(page.getByText("Credit could not be refreshed: The API is down")).toBeVisible({ timeout: 30_000 });

  lost = false; // it connects again by itself
  await expect(page.getByText("Live", { exact: true })).toBeVisible({ timeout: 10_000 });
  await expect(limit).toContainText("$50,000,000");
  await expect(page.getByText("Credit could not be refreshed")).toBeHidden();
});
