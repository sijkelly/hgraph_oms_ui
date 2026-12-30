import { cn } from "@/lib/utils";
import type { Tone } from "./deskRows";

const tones: Record<Tone, string> = {
  act: "bg-amber-400 text-[#241700]",
  problem: "bg-[#b3261e] text-[#ffffff]",
  done: "bg-[#1f6b41] text-[#ffffff]",
  underway: "bg-[#34444e] text-[#ffffff]",
};

export default function DeskStatus({ label, tone }: { label: string; tone: Tone }) {
  return (
    <span className={cn("block w-fit min-w-20 rounded-sm px-2 py-1 text-xs font-semibold whitespace-nowrap", tones[tone])}>
      {label}
    </span>
  );
}
