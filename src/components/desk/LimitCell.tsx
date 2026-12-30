import type { LimitUse } from "@/api/types";
import { cn } from "@/lib/utils";
import Net from "./Net";

const NEAR = 0.8; // of the limit

const lots = (value: number) => value.toLocaleString("en-US", { maximumFractionDigits: 1 });

/** A position, and under it what counts towards the exchange's limit: amber when near it, red at or over it. */
export default function LimitCell({ use }: { use: LimitUse }) {
  const used = Math.max(use.most_long, use.most_short, 0);
  const isFull = use.limit !== null && used > 0 && used >= use.limit;
  const isNear = use.limit !== null && used > 0 && used >= NEAR * use.limit;
  return (
    <>
      <Net value={use.net} />
      {use.limit !== null && (
        <span
          className={cn(
            "mt-0.5 block text-xs text-slate-500",
            isNear && "font-semibold text-amber-800",
            isFull && "font-semibold text-red-700",
          )}
        >
          {lots(used)} of {lots(use.limit)}
          {isFull ? <span className="block">Limit reached</span> : isNear && <span className="block">Near limit</span>}
          {use.is_spot && <span className="block font-normal">Spot month</span>}
        </span>
      )}
    </>
  );
}
