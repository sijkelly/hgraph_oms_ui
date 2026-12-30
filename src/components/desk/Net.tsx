import { cn } from "@/lib/utils";

/** Above zero when long, below when short. "-0" is never shown: rounding is done first. */
export default function Net({ value }: { value: number }) {
  const net = Math.round(value * 100) / 100;
  return (
    <span className={cn("text-slate-400", net > 0 && "font-semibold text-blue-600", net < 0 && "font-semibold text-[#ffb57a]")}>
      {net > 0 && "+"}
      {(net || 0).toLocaleString("en-US", { maximumFractionDigits: 2 })}
    </span>
  );
}
