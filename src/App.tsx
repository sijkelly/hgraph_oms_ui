import { BrowserRouter, Routes, Route } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AuthProvider } from "@/auth/AuthContext";
import AuthGate from "@/auth/AuthGate";
import SSOCallback from "@/auth/SSOCallback";
import AppShell from "@/components/layout/AppShell";
import CreditApprovalsPage from "@/pages/CreditApprovalsPage";
import CreditPage from "@/pages/CreditPage";
import DeskPage from "@/pages/DeskPage";
import OrdersPage from "@/pages/OrdersPage";
import PartiesPage from "@/pages/PartiesPage";
import PortfoliosPage from "@/pages/PortfoliosPage";
import ProposalsPage from "@/pages/ProposalsPage";
import SettingsPage from "@/pages/SettingsPage";
import TradesPage from "@/pages/TradesPage";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 5_000,
      retry: 1,
    },
  },
});

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            {/* SSO callback — must be outside the auth gate */}
            <Route path="/auth/callback" element={<SSOCallback />} />

            {/* All other routes require authentication */}
            <Route
              element={
                <AuthGate>
                  <AppShell />
                </AuthGate>
              }
            >
              <Route index element={<DeskPage />} />
              <Route path="credit" element={<CreditPage />} />
              <Route path="credit-approvals" element={<CreditApprovalsPage />} />
              <Route path="orders" element={<OrdersPage />} />
              <Route path="proposals" element={<ProposalsPage />} />
              <Route path="trades" element={<TradesPage />} />
              <Route path="parties" element={<PartiesPage />} />
              <Route path="portfolios" element={<PortfoliosPage />} />
              <Route path="settings" element={<SettingsPage />} />
            </Route>
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </QueryClientProvider>
  );
}
