import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatCurrency(
  amount: number,
  currency = "USD",
): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatPercent(value: number): string {
  return `${value.toFixed(1)}%`;
}

/** "100000" -> "100,000". Text that is not a number is shown as it is. */
export function formatQuantity(quantity: string): string {
  const value = Number(quantity);
  return quantity.trim() && Number.isFinite(value) ? value.toLocaleString("en-US", { maximumFractionDigits: 10 }) : quantity;
}
