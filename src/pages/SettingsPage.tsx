import { useState } from "react";
import { useAuth } from "@/auth/AuthContext";
import ChangesSection from "@/components/settings/ChangesSection";
import PeopleSection from "@/components/settings/PeopleSection";
import PricesSection from "@/components/settings/PricesSection";
import ProductsSection from "@/components/settings/ProductsSection";
import RulesSection from "@/components/settings/RulesSection";
import StatusSection from "@/components/settings/StatusSection";
import { cn } from "@/lib/utils";

const SECTIONS = [
  {
    name: "Is everything working?",
    intro: "Checked every few seconds.",
    Content: StatusSection,
  },
  {
    name: "People and roles",
    intro: "What each person can do comes from their role.",
    Content: PeopleSection,
    action: "manage_settings",
  },
  {
    name: "Products",
    intro: "An order for anything not listed here is refused.",
    Content: ProductsSection,
  },
  {
    name: "Reference prices",
    intro: "Used to value market orders for the credit check. An old price makes that check wrong.",
    Content: PricesSection,
  },
  {
    name: "Trading and credit rules",
    intro: "What the platform does by itself.",
    Content: RulesSection,
  },
  {
    name: "What has been changed",
    intro: "Prices and roles changed on this screen, latest first.",
    Content: ChangesSection,
    action: "manage_settings",
  },
];

/** How this platform is set up, in plain words. An administrator can change prices and roles here. */
export default function SettingsPage() {
  const { entitlements } = useAuth();
  const canChange = entitlements?.allowed_actions.includes("manage_settings") ?? false;
  const sections = SECTIONS.filter(({ action }) => !action || entitlements?.allowed_actions.includes(action));
  const [name, setName] = useState(SECTIONS[0].name);
  const section = sections.find((s) => s.name === name) ?? sections[0];

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Settings</h1>
        <p className="text-sm text-slate-500">
          {canChange
            ? "You can change prices and roles here. Whoever runs the platform changes the rest."
            : "To read only. An administrator can change prices and roles."}
        </p>
      </div>
      <div className="flex flex-wrap items-start gap-6">
        <nav aria-label="Settings" className="flex flex-[1_1_200px] flex-col gap-1">
          {sections.map((option) => (
            <button
              key={option.name}
              onClick={() => setName(option.name)}
              aria-current={option === section ? "page" : undefined}
              className={cn(
                "min-h-11 rounded-md px-3 text-left text-sm",
                option === section ? "bg-[#22343f] font-semibold" : "text-slate-600 hover:bg-slate-50",
              )}
            >
              {option.name}
            </button>
          ))}
        </nav>
        <section aria-label={section.name} className="min-w-0 flex-[999_1_640px] space-y-4">
          <div>
            <h2 className="text-lg font-semibold">{section.name}</h2>
            <p className="text-sm text-slate-500">{section.intro}</p>
          </div>
          <section.Content />
        </section>
      </div>
    </div>
  );
}
