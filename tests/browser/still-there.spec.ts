// "The payment worked. The loan is still there." Two real payments with Blend's own test pool.
import { expect, type Page } from "@playwright/test";
import { accessible, byKey, heading, horizon, press, test } from "./helpers.ts";

/** Its own server, which keeps wallets with a loan ready. */
const WALLET = process.env.VOW_WALLET_URL ? new URL(process.env.VOW_WALLET_URL).href : "http://localhost:5177/";
const EMPTY = "http://localhost:5173/"; // keeps none ready
const TITLE = "The payment worked. The loan is still there.";
const side = (page: Page, name: string) => page.getByRole("region", { name, exact: true });

test("one press: paid with a limit and still owed, refused when the loan must end at 0", async ({ page }) => {
  test.setTimeout(300_000);
  await page.addInitScript(() => { Object.assign(window, { spoken: [] }); speechSynthesis.speak = (u) => { (window as unknown as { spoken: string[] }).spoken.push(u.text); }; });
  const asked: string[] = [];
  page.on("request", (r) => { if (r.url().endsWith("/api/repay")) asked.push(r.postData()!); });
  await page.goto(WALLET);
  await byKey(page, "All demos", "link");
  await heading(page, "Demos");
  await accessible(page);
  await byKey(page, "A loan that is still there", "link");
  await heading(page, TITLE);
  await accessible(page);
  await byKey(page, "Pay it back, twice");
  await expect(page.getByRole("button", { name: "Compare the two receipts" }).or(page.getByRole("heading", { name: "That did not work" }))).toBeVisible({ timeout: 200_000 });
  await heading(page, TITLE);
  await accessible(page);

  const [limit, closes] = [side(page, "Only a spending limit"), side(page, "The loan ends at 0")];
  await expect(limit).toContainText('The ending: "You pay at most 100 lumens and keep at least 50. Nothing else changes."');
  await expect(limit).toContainText(/Loan: 100\.\d+ lumens before, now 0\.\d+/);
  await expect(limit).toContainText(/Paid\. But 0\.\d+ lumens are still owed, and that grows\./);
  await expect(closes).toContainText('The ending: "You pay at most 100 lumens and keep at least 50. Your debt number 0 in Blend ends at 0 units or less, and rises by at most 0 units. Nothing else changes."');
  await expect(closes).toContainText(/Loan: 100\.\d+ lumens before, now 100\.\d+/);
  await expect(closes).toContainText("Stopped by the wallet contract. Nothing was paid.");
  await expect(page.locator("main")).toContainText("The finger is simulated on this page.");
  await expect.poll(() => page.evaluate(() => (window as unknown as { spoken: string[] }).spoken.at(-1))).toMatch(/^With only a spending limit: Paid\. But .* With "the loan ends at 0": Stopped by the wallet contract\. Nothing was paid\.$/);

  // Another Stellar server, that VOW never talks to, tells the same story: one paid, one failed.
  const links = await Promise.all([limit, closes].map((s) => s.getByRole("link").getAttribute("href")));
  console.log("STILL OWED", links[0], "\nREFUSED   ", links[1]);
  const [paid, refused] = await Promise.all(links.map((l) => horizon(page, `transactions/${l!.split("/").pop()}`)));
  expect([paid.successful, refused.successful]).toEqual([true, false]);
  expect(refused.ledger).toBeLessThan(paid.ledger);

  await byKey(page, "Compare the two receipts");
  await expect(page.getByRole("heading", { name: "The two receipts" })).toBeFocused();
  await expect(page.getByRole("row", { name: /The debt in Blend does not rise 0\.\d+ units\. Before: [\d.]+ units/ })).toHaveCount(1);
  await expect(page.getByRole("row", { name: /The debt in Blend ends at 0 units Not kept\. 0\.\d+ units\. Before: [\d.]+ units/ })).toHaveCount(1);
  await expect(page.locator("main")).toContainText("A refused payment leaves no record inside your wallet contract. This receipt is built from the failed transaction on Stellar.");
  await page.getByRole("heading", { level: 1 }).focus();
  await accessible(page);
  await expect(page.locator("main")).toContainText(/These two were recorded on 2026-12-\d\d\. They are not happening now\./);

  // Its finger approves twice and never again.
  expect(asked).toHaveLength(2);
  const again = await page.request.post(new URL("/api/repay", WALLET).href, { headers: { origin: new URL(WALLET).origin }, data: JSON.parse(asked[0]!) });
  expect([again.status(), (await again.json()).error]).toEqual([400, "This loan was already used, or waited too long. Start again"]);
});

test("no loan ready: it says so, and shows only what is marked as recorded", async ({ page }) => {
  test.skip(!!process.env.VOW_WALLET_URL, "needs a server without loans");
  page.removeAllListeners("console");
  await page.goto(`${EMPTY}#loan`);
  await press(page, "Pay it back, twice");
  await heading(page, "That did not work");
  await expect(page.locator("main")).toContainText("All prepared loans were just used, and new ones are being made. Nothing was sent. Try again in half a minute. There is no new result to show.");
  await expect(page.locator("main")).toContainText("They are not happening now.");
  await expect(page.getByRole("region")).toHaveCount(0);
  await accessible(page);
});
