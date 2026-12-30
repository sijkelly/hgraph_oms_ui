import { expect, test, type Page } from "@playwright/test";
import { detail, expectStatus, getJson, openAs, propose, row } from "./helpers";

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

/** Open the desk as this user and pick the draft. */
async function openDraft(page: Page, user: string, id: string) {
  await openAs(page, user, "/");
  await row(page, id).click();
}

test("a person confirms a proposal and it becomes their order", async ({ page, request }) => {
  const id = await propose(request, { quantity: "10101" });
  await openDraft(page, "demo", id);
  await expect(detail(page)).toContainText("Drafted byai-agent");
  await expect(detail(page)).toContainText("can you get me 10,000 mmbtu of hub");

  // Showing it places nothing
  const before = await getJson<Order[]>(request, "/api/v1/orders");
  expect(before.filter((o) => o.quantity === "10101")).toHaveLength(0);

  await detail(page).getByRole("button", { name: "Confirm and Submit Order" }).click();
  await expect(detail(page).getByRole("status")).toContainText(/Order ORD-\w+ submitted/);
  await expect(detail(page).getByRole("button")).toHaveCount(0);

  const proposal = await getJson<Proposal>(request, `/api/v1/proposals/${id}`);
  expect(proposal).toMatchObject({ status: "Confirmed", decided_by: "demo" });
  const order = await getJson<Order>(request, `/api/v1/orders/${proposal.order_id}`);
  expect(order).toMatchObject({ status: "Pending", created_by: "demo", quantity: "10101" });

  // Its order takes its place in the list, and still shows the message it came from
  await expect(row(page, id)).toHaveCount(0);
  await expectStatus(page, proposal.order_id, "To accept");
  await row(page, proposal.order_id).click();
  await expect(detail(page)).toContainText("Drafted byai-agent");
  await expect(detail(page)).toContainText("can you get me 10,000 mmbtu of hub");
});

test("dismissing a proposal places no order", async ({ page, request }) => {
  const id = await propose(request, { quantity: "10202" });
  await openDraft(page, "demo", id);
  await detail(page).getByLabel("Reason for dismissing").fill("Wrong month");
  await detail(page).getByRole("button", { name: "Dismiss" }).click();
  await expect(detail(page)).toContainText("Dismissed by demo");
  await expect(detail(page)).toContainText("Wrong month");

  // It stays on record under Finished
  await page.getByRole("button", { name: /^Finished/ }).click();
  await expectStatus(page, id, "Dismissed");

  const orders = await getJson<Order[]>(request, "/api/v1/orders");
  expect(orders.filter((o) => o.quantity === "10202")).toHaveLength(0);
});

test("a confirmed proposal that fails the credit check is shown as refused", async ({ page, request }) => {
  const id = await propose(request, { quantity: "200000000" });
  await openDraft(page, "demo", id);
  await detail(page).getByRole("button", { name: "Confirm and Submit Order" }).click();
  await expect(detail(page).getByRole("alert")).toContainText(/Order not submitted: .*credit/i);
  await expect(detail(page).getByText(/ORD-\w+ submitted/)).toHaveCount(0);
});

test("whoever drafted a proposal cannot confirm it", async ({ page, request }) => {
  const id = await propose(request, {}, "demo");
  await openDraft(page, "demo", id);
  await expect(detail(page)).toContainText("someone else must confirm it");
  await expect(detail(page).getByRole("button", { name: "Confirm and Submit Order" })).toHaveCount(0);
});

test("Sales can confirm a proposal", async ({ page, request }) => {
  const id = await propose(request);
  await openDraft(page, "sales1", id);
  await detail(page).getByRole("button", { name: "Confirm and Submit Order" }).click();
  await expect(detail(page).getByRole("status")).toContainText(/Order ORD-\w+ submitted/);
});

test("a user who can only read cannot decide a proposal", async ({ page, request }) => {
  const id = await propose(request);
  await openDraft(page, "viewer1", id);
  await expect(detail(page)).toContainText("Your role does not allow you");
  await expect(detail(page).getByRole("button")).toHaveCount(0);
});
