import type { Order } from "@/api/types";
import Notice from "@/components/shared/Notice";

/** What happens next to an order the API has just taken. */
export default function SubmittedNotice({ order }: { order: Order }) {
  if (order.credit_hold) {
    return (
      <Notice tone="warning">
        Order {order.order_id} is on credit hold and cannot be accepted yet: {order.credit_hold}
      </Notice>
    );
  }
  return (
    <Notice tone="success">Order {order.order_id} submitted for a trader to accept.</Notice>
  );
}
