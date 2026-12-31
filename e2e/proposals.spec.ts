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

test("a person corrects a draft before confirming it, and the draft stays on record", async ({ page, request }) => {
  const id = await propose(request, { quantity: "10303", price: "3.45" });
  await openDraft(page, "sales1", id);
  await detail(page).getByRole("button", { name: "Change Terms" }).click();
  // The message stays in sight to check against
  await expect(detail(page)).toContainText("can you get me 10,000 mmbtu of hub");
  await expect(detail(page).getByLabel("Quantity")).toHaveValue("10303");

  const confirm = detail(page).getByRole("button", { name: "Confirm and Submit Order" });
  await detail(page).getByLabel("Quantity").fill("");
  await expect(confirm).toBeDisabled();
  await detail(page).getByLabel("Quantity").fill("20303");
  await detail(page).getByLabel("Price", { exact: true }).fill("3.5");
  const changes = detail(page).getByRole("list", { name: "Changed from the draft" });
  await expect(changes.getByRole("listitem")).toHaveText(["Quantity: 10,303 20,303", "Price: 3.45 3.5"]);

  // Going back puts the draft's own terms on screen again
  await detail(page).getByRole("button", { name: "Back to the Draft" }).click();
  await expect(detail(page)).toContainText("Buy 10,303 MMBtu");
  await detail(page).getByRole("button", { name: "Change Terms" }).click();
  await expect(detail(page).getByLabel("Quantity")).toHaveValue("10303");
  await detail(page).getByLabel("Quantity").fill("20303");
  await confirm.click();
  await expect(detail(page).getByRole("status")).toContainText(/Order ORD-\w+ submitted/);

  const proposal = await getJson<Proposal & { order: Order }>(request, `/api/v1/proposals/${id}`);
  expect(proposal.order.quantity).toBe("10303");
  const order = await getJson<Order>(request, `/api/v1/orders/${proposal.order_id}`);
  expect(order).toMatchObject({ quantity: "20303", created_by: "sales1", status: "Pending" });
  await row(page, proposal.order_id).click();
  await expect(detail(page).getByRole("list", { name: "Changed by sales1 when confirming" })).toHaveText(
    "Quantity: 10,303 20,303",
  );
});

test("changed terms that are refused stay on screen, and the draft stays open", async ({ page, request }) => {
  const id = await propose(request, { quantity: "10404" });
  await openDraft(page, "sales1", id);
  await detail(page).getByRole("button", { name: "Change Terms" }).click();
  await detail(page).getByLabel("Quantity").fill("lots");
  await detail(page).getByRole("button", { name: "Confirm and Submit Order" }).click();
  await expect(detail(page).getByRole("alert").filter({ hasText: "Order not submitted" })).toBeVisible();
  await expect(detail(page).getByLabel("Quantity")).toHaveValue("lots");
  expect((await getJson<Proposal>(request, `/api/v1/proposals/${id}`)).status).toBe("Proposed");
});

test("one month of a drafted strip can be changed", async ({ page, request }) => {
  const months = ["2028-01", "2028-02", "2028-03"].map((month) => ({ month, quantity: "10000", price: "" }));
  const id = await propose(request, { quantity: "", unit: "MMBtu/month", delivery_period: "Q1 2028", ...{ months } });
  await openDraft(page, "sales1", id);
  await detail(page).getByRole("button", { name: "Change Terms" }).click();
  await detail(page).getByLabel("Volume for Feb 28").fill("7000");
  await expect(detail(page).getByRole("list", { name: "Changed from the draft" })).toHaveText("Feb 28 volume: 10,000 7,000");
  await detail(page).getByRole("button", { name: "Confirm and Submit Order" }).click();
  await expect(detail(page).getByRole("status")).toContainText(/Order ORD-\w+ submitted/);
  await expect(detail(page)).toContainText("Feb 28 volume: 10,000 7,000");
});

test("changes typed on one draft never carry over to another", async ({ page, request }) => {
  const [first, second] = [await propose(request, { quantity: "10505" }), await propose(request, { quantity: "10606" })];
  await openDraft(page, "sales1", first);
  await detail(page).getByRole("button", { name: "Change Terms" }).click();
  await detail(page).getByLabel("Quantity").fill("99999");
  await row(page, second).click();
  await expect(detail(page)).toContainText("Buy 10,606 MMBtu");
  await expect(detail(page).getByLabel("Quantity")).toHaveCount(0);
});
