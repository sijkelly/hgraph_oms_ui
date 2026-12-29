import type { ReactNode } from "react";
import { useAuth } from "./AuthContext";
import LoginPrompt from "./LoginPrompt";
import { primaryButton, secondaryButton } from "@/components/shared/styles";

/**
 * App-level authentication gate.
 *
 * Renders children only when the user is authenticated.
 * Otherwise shows the full-page login screen.
 */
export default function AuthGate({ children }: { children: ReactNode }) {
  const { userId, isLoading, hasNoRole, signOut } = useAuth();

  if (!userId) {
    return <LoginPrompt />;
  }

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <p className="text-sm text-slate-500">Loading...</p>
      </div>
    );
  }

  if (hasNoRole) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-slate-50">
        <div className="w-full max-w-md rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-lg font-semibold text-slate-900">No access yet</h2>
          <p className="text-sm text-slate-600 mt-2">
            You are signed in, but you have not been given a role. Ask your administrator for one, and give them
            this user ID:
          </p>
          <p className="mt-3 rounded-md bg-slate-100 px-3 py-2 font-mono text-sm break-all">{userId}</p>
          <div className="mt-4 flex gap-2">
            <button onClick={() => window.location.reload()} className={primaryButton}>
              Try again
            </button>
            <button onClick={signOut} className={secondaryButton}>
              Sign out
            </button>
          </div>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
