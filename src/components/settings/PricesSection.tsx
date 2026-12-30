import type { ReactNode } from "react";
import { useSettings } from "@/api/hooks";
import type { RateInUse } from "@/api/types";
import Loaded from "./Loaded";
import SettingsTable from "./SettingsTable";

const DAY = 24 * 60 * 60 * 1000;

/** When a value was set. One more than a day old is pointed out: the credit check still relies on it. */
function When({ rate, now }: { rate: RateInUse; now: number }) {
  if (rate.source === "none") return "—";
  if (rate.source === "settings") return "When the platform was started";
  const days = Math.floor((now - new Date(rate.updated_at).getTime()) / DAY);
  const at = new Date(rate.updated_at).toLocaleString();
  if (days < 1) return at;
  return (
    <span className="text-amber-600">
      {at} ({days} {days === 1 ? "day" : "days"} ago)
    </span>
  );
}

function line(rate: RateInUse, now: number): ReactNode[] {
  return [
    rate.name,
    rate.value === null ? (
      <span className="text-amber-600">No price: market orders are refused</span>
    ) : (
      <span className="font-semibold text-slate-900 tabular-nums">
        {rate.value} {rate.unit}
      </span>
    ),
    { set: rate.set_by || "Not recorded", settings: "The platform's settings", none: "—" }[rate.source],
    <When rate={rate} now={now} />,
  ];
}

export default function PricesSection() {
  const settings = useSettings();
  const lines = (rates: RateInUse[]) => rates.map((rate) => line(rate, settings.dataUpdatedAt));
  return (
    <Loaded query={settings}>
      {({ reference_prices, fx_rates }) => (
        <>
          <SettingsTable columns={["Product", "Reference price", "Set by", "When"]} rows={lines(reference_prices)} />
          <h3 className="font-semibold">Exchange rates</h3>
          {fx_rates.length > 0 ? (
            <SettingsTable columns={["Currencies", "Rate", "Set by", "When"]} rows={lines(fx_rates)} />
          ) : (
            <p className="text-sm text-slate-600">
              None. An order in another currency than the customer&apos;s credit limit is refused.
            </p>
          )}
        </>
      )}
    </Loaded>
  );
}
