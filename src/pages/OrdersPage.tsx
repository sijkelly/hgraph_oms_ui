import { useState } from "react";
import { describeError } from "@/api/client";
import { useOrders, useCancelOrder } from "@/api/hooks";
import OrderTicket from "@/components/orders/OrderTicket";
import OrderBlotter from "@/components/orders/OrderBlotter";
import OrderDetailPanel from "@/components/orders/OrderDetailPanel";
import Card from "@/components/shared/Card";
import Notice from "@/components/shared/Notice";

export default function OrdersPage() {
  const { data: orders = [], isLoading, error } = useOrders();
  const cancelOrder = useCancelOrder();
  // Hold the ID, not the order, so the panel follows the order as it changes
  const [selectedId, setSelectedId] = useState("");
  const selected = orders.find((o) => o.order_id === selectedId);

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-slate-900">Order Entry</h1>

      <OrderTicket />

      {cancelOrder.isError && (
        <Notice tone="error">
          Order {cancelOrder.variables} not cancelled: {describeError(cancelOrder.error)}
        </Notice>
      )}

      {selected && (
        <OrderDetailPanel
          key={selected.order_id}
          order={selected}
          onClose={() => setSelectedId("")}
        />
      )}

      <Card title={`Order Blotter (${orders.length})`}>
        {error && <Notice tone="error">Orders could not be refreshed: {error.message}</Notice>}
        {isLoading ? (
          <p className="text-sm text-slate-500 py-4">Loading orders...</p>
        ) : (
          <OrderBlotter
            orders={orders}
            onSelect={(order) => setSelectedId(order.order_id)}
            onCancel={(orderId) => cancelOrder.mutate(orderId)}
          />
        )}
      </Card>
    </div>
  );
}
