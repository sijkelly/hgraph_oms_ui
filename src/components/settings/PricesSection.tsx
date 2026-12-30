import { type ReactNode, useState } from "react";
import { useSettings } from "@/api/hooks";
import type { RateInUse, RateKind } from "@/api/types";
import { useAuth } from "@/auth/AuthContext";
import Notice from "@/components/shared/Notice";
import { secondaryButton } from "@/components/shared/styles";
import ChangeRateForm from "./ChangeRateForm";
import Loaded from "./Loaded";
import MonthPrices from "./MonthPrices";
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
  const { entitlements } = useAuth();
  const canChange = entitlements?.allowed_actions.includes("manage_settings") ?? false;
  const [editing, setEditing] = useState<{ kind: RateKind; rate: RateInUse } | null>(null);
  const [said, setSaid] = useState("");

  function edit(kind: RateKind, rate: RateInUse) {
    setSaid("");
    setEditing({ kind, rate });
  }

  const lines = (kind: RateKind, rates: RateInUse[]) =>
    rates.map((rate) => [
      ...line(rate, settings.dataUpdatedAt),
      ...(canChange
        ? [
            <button onClick={() => edit(kind, rate)} aria-label={`Change ${rate.name}`} className={secondaryButton}>
              Change
            </button>,
          ]
        : []),
    ]);
  const last = canChange ? [""] : [];

  return (
    <Loaded query={settings}>
      {({ reference_prices, month_prices, fx_rates }) => (
        <>
          {said && <Notice tone="success">{said}</Notice>}
          {editing && (
            <ChangeRateForm
              key={editing.rate.name}
              kind={editing.kind}
              rate={editing.rate}
              onDone={(changed) => {
                const all = [...changed.reference_prices, ...changed.fx_rates];
                const now = all.find((rate) => rate.name === editing.rate.name);
                setSaid(`${editing.rate.name} is now ${now?.value} ${now?.unit}`.trim() + ".");
                setEditing(null);
              }}
              onClose={() => setEditing(null)}
            />
          )}
          <SettingsTable columns={["Product", "Reference price", "Set by", "When", ...last]} rows={lines("prices", reference_prices)} />
          <MonthPrices prices={month_prices} products={reference_prices.map((rate) => rate.name)} canChange={canChange} />
          <h3 className="font-semibold">Exchange rates</h3>
          {fx_rates.length > 0 ? (
            <SettingsTable columns={["Currencies", "Rate", "Set by", "When", ...last]} rows={lines("fx-rates", fx_rates)} />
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
