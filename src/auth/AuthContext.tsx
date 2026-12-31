import { createContext, useContext, useState, useCallback, useEffect, useLayoutEffect, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useUserEntitlements } from "@/api/hooks";
import { ApiError, ensureFreshToken, setAuthHeaders, setTokenRenewal, setUnauthorizedHandler } from "@/api/client";
import { creditWs } from "@/api/websocket";
import type { UserEntitlements } from "@/api/types";
import { endProviderSession, renewLogin, SignInRefused } from "./oidc";

/**
 * Authentication mode.
 *
 * - "dev"  — built-in test accounts (demo, admin, sales1) for local development
 * - "sso"  — OpenID Connect sign-in (see ./oidc.ts). The callback route exchanges the
 *            provider's code for an access token and asks the API who the user is.
 *
 * Set via VITE_AUTH_MODE env var. Without it the dev server uses "dev" and a build uses "sso", so that nobody is
 * given an app without sign-in because a setting was forgotten.
 */
export type AuthMode = "dev" | "sso";

interface SignInOptions {
  userId: string;
  displayName?: string;
  token?: string;
  refreshToken?: string;
  idToken?: string;
  expiresAt?: number;
}

export interface AuthState {
  /** Current auth mode */
  mode: AuthMode;
  /** Authenticated user ID (empty string if not signed in) */
  userId: string;
  /** Display name for the user */
  displayName: string;
  /** SSO token (opaque to the UI — passed to API as Bearer token) */
  token: string;
  /** Sign in with a user ID (dev mode) or a verified SSO token */
  signIn: (opts: SignInOptions) => void;
  /** Sign out and clear session */
  signOut: () => void;
  /** Entitlements loaded from the backend */
  entitlements: UserEntitlements | undefined;
  /** Whether the user is signed in but has not been given a role, without which the API refuses everything */
  hasNoRole: boolean;
  /** Whether entitlements are still loading */
  isLoading: boolean;
  /** Whether the user is fully authenticated */
  isAuthenticated: boolean;
}

const AUTH_MODE = (import.meta.env.VITE_AUTH_MODE || (import.meta.env.DEV ? "dev" : "sso")) as AuthMode;

const SESSION_KEY = "oms_session";

interface StoredSession {
  userId: string;
  displayName: string;
  token: string;
  /** Gets the next token without asking the user again; empty if it cannot be renewed */
  refreshToken: string;
  /** Shows the provider whose session to end when signing out */
  idToken: string;
  /** Epoch milliseconds after which the token is no longer used; 0 if unknown or not applicable */
  expiresAt: number;
}

// Renew this long before the token expires, or half way through one that does not last that long
const RENEW_BEFORE_MS = 60_000;

const SIGNED_OUT: StoredSession = { userId: "", displayName: "", token: "", refreshToken: "", idToken: "", expiresAt: 0 };

// A token lasts only as long as the browser tab; a dev-mode user ID is remembered across restarts
const storage = AUTH_MODE === "sso" ? sessionStorage : localStorage;

function loadSession(): StoredSession {
  let session = SIGNED_OUT;
  try {
    const raw = storage.getItem(SESSION_KEY);
    if (raw) session = { ...SIGNED_OUT, ...(JSON.parse(raw) as Partial<StoredSession>) };
  } catch { /* ignore corrupt storage */ }

  // One that can be renewed is, before the first request
  const expired = !session.refreshToken && session.expiresAt > 0 && session.expiresAt <= Date.now();
  // In sso mode a session is only a session if it has a token
  if (expired || (AUTH_MODE === "sso" && !session.token)) session = SIGNED_OUT;

  // Before the first render, so that no request goes out without its credentials
  setAuthHeaders(session.userId, session.token);
  return session;
}

function renewalTime(expiresAt: number): number {
  const left = expiresAt - Date.now();
  return expiresAt - Math.min(RENEW_BEFORE_MS, Math.max(left / 2, 0));
}

