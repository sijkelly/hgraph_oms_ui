import type { ReactNode } from "react";
import { useSettings } from "@/api/hooks";
import type { TradingRules } from "@/api/types";
import Loaded from "./Loaded";
import SettingsTable from "./SettingsTable";

const APPROVERS: Record<string, string> = { senior_management: "senior management" };

function lines(rules: TradingRules): ReactNode[][] {
  const approvers = rules.override_approvals.map((name) => APPROVERS[name] ?? name);
  const chosen = "Yes, by whoever runs the platform";
  const always = "No";
  return [
    [
      "A customer has no credit limit",
      approvers.length > 0 ? `Hold the order until these all approve it: ${approvers.join(", ")}` : "Refuse the order",
      chosen,
    ],
    [
      "An order is bigger than the credit left",
      rules.limit_extensions ? "Hold it, so that credit can be asked for more room" : "Refuse the order",
      chosen,
    ],
    ["One person enters and fills the same order", rules.self_fill_allowed ? "Allowed" : "Not allowed", chosen],
    ["Market orders are valued at", `Reference price plus ${Number((rules.market_order_buffer * 100).toFixed(2))}%`, chosen],
    [
      "People are held to their roles",
      rules.entitlements_enforced ? (
        "Yes"
      ) : (
        <span className="text-red-700">No. Anyone can enter and change orders, so this must not be used for real trading</span>
      ),
      chosen,
    ],
    [
      "Reading customer messages",
      rules.ai_reading ? "Built-in rules first, then AI for what they cannot read" : "Built-in rules, no AI",
      chosen,
    ],
    ["A fill is worse than the limit price", "Refused", always],
    ["An AI agent placing an order", "Never. It drafts, and a person confirms", always],
  ];
}

export default function RulesSection() {
  return (
    <Loaded query={useSettings()}>
      {({ rules }) => <SettingsTable columns={["When", "The platform does this", "Can it be changed?"]} rows={lines(rules)} />}
    </Loaded>
  );
}
