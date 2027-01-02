import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { defineConfig, devices } from "@playwright/test";

/**
 * Browser tests against the real API, which they start themselves with new, empty databases.
 *
 * They need hgraph_platform_tools set up beside this repository (see its CLAUDE.md), or
 * HGRAPH_BACKEND_DIR pointing at it. The ports are not the development ones, so the tests can
 * run while you work.
 *
 * There are two APIs: one with the default settings, and one with credit overrides and limit
 * extensions switched on, which credit.spec.ts sends its requests to.
 */
const API_PORT = 8010;
const CREDIT_OPTIONS_API_PORT = 8011; // also in e2e/credit.spec.ts
const UI_PORT = 5183;

const backendDir = path.resolve(process.env.HGRAPH_BACKEND_DIR ?? "../hgraph_platform_tools");
const seed = path.resolve("e2e/seed.py");

// This file is loaded again by every test worker; only the main process starts the servers
const isWorker = process.env.TEST_WORKER_INDEX !== undefined;

function api(port: number, settings: Record<string, string> = {}) {
  const dbDir = isWorker ? "" : mkdtempSync(path.join(tmpdir(), "oms-e2e-"));
  return {
    command: `uv run --no-sync python "${seed}" "${dbDir}" && uv run --no-sync hgraph-tools serve --port ${port} --db-dir "${dbDir}"`,
    cwd: backendDir,
    url: `http://localhost:${port}/api/v1/health`,
    reuseExistingServer: false,
    timeout: 120_000,
    env: {
      PRODUCTS_FILE: path.join(dbDir, "products.json"), // written by seed.py
      ENTITLEMENTS_DB_PATH: path.join(dbDir, "entitlements.db"),
      API_ENFORCE_ENTITLEMENTS: "true",
      ORDER_ALLOW_SELF_FILL: "",
      AUTH_MODE: "header",
      // What the credit check values a market order at
      CREDIT_REFERENCE_PRICES: "Henry Hub Natural Gas=3.5;Henry Hub Physical Index=4;Waha Basis=2.5",
      // Blank, so that a developer's own .env cannot point the tests at real systems
      CREDIT_OVERRIDE_APPROVALS: "",
      CREDIT_LIMIT_EXTENSIONS: "",
      CREDIT_SYSTEM_KAFKA_TOPIC: "",
      CREDIT_OFFICER_EMAIL: "",
      KAFKA_BOOTSTRAP_SERVERS: "localhost:1", // nothing listens there
      DATABASE_URL: "",
      TENANT_ID: "",
      TRADE_KAFKA_TOPIC: "",
      TRADE_OUTPUT_DIR: "",
      AI_PROVIDER: "", // no AI model, whatever the machine is set up with
      ...settings,
    },
  };
}

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: 0,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    ...devices["Desktop Chrome"],
    viewport: { width: 1440, height: 1000 },
    baseURL: `http://localhost:${UI_PORT}`,
    trace: "retain-on-failure",
  },
  webServer: [
    api(API_PORT),
    api(CREDIT_OPTIONS_API_PORT, {
      CREDIT_OVERRIDE_APPROVALS: "compliance,credit,senior_management",
      CREDIT_LIMIT_EXTENSIONS: "true",
      CREDIT_SYSTEM_KAFKA_TOPIC: "e2e.credit",
    }),
    {
      // Vite otherwise refuses to start while `npm run dev` is running
      command: `npx vite --port ${UI_PORT} --strictPort --bypass-lock`,
      url: `http://localhost:${UI_PORT}`,
      reuseExistingServer: false,
      env: {
        API_PROXY_TARGET: `http://localhost:${API_PORT}`,
        VITE_API_BASE_URL: "",
        VITE_AUTH_MODE: "dev",
      },
    },
  ],
});
