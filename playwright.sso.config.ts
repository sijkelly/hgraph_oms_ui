import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { defineConfig, devices } from "@playwright/test";

/**
 * Sign-in tests against a real identity provider: Keycloak, which they run in Docker with the realm in
 * e2e-sso/realm. Its access tokens last 20 seconds, so that the tests see them renewed.
 *
 * Otherwise like playwright.config.ts, on ports of their own.
 */
const API_PORT = 8012;
const UI_PORT = 5184; // also in the realm
const KEYCLOAK_PORT = 8181;
const ISSUER = `http://localhost:${KEYCLOAK_PORT}/realms/oms`;

const backendDir = path.resolve(process.env.HGRAPH_BACKEND_DIR ?? "../hgraph_platform_tools");
const isWorker = process.env.TEST_WORKER_INDEX !== undefined;
const dbDir = isWorker ? "" : mkdtempSync(path.join(tmpdir(), "oms-sso-"));

export default defineConfig({
  testDir: "./e2e-sso",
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
      command: [
        `docker run --rm --name oms-sso-keycloak -p 127.0.0.1:${KEYCLOAK_PORT}:8080`,
        `-v "${path.resolve("e2e-sso/realm")}:/opt/keycloak/data/import:ro"`,
        "keycloak/keycloak:26.8.4 start-dev --import-realm",
      ].join(" "),
      url: `${ISSUER}/.well-known/openid-configuration`,
      reuseExistingServer: false,
      timeout: 180_000,
      gracefulShutdown: { signal: "SIGTERM", timeout: 15_000 }, // lets docker remove the container
    },
    {
      command: `uv run --no-sync python "${path.resolve("e2e/seed.py")}" "${dbDir}" && uv run --no-sync hgraph-tools serve --port ${API_PORT} --db-dir "${dbDir}"`,
      cwd: backendDir,
      url: `http://localhost:${API_PORT}/api/v1/health`,
      reuseExistingServer: false,
      timeout: 120_000,
      env: {
        ENTITLEMENTS_DB_PATH: path.join(dbDir, "entitlements.db"),
        API_ENFORCE_ENTITLEMENTS: "true",
        ORDER_ALLOW_SELF_FILL: "",
        AUTH_MODE: "oidc",
        OIDC_ISSUER: ISSUER,
        OIDC_AUDIENCE: "oms-api",
        OIDC_USER_CLAIM: "preferred_username",
        OIDC_JWKS_URL: "",
        OIDC_TENANT_CLAIM: "",
        KAFKA_BOOTSTRAP_SERVERS: "localhost:1", // nothing listens there
        DATABASE_URL: "",
        TENANT_ID: "",
        TRADE_KAFKA_TOPIC: "",
        TRADE_OUTPUT_DIR: "",
        CREDIT_SYSTEM_KAFKA_TOPIC: "",
        AI_PROVIDER: "",
      },
    },
    {
      command: `npx vite --port ${UI_PORT} --strictPort --bypass-lock`,
      url: `http://localhost:${UI_PORT}`,
      reuseExistingServer: false,
      env: {
        API_PROXY_TARGET: `http://localhost:${API_PORT}`,
        VITE_API_BASE_URL: "",
        VITE_AUTH_MODE: "sso",
        VITE_OIDC_ISSUER: ISSUER,
        VITE_OIDC_CLIENT_ID: "oms-ui",
        VITE_OIDC_SCOPE: "", // the default
        VITE_OIDC_AUDIENCE: "",
      },
    },
  ],
});
