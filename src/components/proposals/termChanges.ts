import type { OrderRequest } from "@/api/types";
import { hasMonthPrices } from "@/components/orders/describeTerms";
import { formatMonth, formatQuantity } from "@/lib/utils";

export interface TermChange {
  name: string;
  from: string;
  to: string;
}

const NAMES = {
  side: "Side",
  instrument: "Product",
  option_type: "Call or put",
  strike: "Strike",
  quantity: "Quantity",
  unit: "Unit",
  price: "Price",
  order_type: "Order type",
  counterparty: "Customer",
  delivery_period: "Delivery",
  portfolio: "Portfolio",
  book: "Book",
} as const;

/** The terms as a form takes them: without the quantity and price that the API worked out from a strip's months. */
export function toForm(terms: OrderRequest): OrderRequest {
  if (terms.months.length === 0) return terms;
  return { ...terms, quantity: "", price: hasMonthPrices(terms) ? "" : terms.price };
}

/** What differs between two sets of terms, in the order they are shown. */
export function termChanges(before: OrderRequest, after: OrderRequest): TermChange[] {
  const from = toForm(before);
  const to = toForm(after);
  const changes: TermChange[] = [];
  for (const [field, name] of Object.entries(NAMES) as [keyof typeof NAMES, string][]) {
    if (from[field] === to[field]) continue;
    const show = (value: string) => (field === "quantity" ? formatQuantity(value) : value);
    changes.push({ name, from: show(from[field]), to: show(to[field]) });
  }
  for (const month of [...new Set([...from.months, ...to.months].map((each) => each.month))].sort()) {
    const [was, is] = [from, to].map((terms) => terms.months.find((each) => each.month === month));
    if (was?.quantity !== is?.quantity) {
      changes.push({
        name: `${formatMonth(month)} volume`,
        from: formatQuantity(was?.quantity ?? ""),
        to: formatQuantity(is?.quantity ?? ""),
      });
    }
    if ((was?.price ?? "") !== (is?.price ?? "")) {
      changes.push({ name: `${formatMonth(month)} price`, from: was?.price ?? "", to: is?.price ?? "" });
    }
  }
  return changes;
}
