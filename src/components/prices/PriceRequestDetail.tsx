import { useProduct } from "@/api/hooks";
import type { PriceRequest } from "@/api/types";
import { useAuth } from "@/auth/AuthContext";
import { isTrader } from "@/auth/isTrader";
import { canAnswer } from "@/components/desk/deskRows";
import { orderPrice } from "@/components/orders/describeTerms";
import AnswerPriceRequest from "./AnswerPriceRequest";
import TakeQuote from "./TakeQuote";

/** Where a price request stands, and what this user can do about it. The API makes the same checks. */
export default function PriceRequestDetail({ request }: { request: PriceRequest }) {
  const { userId, entitlements } = useAuth();
  const product = useProduct(request.terms.instrument);
  const isOpen = request.status === "Asked" || request.status === "Quoted";
  const canOrder =
    (entitlements?.allowed_actions.includes("place_order") ?? false) &&
    request.quoted_by !== userId &&
    (!isTrader(entitlements) || request.asked_by === userId);

  return (
    <div className="space-y-4 text-sm">
      {request.note && (
        <blockquote className="rounded-md bg-slate-50 p-3 whitespace-pre-wrap">{request.note}</blockquote>
      )}
      {request.status === "Quoted" && (
        <p className={request.expired ? "text-amber-800" : "text-slate-600"}>
          {orderPrice(request.terms, request.price, product)} from {request.quoted_by}, {request.expired ? "expired at" : "good until"}{" "}
          {new Date(request.valid_until).toLocaleTimeString()}
        </p>
      )}
      {!isOpen && (
        <p className="text-slate-600">
          {request.status} by {request.closed_by} at {new Date(request.closed_at).toLocaleString()}
          {request.order_id && `, as order ${request.order_id}`}
          {request.reason && `: ${request.reason}`}
        </p>
      )}
      {isOpen && canAnswer(request, userId, entitlements) && <AnswerPriceRequest request={request} />}
      {/* Kept once ordered, so that it can say so */}
      {canOrder && <TakeQuote request={request} />}
      {request.status === "Asked" && !canAnswer(request, userId, entitlements) && (
        <p className="text-slate-600">Waiting for a trader to give a price.</p>
      )}
    </div>
  );
}
