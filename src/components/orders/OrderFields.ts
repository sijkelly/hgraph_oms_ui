/**
 * Shared order field state and types used across all three entry modes.
 */

import type { NLPParseResponse, OrderRequest, OrderStatus, Product } from "@/api/types";

/** What the API takes for a new order. */
export type OrderFormData = OrderRequest;

export const EMPTY_ORDER: OrderFormData = {
  instrument: "",
  side: "",
  quantity: "",
  unit: "",
  price: "",
  counterparty: "",
  delivery_period: "",
  order_type: "Limit",
  portfolio: "",
  book: "",
  option_type: "",
  strike: "",
  months: [],
};

/** What the parser reads from a message, beside the months of a strip. */
const PARSED_FIELDS = [
  "instrument", "side", "quantity", "unit", "price", "counterparty", "delivery_period", "order_type", "portfolio", "book",
  "option_type", "strike",
] as const;

/** Orders that are still open: the ones the API lets a user amend or cancel. */
export const OPEN_STATUSES: ReadonlySet<OrderStatus> = new Set(["Pending", "Working", "Partially Filled"]);

export const SIDE_OPTIONS = ["Buy", "Sell"];
export const ORDER_TYPE_OPTIONS = ["Limit", "Market"];

/** The product with this name or another of its names, ignoring case as the API does. */
export function findProduct(products: Product[], instrument: string): Product | undefined {
  const wanted = instrument.trim().toLowerCase();
  return products.find((p) => [p.instrument, ...p.aliases].some((name) => name.toLowerCase() === wanted));
}

/** The units to offer: the product's own, or every product's until one is chosen. */
export function unitOptions(products: Product[], instrument: string): string[] {
  const product = findProduct(products, instrument);
  return product ? product.units : [...new Set(products.flatMap((p) => p.units))];
}

/** The outcome of parsing free text, ready for a person to review in the form. */
export interface ParsedOrder {
  data: OrderFormData;
  confidences: Record<string, number>;
  warnings: string[];
  notes: string;
}

/** Fields the text did not mention are left blank, never carried over from an earlier order. */
export function toParsedOrder(parsed: NLPParseResponse): ParsedOrder {
  const data = { ...EMPTY_ORDER, months: parsed.months ?? [] };
  const confidences: Record<string, number> = {};

  for (const field of PARSED_FIELDS) {
    const entry = parsed[field];
    if (entry) {
      data[field] = entry.value;
      confidences[field] = entry.confidence;
    }
  }
  // Two words for the same thing
  data.portfolio ||= data.book;
  data.book = "";
  return { data, confidences, warnings: parsed.warnings ?? [], notes: parsed.notes ?? "" };
}

/** What is left to fill, without floating-point noise such as 0.30000000000000004. */
export function remainingQuantity(order: { quantity: string; filled_quantity: string }): string {
  return String(Number((Number(order.quantity) - Number(order.filled_quantity)).toPrecision(12)));
}
