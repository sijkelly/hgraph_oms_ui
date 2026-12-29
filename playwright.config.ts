import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { defineConfig, devices } from "@playwright/test";

/**
 * Browser tests against the real API, which they start themselves with a new, empty database.
 *
 * They need hgraph_platform_tools set up beside this repository (see its CLAUDE.md), or
 * HGRAPH_BACKEND_DIR pointing at it. The ports are not the development ones, so the tests can
 * run while you work.
 */
const API_PORT = 8010;
const UI_PORT = 5183;

const backendDir = path.resolve(process.env.HGRAPH_BACKEND_DIR ?? "../hgraph_platform_tools");

// This file is loaded again by every test worker; only the main process starts the servers
const isWorker = process.env.TEST_WORKER_INDEX !== undefined;
const dbDir = isWorker ? "" : mkdtempSync(path.join(tmpdir(), "oms-e2e-"));
const seed = path.resolve("e2e/seed.py");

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
    {
      command: `uv run --no-sync python "${seed}" "${dbDir}" && uv run --no-sync hgraph-tools serve --port ${API_PORT} --db-dir "${dbDir}"`,
      cwd: backendDir,
      url: `http://localhost:${API_PORT}/api/v1/health`,
      reuseExistingServer: false,
      timeout: 120_000,
      env: {
        ENTITLEMENTS_DB_PATH: path.join(dbDir, "entitlements.db"),
        API_ENFORCE_ENTITLEMENTS: "true",
        AUTH_MODE: "header",
        // What the credit check values a market order at
        CREDIT_REFERENCE_PRICES: "Henry Hub Natural Gas=3.5",
        // Blank, so that a developer's own .env cannot point the tests at real systems
        DATABASE_URL: "",
        TENANT_ID: "",
        TRADE_KAFKA_TOPIC: "",
        TRADE_OUTPUT_DIR: "",
        ANTHROPIC_API_KEY: "",
      },
    },
    {
      command: `npx vite --port ${UI_PORT} --strictPort`,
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
