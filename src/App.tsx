import { BrowserRouter, Navigate, Routes, Route } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AuthProvider } from "@/auth/AuthContext";
import AuthGate from "@/auth/AuthGate";
import SSOCallback from "@/auth/SSOCallback";
import AppShell from "@/components/layout/AppShell";
import CreditApprovalsPage from "@/pages/CreditApprovalsPage";
import CreditPage from "@/pages/CreditPage";
import DeskPage from "@/pages/DeskPage";
import PartiesPage from "@/pages/PartiesPage";
import PortfoliosPage from "@/pages/PortfoliosPage";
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
              {/* Pages the desk has replaced, for links people have saved */}
              <Route path="orders" element={<Navigate to="/" replace />} />
              <Route path="proposals" element={<Navigate to="/" replace />} />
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
