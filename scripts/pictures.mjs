// Makes docs/two-wallets.png and the share picture from the real page and a real robbery.
// Run "npm run build:local" first, and again afterwards, so that the share picture is in the build.
import { spawn } from "node:child_process";
import { copyFileSync } from "node:fs";
import { chromium } from "@playwright/test";

const site = spawn(process.execPath, ["node_modules/vite/bin/vite.js", "preview", "--mode", "wallet", "--port", "5179", "--bypass-lock"], { stdio: "ignore", env: { ...process.env, VOW_PAIRS: "1", VOW_FEE_SET: "tests 5" } });
const browser = await chromium.launch({ channel: "chrome" });
try {
  for (let n = 0; n < 60 && !(await fetch("http://localhost:5179/").catch(() => null)); n++) await new Promise((r) => setTimeout(r, 500));
  const page = await browser.newPage({ viewport: { width: 760, height: 1400 }, deviceScaleFactor: 2, colorScheme: "light", reducedMotion: "reduce", bypassCSP: true });
  await page.goto("http://localhost:5179/");
  await page.getByRole("button", { name: "Rob them both" }).click();
  await page.getByRole("heading", { level: 1, name: "One wallet was robbed" }).waitFor({ timeout: 90_000 });
  await page.evaluate(() => { document.activeElement.blur(); });
  const box = async (...selectors) => {
    const all = await Promise.all(selectors.map((s) => page.locator(s).first().boundingBox()));
    const [x, y] = [Math.min(...all.map((b) => b.x)), Math.min(...all.map((b) => b.y))];
    return { x: x - 16, y: y - 12, width: Math.max(...all.map((b) => b.x + b.width)) - x + 32, height: Math.max(...all.map((b) => b.y + b.height)) - y + 24 };
  };
  await page.screenshot({ path: "docs/two-wallets.png", clip: await box("h1", ".two") });
  // For links in chats: the same screen in 1200 by 630, without the small print.
  await page.setViewportSize({ width: 800, height: 420 });
  await page.addStyleTag({ content: "header .note, header .check, header svg, .change:not(.big), .card a, .card > p:first-of-type, .two ~ *, h1 + p { display: none !important; } body { max-width: 46rem; padding: 0.8rem 1.5rem; } main { max-width: none; } header { margin: 0 0 0.4rem; padding: 0; background: none; box-shadow: none; } h1 { margin-bottom: 0.7rem; } .line { max-width: 20rem; }" });
  await page.evaluate(() => scrollTo(0, 0));
  const share = await browser.newPage({ viewport: { width: 1200, height: 630 } });
  await share.setContent(`<body style="margin:0"><img width="1200" height="630" src="data:image/png;base64,${(await page.screenshot()).toString("base64")}">`);
  await share.screenshot({ path: "web/wallet/public/share.png" });
  copyFileSync("web/wallet/public/share.png", "web/shops/public/share.png");
} finally {
  await browser.close();
  site.kill();
}
