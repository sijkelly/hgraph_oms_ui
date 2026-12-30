import { cn } from "@/lib/utils";

/** Buy in blue and Sell in orange, which most colour-blind people can also tell apart. */
export default function Side({ side }: { side: string }) {
  return <span className={cn("font-bold", side === "Sell" ? "text-[#ffb57a]" : "text-blue-600")}>{side}</span>;
}
