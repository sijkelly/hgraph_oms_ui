import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { detail, expectStatus, fillTicket, GAS_ORDER, getJson, openAs, ORDER_FORM, row, switchTo } from "./helpers";

interface PriceRequest {
  request_id: string;
  status: string;
  price: string;
  order_id: string;
  asked_by: string;
}

const URL = "/api/v1/price-requests";
const read = (request: APIRequestContext, id: string) => getJson<PriceRequest>(request, `${URL}/${id}`);

/** Ask for a price through the API, as Sales, and return the request's ID. */
async function ask(request: APIRequestContext, quantity: string): Promise<string> {
  const { instrument, side, unit, counterparty, delivery_period } = GAS_ORDER;
  const response = await request.post(URL, {
    headers: { "X-User-Id": "sales1" },
    data: { instrument, side, unit, counterparty, delivery_period, quantity },
  });
  expect(response.status()).toBe(201);
  return ((await response.json()) as PriceRequest).request_id;
}

async function quote(request: APIRequestContext, id: string, price: string) {
  const response = await request.post(`${URL}/${id}/quote`, {
    headers: { "X-User-Id": "demo" },
    data: { price, valid_minutes: 5 },
  });
  expect(response.ok()).toBe(true);
}

async function open(page: Page, user: string, id: string) {
  await openAs(page, user, "/");
  await row(page, id).click();
}

test("Sales asks, a trader prices it, and Sales orders at that price", async ({ page, request }) => {
  await openAs(page, "sales1", ORDER_FORM);
  await fillTicket(page, { ...GAS_ORDER, quantity: "10311", price: "" });
  const form = page.getByRole("region", { name: "Ask for a price" });
  await form.getByLabel("Note for the trader").fill("Client is on the phone");
  await form.getByRole("button", { name: "Ask for a Price" }).click();
  const message = form.getByRole("status");
  await expect(message).toContainText(/PRQ-\w+/);
  const id = /PRQ-\w+/.exec(await message.innerText())![0];
  await expectStatus(page, id, "Price asked");

  await switchTo(page, "demo");
  await expectStatus(page, id, "To price");
  await row(page, id).click();
  await expect(detail(page)).toContainText("Client is on the phone");
  await expect(detail(page)).not.toContainText(/credit/i);
  await expect(detail(page).getByRole("button", { name: "Buy at" })).toHaveCount(0);
  await detail(page).getByLabel("Your price").fill("3.52");
  await detail(page).getByRole("button", { name: "Send Price" }).click();
  await expectStatus(page, id, "Priced");

  await switchTo(page, "sales1");
  await expectStatus(page, id, "Price ready");
  await row(page, id).click();
  await expect(detail(page)).toContainText("3.52 from demo, good until");
  await expect(detail(page)).toContainText("Credit left after it");
  await detail(page).getByRole("button", { name: "Buy at 3.52" }).click();
  await expect(detail(page).getByRole("status")).toContainText(/Order ORD-\w+ submitted/);

  // The order takes the request's place in the list
  await expect(row(page, id)).toHaveCount(0);
  const { status, order_id } = await read(request, id);
  expect(status).toBe("Ordered");
  expect(await getJson(request, `/api/v1/orders/${order_id}`)).toMatchObject({
    created_by: "sales1",
    quantity: "10311",
    price: "3.52",
    order_type: "Limit",
  });
  await row(page, order_id).click();
  await expect(detail(page)).toContainText("Price quoted bydemo");
});

test("a changed price is never swapped under the order button", async ({ page, request }) => {
  const id = await ask(request, "10312");
  await quote(request, id, "3.52");
  await open(page, "sales1", id);
  await expect(detail(page).getByRole("button", { name: "Buy at 3.52" })).toBeVisible();

  await quote(request, id, "3.60");
  await expect(detail(page)).toContainText("changed the price from 3.52 to 3.60", { timeout: 10_000 });
  await expect(detail(page).getByRole("button", { name: /^Buy at/ })).toHaveCount(0);
  await detail(page).getByRole("button", { name: "Use the new price" }).click();
  await detail(page).getByRole("button", { name: "Buy at 3.60" }).click();
  await expect(detail(page).getByRole("status")).toContainText("submitted");
});

test("an expired price cannot be taken, only asked for again", async ({ page, request }) => {
  const id = await ask(request, "10313");
  await quote(request, id, "3.52");
  // As the API answers once the time is up, without waiting for it
  let expired = true;
  await page.route(`**${URL}`, async (route) => {
    const response = await route.fetch();
    const all = (await response.json()) as PriceRequest[];
    await route.fulfill({ response, json: all.map((r) => (r.request_id === id ? { ...r, expired } : r)) });
  });
  await open(page, "sales1", id);
  await expectStatus(page, id, "Price expired");
  await expect(detail(page).getByRole("button", { name: /^Buy at/ })).toHaveCount(0);
  await detail(page).getByRole("button", { name: "Ask Again" }).click();
  expired = false;
  await expectStatus(page, id, "Price asked");
  await expect(detail(page)).toContainText("Waiting for a trader to give a price");
  expect(await read(request, id)).toMatchObject({ status: "Asked", price: "" });
});

test("a trader declines, and Sales sees why", async ({ page, request }) => {
  const id = await ask(request, "10314");
  await open(page, "demo", id);
  await detail(page).getByLabel("Reason for no price").fill("Too far out");
  await detail(page).getByRole("button", { name: "Decline" }).click();
  await expect(detail(page)).toContainText("Declined by demo");

  await switchTo(page, "sales1");
  await page.getByRole("button", { name: /^Problems/ }).click();
  await row(page, id).click();
  await expect(detail(page)).toContainText("Too far out");
  await expect(detail(page).getByRole("button")).toHaveCount(0);
});

test("Sales withdraws a request", async ({ page, request }) => {
  const id = await ask(request, "10315");
  await open(page, "sales1", id);
  await detail(page).getByRole("button", { name: "Withdraw" }).click();
  await expect(detail(page)).toContainText("Withdrawn by sales1");
  expect(await read(request, id)).toMatchObject({ status: "Withdrawn", order_id: "" });
});

test("a price the API refuses keeps what the trader typed", async ({ page, request }) => {
  const id = await ask(request, "10316");
  await open(page, "demo", id);
  await detail(page).getByLabel("Your price").fill("cheap");
  await detail(page).getByRole("button", { name: "Send Price" }).click();
  await expect(detail(page).getByRole("alert")).toContainText("Price not sent");
  await expect(detail(page).getByLabel("Your price")).toHaveValue("cheap");
});

test("traders are not offered to ask, and a reader can only look", async ({ page, request }) => {
  await openAs(page, "demo", ORDER_FORM);
  await expect(page.getByRole("button", { name: "Submit Order" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Ask for a Price" })).toHaveCount(0);

  const id = await ask(request, "10317");
  await switchTo(page, "viewer1");
  await page.goto("/");
  await row(page, id).click();
  await expect(detail(page)).toContainText("Waiting for a trader");
  await expect(detail(page).getByRole("button")).toHaveCount(0);
});
