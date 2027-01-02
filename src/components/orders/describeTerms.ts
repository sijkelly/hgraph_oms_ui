import type { OrderRequest, PricedTerms, Product } from "@/api/types";
import { formatQuantity } from "@/lib/utils";

/** "Call, strike 4.5", or nothing for anything but an option. */
export function optionText(terms: PricedTerms): string {
  return terms.option_type && `${terms.option_type}, strike ${terms.strike || "not given"}`;
}

/** "Physical, delivered at Henry Hub, Firm", or nothing for a product that is not delivered. */
export function deliveryText(product: Product | undefined): string {
  if (!product?.delivery_point) return "";
  return ["Physical", `delivered at ${product.delivery_point}`, product.delivery_terms].filter(Boolean).join(", ");
}

export function hasMonthPrices(terms: Pick<OrderRequest, "months">): boolean {
  return terms.months.some((month) => month.price !== "");
}

/** Whether a quantity is given, for the whole order or for every month. */
export function hasQuantity(terms: PricedTerms): boolean {
  return terms.months.length > 0 ? terms.months.every((month) => month.quantity.trim()) : !!terms.quantity;
}

const NEEDED = {
  side: "side",
  instrument: "product",
  option_type: "call or put",
  strike: "strike",
  delivery_period: "tenor",
  quantity: "quantity",
  unit: "unit",
  price: "price",
  counterparty: "counterparty",
} as const;
export type NeededField = keyof typeof NEEDED;

/** The fields that an order still needs, or that a price request does, which has no price. */
export function missingFields(terms: OrderRequest, isOption: boolean, needsPrice = true): NeededField[] {
  return (Object.keys(NEEDED) as NeededField[]).filter((field) => {
    if (field === "quantity") return !hasQuantity(terms);
    if (field === "option_type" || field === "strike") return isOption && !terms[field].trim();
    if (field === "price") return needsPrice && terms.order_type !== "Market" && !terms.price.trim() && !hasMonthPrices(terms);
    return !terms[field].trim();
  });
}

/** "side, quantity and price" */
export function fieldNames(fields: NeededField[], terms: OrderRequest): string {
  const names = fields.map((field) => (field === "quantity" && terms.months.length > 0 ? "volume for every month" : NEEDED[field]));
  return [names.slice(0, -1).join(", "), names[names.length - 1]].filter(Boolean).join(" and ");
}

/** The kinds of deal, as people call them. */
export const KIND_NAMES: Record<Product["kind"], string> = {
  swap: "Swap",
  basis_swap: "Basis swap",
  future: "Future",
  option: "Option",
  physical: "Physical",
};

/** The portfolio. A book is the same thing, so it is shown only on an older order that has a different one. */
export function portfolioText({ portfolio, book }: { portfolio: string; book: string }): string {
  return [portfolio, book !== portfolio && book].filter(Boolean).join(" / ");
}

/** A quantity of this order. Where volumes vary by month it is worked out, so it is rounded to be read. */
export function orderQuantity(terms: PricedTerms, quantity: string): string {
  const isWorkedOut = terms.months.length > 0 && quantity !== "" && Number.isFinite(Number(quantity));
  return formatQuantity(isWorkedOut ? String(Math.round(Number(quantity) * 100) / 100) : quantity);
}

/** What this order's price is called: "premium", "differential" or "price". */
export function priceName(terms: PricedTerms, product: Product | undefined): string {
  if (terms.option_type) return "premium";
  return product?.index_priced ? "differential" : "price";
}

/** A price as this order has it, "3.45", or "index -0.05" where it is a differential. The average of the months' own prices is worked out, so it is rounded to be read. */
export function orderPrice(terms: Pick<OrderRequest, "months">, price: string, product: Product | undefined): string {
  const text = hasMonthPrices(terms) && Number(price) ? String(Math.round(Number(price) * 10_000) / 10_000) : price;
  if (!product?.index_priced || !text) return text;
  if (product.kind === "basis_swap") return Number(text) < 0 ? text : `+${text}`;
  return Number(text) < 0 ? `index ${text}` : `index +${text}`;
}

/** "10,000 MMBtu", or for volumes that vary "15,000 MMBtu/month on average". */
export function quantityText(terms: PricedTerms): string {
  const text = `${orderQuantity(terms, terms.quantity)} ${terms.unit}`;
  // A plain unit such as MMBtu is the whole amount; the others are how much each hour, day or month
  const isRate = terms.unit.includes("/") || /^(MW|lots?)$/i.test(terms.unit);
  if (terms.months.length === 0) return text;
  return `${text} ${isRate ? "on average" : "in total"}`;
}

/** What an order's price is called on a list of its terms, and the price. */
export function priceLine(terms: OrderRequest, product: Product | undefined): [string, string] {
  if (terms.order_type === "Market") return ["Order type", terms.order_type];
  if (hasMonthPrices(terms)) return ["Average limit", orderPrice(terms, terms.price, product)];
  return [terms.option_type ? "Premium limit" : "Limit", orderPrice(terms, terms.price, product)];
}
