import { NavLink } from "react-router-dom";
import {
  LayoutDashboard,
  CreditCard,
  Users,
  Briefcase,
  Handshake,
  Settings,
  ShieldCheck,
  LogOut,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useCreditOptions, useOrders, usePriceRequests, useProposals } from "@/api/hooks";
import { creditChoices, hasCreditOptions } from "@/components/credit/creditChoices";
import { isPriceWaiting, isToConfirm } from "@/components/desk/deskRows";
import Alerts from "@/components/alerts/Alerts";
import { useAuth } from "@/auth/AuthContext";
import { isTrader } from "@/auth/isTrader";

const links = [
  { to: "/", label: "Desk", icon: LayoutDashboard },
  { to: "/credit", label: "Credit", icon: CreditCard },
  { to: "/credit-approvals", label: "Credit Approvals", icon: ShieldCheck },
  { to: "/trades", label: "Trades", icon: Handshake },
  { to: "/parties", label: "Counterparties", icon: Users },
  { to: "/portfolios", label: "Portfolios", icon: Briefcase },
  { to: "/settings", label: "Settings", icon: Settings },
];

export default function Sidebar() {
  const { displayName, entitlements, signOut, userId } = useAuth();
  const { data: proposals = [] } = useProposals();
  const { data: priceRequests = [] } = usePriceRequests();
  const { data: creditOptions } = useCreditOptions();
  const showCredit = !isTrader(entitlements);
  const showApprovals = showCredit && hasCreditOptions(creditOptions);
  const { data: orders = [] } = useOrders(showApprovals);

  // What is waiting for a decision, per link
  const waiting: Record<string, number> = {
    "/":
      proposals.filter((p) => isToConfirm(p, userId, entitlements)).length +
      priceRequests.filter((r) => isPriceWaiting(r, userId, entitlements)).length,
    "/credit-approvals": orders.filter(
      (o) => creditChoices(o, creditOptions, userId, entitlements).isWaitingForUser,
    ).length,
  };

  const shown = links.filter(
    ({ to }) => (to !== "/credit" || showCredit) && (to !== "/credit-approvals" || showApprovals),
  );

  return (
    <aside className="w-56 shrink-0 bg-[var(--color-sidebar-bg)] text-[var(--color-sidebar-text)] flex flex-col">
      <div className="px-5 py-4 text-lg font-semibold tracking-tight border-b border-white/10">
        hgraph OMS
      </div>

      <nav className="flex-1 overflow-y-auto py-3">
        {shown.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            end={to === "/"}
            className={({ isActive }) =>
              cn(
                "flex items-center gap-3 px-5 py-2.5 text-sm transition-colors",
                isActive
                  ? "bg-[var(--color-primary)] text-white"
                  : "hover:bg-[var(--color-sidebar-hover)]",
              )
            }
          >
            <Icon size={18} />
            {label}
            {waiting[to] > 0 && (
              <span
                aria-label={`${waiting[to]} waiting`}
                className="ml-auto rounded-full bg-amber-400 px-2 text-xs font-semibold text-white"
              >
                {waiting[to]}
              </span>
            )}
          </NavLink>
        ))}
      </nav>

      <Alerts key={userId} />

      {/* User info */}
      <div className="border-t border-white/10 px-5 py-3">
        <div className="space-y-1">
          <div className="text-xs text-slate-400">Signed in as</div>
          <div className="text-sm font-medium truncate">{displayName}</div>
          {entitlements && (
            <div className="text-xs text-slate-500">{entitlements.role}</div>
          )}
          <button
            onClick={signOut}
            className="flex items-center gap-1 text-xs text-slate-500 hover:text-slate-900 mt-1"
          >
            <LogOut size={12} />
            Sign out
          </button>
        </div>
      </div>
    </aside>
  );
}
