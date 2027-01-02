# AI Helper

**Last Updated:** 2026-12-29
**Purpose:** Quick-start reference for development sessions on the hgraph_oms_ui project.

---

## Project Overview

### What is hgraph_oms_ui?

A React + TypeScript frontend for the hgraph Order Management System. Provides credit dashboards,
order entry (structured form, chat paste, natural language), order blotters, counterparty/portfolio
views, and entitlements-based auth. Runs as a web app, Electron desktop app, and PWA mobile app.

The backend API lives in the [hgraph_platform_tools](https://github.com/sijkelly/hgraph_platform_tools)
repo (`hgraph_api` package) and serves REST + WebSocket endpoints on port 8000.

### Key Principles

1. **TypeScript strict mode** — `strict: true` in tsconfig, no `any` types.
2. **Path alias** — use `@/` to import from `src/` (e.g. `import Card from "@/components/shared/Card"`).
3. **Functional components only** — no class components, use hooks for state and effects.
4. **React Query for data fetching** — all API calls go through hooks in `src/api/hooks.ts`.
5. **Tailwind CSS v4** — utility-first styling, no CSS modules or styled-components. The app is dark: the colour
   scales in `src/index.css` run from dark (50) to light (900), and `white` is the panel colour.
6. **Never report success before the API has answered** — show the API's reason when it refuses, and keep what
   the user typed. Use `describeError` from `src/api/client.ts` for failed changes.
7. **A person confirms an AI agent's proposal.** Never confirm or submit one automatically.
8. **No ETRM is hard-wired.** Customers use different ones (OpenLink, Allegro, Symphony...), so screens and code say
   "the ETRM" and never a product's name.
9. **Nothing is shown without signing in.** Every page goes inside `AuthGate`; only `/auth/callback` is outside it, and
   `e2e/signed-out.spec.ts` checks that. The `dev` mode picks a demo account and is for your own computer only: a
   build uses company sign-in unless told otherwise, and an API without sign-in answers only its own computer.
10. **Type-check, lint, build and browser tests must all pass** — CI (`.github/workflows/ci.yml`) runs them on
   every pull request.

---

## First Time Setup

```bash
# 1. Install dependencies
npm install

# 2. Start the backend API (in the hgraph_platform_tools repo)
cd ../hgraph_platform_tools
uv run hgraph-tools serve --port 8000 --db-dir ./data/

# 3. Start the dev server (in this repo)
npm run dev
# Opens at http://localhost:5173 — Vite proxies /api and /ws to localhost:8000
```

---

## Development Commands

```bash
# Dev server with hot reload
npm run dev

# Type-check (no emit)
npx tsc --noEmit

# Production build
npm run build

# Preview production build
npm run preview

# Lint
npm run lint

# Browser tests (see Testing)
npm run test:e2e

# Sign-in tests, against Keycloak in Docker
npm run test:sso

# Electron desktop (dev)
npm run electron:dev

# Electron desktop (build)
npm run electron:build
```

---

## Testing

The Playwright tests in `e2e/` drive the app against the real API, from order entry to booked trade. They start the
API and a dev server themselves, on ports 8010 and 5183, with a new database in a temporary directory and
entitlements enforced. A second API on port 8011 has credit overrides and limit extensions switched on;
`e2e/credit.spec.ts` sends its requests there. They never call an AI model or Kafka.

They need the backend set up beside this repository (`uv sync --extra dev` in `../hgraph_platform_tools`; set
`HGRAPH_BACKEND_DIR` if it is elsewhere) and, once, `npx playwright install chromium`.

`e2e/seed.py` creates the users, one counterparty with a $50m credit limit and one with none. Whoever enters an order
cannot fill it, so tests enter and fill as different users. In CI the backend is its `main` branch,
so a backend change that breaks the screens fails here.

`npm run test:sso` runs the sign-in tests in `e2e-sso/` against a real identity provider: Keycloak, which it starts
in Docker. Its tokens last 20 seconds, so that the tests see them renewed.

---

## Project Structure

```
hgraph_oms_ui/
├── CLAUDE.md                           # This file
├── package.json                        # Dependencies and scripts
├── vite.config.ts                      # Vite + React + Tailwind + proxy config
├── tsconfig.app.json                   # TypeScript config (strict, @/ alias)
├── playwright.config.ts                # Browser tests: starts the API and the dev server
├── e2e/                                # Browser tests, their helpers and seed data
├── playwright.sso.config.ts, e2e-sso/  # Sign-in tests against Keycloak
├── index.html                          # Entry HTML with PWA manifest + service worker
├── electron/                           # Electron desktop wrapper
│   ├── main.cjs                        # Main process (window, tray, shortcuts)
│   └── preload.cjs                     # Context bridge
├── public/                             # Static assets
│   ├── manifest.json                   # PWA manifest
│   ├── sw.js                           # Service worker
│   └── icon-192.svg                    # App icon
└── src/
    ├── main.tsx                        # App entry point
    ├── App.tsx                         # Routes + QueryClient + AuthProvider
    ├── index.css                       # Tailwind v4 import + CSS custom properties
    ├── api/                            # Backend communication
    │   ├── client.ts                   # HTTP fetch wrapper (get, post, patch)
    │   ├── types.ts                    # TypeScript interfaces matching API schemas
    │   ├── hooks.ts                    # React Query hooks for all endpoints
    │   ├── websocket.ts               # WebSocketManager with auto-reconnect
    │   └── useWebSocket.ts            # useCreditWebSocket React hook
    ├── auth/                           # Authentication
    │   ├── AuthContext.tsx             # AuthProvider: session, sign-in/out, dev or sso mode
    │   ├── AuthGate.tsx               # App-level gate: login screen until signed in
    │   ├── LoginPrompt.tsx            # Demo accounts (dev) or "Sign in with SSO" (sso)
    │   ├── oidc.ts                    # OpenID Connect sign-in (authorization code + PKCE)
    │   ├── SSOCallback.tsx            # /auth/callback: exchanges the code, asks the API who the user is
    │   ├── isTrader.ts                # Traders are not shown credit
    │   └── RequireAuth.tsx            # Action-level permission gate
    ├── components/
    │   ├── layout/
    │   │   ├── AppShell.tsx           # Flex layout with Sidebar + Outlet + shortcuts
    │   │   └── Sidebar.tsx            # Nav links + user info + sign out
    │   ├── alerts/                    # In the sidebar: what has just come up for this user on the desk
    │   │   ├── Alerts.tsx             # The alerts, and whether they make a sound
    │   │   ├── useAlerts.ts           # New since sign-in, by each desk row's alertKey
    │   │   └── announce.ts            # The sound, and the computer's own pop-up without the customer's name
    │   ├── credit/
    │   │   ├── CreditSummary.tsx      # Utilization cards with progress bars
    │   │   ├── CreditLimitsTable.tsx  # Limits table
    │   │   ├── CreditBlotter.tsx      # Perspective grid wrapper
    │   │   ├── CreditHold.tsx         # Why an order is on hold; approvals and limit extension
    │   │   ├── CreditDecisionForm.tsx # Reason + decision buttons
    │   │   ├── CreditLeft.tsx         # What an order takes from credit and leaves; not shown to traders
    │   │   ├── CreditMessages.tsx     # Messages to credit and their delivery
    │   │   └── creditChoices.ts       # What a user can decide (the API checks the same rules)
    │   ├── desk/
    │   │   ├── deskRows.ts            # Orders + drafts + price requests + trades -> list lines, and who must act (pure)
    │   │   ├── DeskList.tsx           # The list, with its views and counts
    │   │   ├── DeskPanel.tsx          # The order or draft picked, and what this user can do
    │   │   ├── Terms.tsx              # The terms of an order, draft or price request
    │   │   ├── OrderFills.tsx         # An order's fills, with a link to them on the Trades page
    │   │   ├── DeskPosition.tsx       # Position in lots: underlyings down, months across, for traders
    │   │   ├── DeskLimits.tsx         # Futures and listed options against exchange limits, for the whole firm if it reports
    │   │   ├── LimitCell.tsx, Net.tsx # A position with its limit; a figure in lots, plus or minus
    │   │   ├── positionGrid.ts        # Positions -> the lines and months of that grid (pure)
    │   │   ├── DeskStatus.tsx         # Status in colour: amber act, red problem, green done, grey under way
    │   │   └── Side.tsx               # Buy or Sell in its colour
    │   ├── orders/
    │   │   ├── OrderFields.ts         # Shared types, constants, parser result -> form
    │   │   ├── describeTerms.ts       # Strike, volumes and prices of an order in words (pure)
    │   │   ├── tenor.ts               # "Feb 2027 to Nov 2027" -> its days and months, as the API reads them (pure)
    │   │   ├── TenorPicker.tsx        # A month, strip, quarter, year, picked months or any dates
    │   │   ├── MonthsEditor.tsx       # Type a volume, and maybe a price, for each month of a strip
    │   │   ├── MonthTable.tsx         # The same, to read
    │   │   ├── StructuredOrderForm.tsx # Full form with confidence indicators
    │   │   ├── ChatPasteEntry.tsx     # Paste + parse mode
    │   │   ├── NLPOrderEntry.tsx      # Natural language, read when submitted
    │   │   ├── OrderTicket.tsx        # Tabbed container (3 entry modes)
    │   │   ├── SubmittedNotice.tsx    # What happens next to an order just entered
    │   │   ├── OrderActions.tsx       # Accept/reject/amend/fill/cancel, as the user's role allows
    │   │   ├── FillForm.tsx           # Record a fill (safe to retry: one fill ID per fill)
    │   │   └── AmendForm.tsx          # Change quantity and price
    │   ├── prices/                    # Sales asks a trader for a price, and orders at the answer
    │   │   ├── AskForPrice.tsx        # Under the order form, for Sales
    │   │   ├── PriceRequestDetail.tsx # Where a request stands, on the desk's panel
    │   │   ├── AnswerPriceRequest.tsx # A trader's price and how long it stands, or a refusal
    │   │   └── TakeQuote.tsx          # Order at the price seen, ask again or withdraw
    │   ├── proposals/
    │   │   ├── DraftDetail.tsx        # A draft on the desk's panel, to read or to change
    │   │   ├── DraftSource.tsx        # The message a draft was read from, and what was changed from it
    │   │   ├── termChanges.ts, ChangedTerms.tsx # What differs between two sets of terms (pure), and a list of it
    │   │   └── ProposalActions.tsx    # Confirm, change or dismiss
    │   ├── trades/
    │   │   ├── TradeTable.tsx         # Trades, and who may change them
    │   │   ├── TradeRow.tsx           # One trade: its status, buttons and open form
    │   │   ├── CorrectTradeForm.tsx   # Change quantity, price, portfolio or book, with a reason
    │   │   ├── CancelTradeForm.tsx    # Take a trade away, with a reason
    │   │   ├── TradeHistory.tsx       # Every version of a trade
    │   │   ├── BookingStatus.tsx      # Booked, failed, cancelled or not needed
    │   │   └── DeliveryStatus.tsx     # Whether the ETRM has it, and its deal number or refusal
    │   ├── parties/
    │   │   └── EntityDetail.tsx       # Entity profile with credit + relationships
    │   ├── portfolios/
    │   │   └── PortfolioDetail.tsx    # Portfolio info + book hierarchy
    │   ├── settings/                  # One section each; SettingsTable and Loaded are shared
    │   │   ├── StatusSection.tsx, PeopleSection.tsx, ProductsSection.tsx
    │   │   ├── PricesSection.tsx, RulesSection.tsx, ChangesSection.tsx
    │   │   ├── ChangeRateForm.tsx, ChangeRoleForm.tsx  # For administrators
    │   │   └── roles.ts               # What a role allows, in words
    │   └── shared/
    │       ├── Card.tsx               # Reusable card component
    │       ├── Field.tsx              # Label and value
    │       ├── Notice.tsx             # Error, warning and success messages
    │       ├── StatusBadge.tsx        # Color-coded status badges
    │       └── styles.ts              # Button and input class names
    ├── pages/                          # Route-level pages
    │   ├── DeskPage.tsx               # First screen: every order and draft, and the one picked
    │   ├── CreditPage.tsx
    │   ├── CreditApprovalsPage.tsx    # Shown only when overrides or extensions are switched on
    │   ├── TradesPage.tsx
    │   ├── PartiesPage.tsx
    │   ├── PortfoliosPage.tsx
    │   └── SettingsPage.tsx           # How the platform is set up, in plain words
    └── lib/                            # Utilities
        ├── utils.ts                   # cn(), formatCurrency(), formatPercent()
        ├── useSettled.ts              # A value once it has stopped changing
        └── shortcuts.ts               # Keyboard shortcut handler (F2, F5, Esc)
```

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Framework | React 19 + TypeScript |
| Build tool | Vite 8 |
| Styling | Tailwind CSS v4 (`@tailwindcss/vite` plugin) |
| Data fetching | TanStack React Query v5 |
| Routing | React Router v7 |
| Data grids | FINOS Perspective |
| Desktop | Electron |
| Mobile | PWA (manifest.json + service worker) |
| Icons | Lucide React |

## API Proxy

In development, Vite proxies API and WebSocket requests to the FastAPI backend:

- `/api/*` → `http://localhost:8000`
- `/ws/*` → `ws://localhost:8000`

This is configured in `vite.config.ts`; set `API_PROXY_TARGET` to proxy to another backend. In production, set `VITE_API_BASE_URL` to the backend origin.

## Authentication

Set with `VITE_AUTH_MODE` (see `.env.example`); it must match the backend's `AUTH_MODE`.

- **`dev`** (the dev server's default; backend `AUTH_MODE=header`) — pick a demo account. The user ID is sent as `X-User-Id`
  and remembered in `localStorage`.
- **`sso`** (a build's default; backend `AUTH_MODE=oidc`) — OpenID Connect authorization-code flow with PKCE. Set
  `VITE_OIDC_ISSUER` (same value as the backend's `OIDC_ISSUER`) and `VITE_OIDC_CLIENT_ID`, and register the
  app at the provider as a public (SPA) client with redirect URI `<origin>/auth/callback`. The access token
  is sent as a bearer token on API calls and as the subprotocol pair `["bearer", token]` on WebSockets, and
  is kept in `sessionStorage` only. The user ID comes from the backend (`GET /api/v1/me`), never from the URL.
  With a refresh token (kept there too) the access token is renewed a minute before it expires, so nobody loses
  an order they are typing; many providers only give one if `VITE_OIDC_SCOPE` has `offline_access`. Without one
  the user is signed out when the token expires. Signing out also ends the session at the provider, so that the
  next person at a shared computer cannot carry on as the last; register `<origin>/` as a sign-out redirect URI.
  What to set up at each provider is in `docs/sign-in.md` in hgraph_platform_tools.

## Keyboard Shortcuts (Electron)

| Key | Action |
|-----|--------|
| F2 | New order |
| F5 | Refresh |
| Esc | Close panel/modal |

## Conventions

- All API response types are defined in `src/api/types.ts` and must match the FastAPI Pydantic schemas.
- All data fetching uses React Query hooks from `src/api/hooks.ts` — never call `fetch` directly in components.
- Components are default-exported, one component per file.
- Use `@/` path alias for all imports from `src/`.
