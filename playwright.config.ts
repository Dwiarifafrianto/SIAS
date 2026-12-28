import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { defineConfig } from "@playwright/test";

const testDataDirectory = mkdtempSync(
  path.join(tmpdir(), "sias-playwright-"),
);

process.on("exit", () => {
  rmSync(testDataDirectory, { recursive: true, force: true });
});

const baseURL = "http://127.0.0.1:3100";

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: false,
  workers: 1,
  timeout: 90_000,
  expect: { timeout: 10_000 },
  reporter: "list",
  use: {
    baseURL,
    browserName: "chromium",
    headless: true,
  },
  webServer: {
    command: "npm run dev -- --hostname 127.0.0.1 --port 3100",
    url: `${baseURL}/login`,
    reuseExistingServer: false,
    timeout: 120_000,
    env: {
      SIAS_ADMIN_EMAIL: "admin@sias.test",
      SIAS_ADMIN_PASSWORD: "Stage8-Admin-Password-2026!",
      SIAS_DATA_DIR: testDataDirectory,
    },
  },
});
