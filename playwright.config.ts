// Real browser, real Stellar testnet, SIMULATED passkey. Run "npm run build:local" first.
import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "tests/browser",
  timeout: 150_000,
  expect: { timeout: 45_000 },
  fullyParallel: true,
  workers: 3,
  reporter: "list",
  use: { baseURL: "http://localhost:5173", channel: "chrome", viewport: { width: 390, height: 844 } },
  webServer: [
    { command: "node node_modules/vite/bin/vite.js preview --mode wallet", url: "http://localhost:5173", reuseExistingServer: false },
    { command: "node node_modules/vite/bin/vite.js preview --mode shops", url: "http://localhost:5174/honest.html", reuseExistingServer: false },
  ],
});
