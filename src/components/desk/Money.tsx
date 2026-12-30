import { cn } from "@/lib/utils";

/** Money made, above zero, or lost, in whole units of its currency. */
export default function Money({ value }: { value: number }) {
  const amount = Math.round(value) || 0; // never "-0"
  return (
    <span className={cn("text-slate-400", amount > 0 && "font-semibold text-green-700", amount < 0 && "font-semibold text-red-700")}>
      {amount > 0 && "+"}
      {amount.toLocaleString("en-US")}
    </span>
  );
}
