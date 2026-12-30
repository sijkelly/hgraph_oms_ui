/** What each action lets a person do. One that is not here changes nothing in the platform yet. */
const ABILITIES: Record<string, string> = {
  view_data: "See orders, trades, credit and customers.",
  place_order: "Enter orders and confirm drafts.",
  execute_trade: "Accept, reject and fill orders.",
  correct_trade: "Correct and cancel trades.",
  approve_override_compliance: "Approve credit overrides for compliance.",
  approve_override_credit: "Approve credit overrides for credit.",
  approve_override_senior_management: "Approve credit overrides for senior management.",
  view_system_status: "See whether the platform is working.",
  manage_settings: "Change prices and roles.",
};

/** What a role's actions let someone do, in words. */
export function abilities(actions: string[]): string {
  if (actions.includes("draft_only")) return "Read and draft only. A person confirms every order.";
  // "all_permissions" is how the API lists the administrator's role among the roles
  if (actions.includes("all_permissions")) return "Everything except approving credit overrides.";
  const found = Object.keys(ABILITIES).filter((action) => actions.includes(action));
  return found.map((action) => ABILITIES[action]).join(" ") || "Nothing on these screens yet.";
}
