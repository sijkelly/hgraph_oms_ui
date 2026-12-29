import { expect, test, type Page } from "@playwright/test";
import { expectStatus, getJson, openAs, propose } from "./helpers";

interface Proposal {
  status: string;
  order_id: string;
  decided_by: string;
}
interface Order {
  order_id: string;
  quantity: string;
  status: string;
  created_by: string;
}

function card(page: Page, id: string) {
  return page.getByRole("article", { name: `Proposal ${id}` });
}

test("a person confirms a proposal and it becomes their order", async ({ page, request }) => {
  const id = await propose(request, { quantity: "10101" });
  await openAs(page, "demo", "/proposals");
  await expect(card(page, id)).toContainText("drafted by ai-agent");
  await expect(card(page, id)).toContainText("can you get me 10,000 mmbtu of hub");

  // Showing it places nothing
  const before = await getJson<Order[]>(request, "/api/v1/orders");
  expect(before.filter((o) => o.quantity === "10101")).toHaveLength(0);

  await card(page, id).getByRole("button", { name: "Confirm and Submit Order" }).click();
  await expect(card(page, id).getByRole("status")).toContainText(/Order ORD-\w+ submitted/);
  await expect(card(page, id).getByRole("button")).toHaveCount(0);

  const proposal = await getJson<Proposal>(request, `/api/v1/proposals/${id}`);
  expect(proposal).toMatchObject({ status: "Confirmed", decided_by: "demo" });
  const order = await getJson<Order>(request, `/api/v1/orders/${proposal.order_id}`);
  expect(order).toMatchObject({ status: "Pending", created_by: "demo", quantity: "10101" });

  await page.getByRole("link", { name: "Orders" }).click();
  await expectStatus(page, proposal.order_id, "Pending");
});

test("dismissing a proposal places no order", async ({ page, request }) => {
  const id = await propose(request, { quantity: "10202" });
  await openAs(page, "demo", "/proposals");
  await card(page, id).getByLabel("Reason for dismissing").fill("Wrong month");
  await card(page, id).getByRole("button", { name: "Dismiss" }).click();
  await expect(card(page, id)).toContainText("Dismissed by demo");
  await expect(card(page, id)).toContainText("Wrong month");

  const orders = await getJson<Order[]>(request, "/api/v1/orders");
  expect(orders.filter((o) => o.quantity === "10202")).toHaveLength(0);
});

test("a confirmed proposal that fails the credit check is shown as refused", async ({ page, request }) => {
  const id = await propose(request, { quantity: "200000000" });
  await openAs(page, "demo", "/proposals");
  await card(page, id).getByRole("button", { name: "Confirm and Submit Order" }).click();
  await expect(card(page, id).getByRole("alert")).toContainText(/Order not submitted: .*credit/i);
  await expect(card(page, id).getByText(/ORD-\w+ submitted/)).toHaveCount(0);
});

test("whoever drafted a proposal cannot confirm it", async ({ page, request }) => {
  const id = await propose(request, {}, "demo");
  await openAs(page, "demo", "/proposals");
  await expect(card(page, id)).toContainText("someone else must confirm it");
  await expect(card(page, id).getByRole("button", { name: "Confirm and Submit Order" })).toHaveCount(0);
});

test("Sales can confirm a proposal", async ({ page, request }) => {
  const id = await propose(request);
  await openAs(page, "sales1", "/proposals");
  await card(page, id).getByRole("button", { name: "Confirm and Submit Order" }).click();
  await expect(card(page, id).getByRole("status")).toContainText(/Order ORD-\w+ submitted/);
});

test("a user who can only read cannot decide a proposal", async ({ page, request }) => {
  const id = await propose(request);
  await openAs(page, "viewer1", "/proposals");
  await expect(card(page, id)).toContainText("Your role does not allow you");
  await expect(card(page, id).getByRole("button")).toHaveCount(0);
});
