import { usePlatformStatus } from "@/api/hooks";
import DeskStatus from "@/components/desk/DeskStatus";
import Loaded from "./Loaded";
import SettingsTable from "./SettingsTable";

const PARTS: Record<string, { name: string; working: string }> = {
  order_engine: { name: "Order engine", working: "Orders can be entered, accepted and filled." },
  database: { name: "Database", working: "Every order and change is being saved." },
};

const notBuilt = <DeskStatus label="Not available" tone="underway" />;

export default function StatusSection() {
  return (
    <Loaded query={usePlatformStatus()}>
      {({ checks, needs_attention }) => (
        <>
          <SettingsTable
            columns={["Part", "Now", "What it means"]}
            rows={[
              ...checks.map(({ name, ok, detail }) => [
                PARTS[name]?.name ?? name,
                <DeskStatus label={ok ? "Working" : "Not working"} tone={ok ? "done" : "problem"} />,
                ok ? (PARTS[name]?.working ?? detail) : detail,
              ]),
              ["Live market prices", notBuilt, "Not built yet. Market orders are valued at the reference prices."],
              ["Chat messages", notBuilt, "Not built yet. Messages have to be pasted in."],
            ]}
          />
          <h3 className="font-semibold">Needs someone&apos;s attention</h3>
          {needs_attention.length > 0 ? (
            <ul aria-label="Needs attention" className="space-y-2 text-sm">
              {needs_attention.map((text) => (
                <li key={text} className="rounded-md border border-amber-200 bg-amber-50 px-4 py-3">
                  {text}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-slate-600">Nothing at the moment.</p>
          )}
        </>
      )}
    </Loaded>
  );
}
