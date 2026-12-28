// Real browser, real Stellar testnet, SIMULATED passkey. Run "npm run build:local" first.
import { defineConfig } from "@playwright/test";

/** To test the sites that are online: VOW_WALLET_URL=https://... npx playwright test judge */
const online = process.env.VOW_WALLET_URL;

export default defineConfig({
  testDir: "tests/browser",
  timeout: 150_000,
  expect: { timeout: 45_000 },
  fullyParallel: true,
  workers: 3,
  reporter: "list",
  use: { baseURL: online ?? "http://localhost:5173", channel: "chrome", viewport: { width: 390, height: 844 } },
  // Pairs of demo wallets are only made for the tests that rob them.
  webServer: online ? [] : [
    { command: "node node_modules/vite/bin/vite.js preview --mode wallet --bypass-lock", url: "http://localhost:5173", reuseExistingServer: false, env: { VOW_PAIRS: "0" } },
    // The same wallet with waits of 20 seconds instead of days.
    { command: "node node_modules/vite/bin/vite.js preview --mode wallet --port 5175 --bypass-lock", url: "http://localhost:5175", reuseExistingServer: false, env: { VOW_WAIT_SECONDS: "20", VOW_PAIRS: "0" } },
    // For the tests with two owners.
    { command: "node node_modules/vite/bin/vite.js preview --mode wallet --port 5176 --bypass-lock", url: "http://localhost:5176", reuseExistingServer: false, env: { VOW_PAIRS: "0" } },
    // For "Same scam. Two wallets."
    { command: "node node_modules/vite/bin/vite.js preview --mode wallet --port 5177 --bypass-lock", url: "http://localhost:5177", reuseExistingServer: false, env: { VOW_PAIRS: "3" } },
    { command: "node node_modules/vite/bin/vite.js preview --mode shops", url: "http://localhost:5174/honest.html", reuseExistingServer: false },
  ],
});