function saveSession(session: StoredSession) {
  storage.setItem(SESSION_KEY, JSON.stringify(session));
}

function clearSession() {
  storage.removeItem(SESSION_KEY);
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<StoredSession>(loadSession);

  const queryClient = useQueryClient();

  const { data: entitlements, isLoading, error } = useUserEntitlements(session.userId);

  const applySession = useCallback((next: StoredSession) => {
    setAuthHeaders(next.userId, next.token);
    creditWs.disconnect(); // reconnects with the new credentials when next used
    queryClient.clear(); // what the last person was shown may not be for the next one
    setSession(next);
  }, [queryClient]);

  const signIn = useCallback(
    (opts: SignInOptions) => {
      const next: StoredSession = {
        userId: opts.userId,
        displayName: opts.displayName || opts.userId,
        token: opts.token ?? "",
        refreshToken: opts.refreshToken ?? "",
        idToken: opts.idToken ?? "",
        expiresAt: opts.expiresAt ?? 0,
      };
      saveSession(next);
      applySession(next);
    },
    [applySession],
  );

  /** The session is over, but nobody asked for that: the provider may sign the same person straight back in */
  const endSession = useCallback(() => {
    clearSession();
    applySession(SIGNED_OUT);
  }, [applySession]);

  const signOut = useCallback(() => {
    endSession();
    if (AUTH_MODE === "sso") void endProviderSession(session.idToken);
  }, [endSession, session.idToken]);

  // If the API stops accepting the token, or it reaches its expiry, ask the user to sign in again
  useEffect(() => {
    setUnauthorizedHandler(endSession);
    return () => setUnauthorizedHandler(null);
  }, [endSession]);

  // Children fetch in their own effects, which run before this component's, so renewal is set up in a
  // layout effect: those all run first
  useLayoutEffect(() => {
    const { refreshToken, expiresAt } = session;
    if (!refreshToken || !expiresAt) {
      setTokenRenewal(null);
      return;
    }
    let current = true;
    let renewing: Promise<void> | null = null; // a refresh token may work only once, so requests share one renewal

    async function renew() {
      try {
        const next = await renewLogin(refreshToken);
        if (!current) return;
        const renewed = {
          ...session,
          token: next.accessToken,
          refreshToken: next.refreshToken,
          idToken: next.idToken || session.idToken,
          expiresAt: next.expiresAt,
        };
        saveSession(renewed);
        setAuthHeaders(renewed.userId, renewed.token);
        setSession(renewed); // open connections are left alone: the API closes them when the old token expires
      } catch (err) {
        // If the provider could not be reached, the token in hand is good until it expires
        if (current && (err instanceof SignInRefused || expiresAt <= Date.now())) endSession();
      }
    }

    const renewAt = renewalTime(expiresAt);
    setTokenRenewal(() => (renewing ??= renew().finally(() => (renewing = null))), renewAt);
    const timer = setTimeout(() => void ensureFreshToken(), Math.max(renewAt - Date.now(), 0));
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [session, endSession]);

  useEffect(() => {
    if (!session.token || !session.expiresAt || session.refreshToken) return;
    const timer = setTimeout(endSession, Math.max(session.expiresAt - Date.now(), 0));
    return () => clearTimeout(timer);
  }, [session.token, session.refreshToken, session.expiresAt, endSession]);

  const value: AuthState = {
    mode: AUTH_MODE,
    userId: session.userId,
    displayName: session.displayName,
    token: session.token,
    signIn,
    signOut,
    entitlements,
    hasNoRole: AUTH_MODE === "sso" && error instanceof ApiError && error.status === 404,
    isLoading,
    isAuthenticated: !!session.userId && !!entitlements,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

// The hook lives beside its provider; fast refresh reloads this file in full, which is fine
// eslint-disable-next-line react-refresh/only-export-components
export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
