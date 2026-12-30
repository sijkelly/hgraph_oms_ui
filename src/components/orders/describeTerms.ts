import type { OrderRequest, PricedTerms } from "@/api/types";
import { formatQuantity } from "@/lib/utils";

/** "Call, strike 4.5", or nothing for anything but an option. */
export function optionText(terms: PricedTerms): string {
  return terms.option_type && `${terms.option_type}, strike ${terms.strike || "not given"}`;
}

export function hasMonthPrices(terms: Pick<OrderRequest, "months">): boolean {
  return terms.months.some((month) => month.price !== "");
}

/** Whether a quantity is given, for the whole order or for every month. */
export function hasQuantity(terms: PricedTerms): boolean {
  return terms.months.length > 0 ? terms.months.every((month) => month.quantity.trim()) : !!terms.quantity;
}

/** A quantity of this order. Where volumes vary by month it is worked out, so it is rounded to be read. */
export function orderQuantity(terms: PricedTerms, quantity: string): string {
  const isWorkedOut = terms.months.length > 0 && quantity !== "" && Number.isFinite(Number(quantity));
  return formatQuantity(isWorkedOut ? String(Math.round(Number(quantity) * 100) / 100) : quantity);
}

/** A price of this order. The average of the months' own prices is worked out, so it is rounded to be read. */
export function orderPrice(terms: Pick<OrderRequest, "months">, price: string): string {
  return hasMonthPrices(terms) && Number(price) ? String(Math.round(Number(price) * 10_000) / 10_000) : price;
}

/** "10,000 MMBtu", or for volumes that vary "15,000 MMBtu/month on average". */
export function quantityText(terms: PricedTerms): string {
  const text = `${orderQuantity(terms, terms.quantity)} ${terms.unit}`;
  // A plain unit such as MMBtu is the whole amount; the others are how much each hour, day or month
  const isRate = terms.unit.includes("/") || /^(MW|lots?)$/i.test(terms.unit);
  if (terms.months.length === 0) return text;
  return `${text} ${isRate ? "on average" : "in total"}`;
}
