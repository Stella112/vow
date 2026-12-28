// "Same scam. Two wallets." Two real testnet payments for each robbery. Both keys are throwaway keys.
import { expect, type Page } from "@playwright/test";
import { again } from "../../shared/again.ts";
import config from "../../shared/config.json" with { type: "json" };
import { accessible, heading, press, test } from "./helpers.ts";

/** Its own server, which keeps three pairs of wallets ready. */
const WALLET = process.env.VOW_WALLET_URL ? new URL(process.env.VOW_WALLET_URL).href : "http://localhost:5177/";
const EMPTY = "http://localhost:5173/"; // keeps none ready

async function robbed(page: Page) {
  // Right after the start the first pair is still being made.
  await expect(async () => {
    await press(page, "Rob them both");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(/One wallet was robbed|Here is what happened|That did not work/, { timeout: 60_000 });
    if (await page.getByRole("button", { name: "Try again" }).isVisible()) {
      await expect(page.locator("main")).toContainText("new ones are being made");
      await press(page, "Try again");
      await page.waitForTimeout(15_000);
      throw new Error("no pair yet");
    }
  }).toPass({ timeout: 130_000 });
  await heading(page, "One wallet was robbed");
}

test.describe("two wallets", () => {
  test("the same scam robs an ordinary wallet and not VOW, and Stellar agrees", async ({ page }) => {
    test.setTimeout(240_000);
    // A 503 is expected while the first pair is being made, so only page errors count here.
    page.removeAllListeners("console");
    await page.addInitScript(() => {
      const [spoken, fingers] = [[] as string[], [] as string[]];
      Object.assign(window, { spoken, fingers });
      speechSynthesis.speak = (u) => { spoken.push(u.text); };
      for (const f of ["get", "create"] as const) navigator.credentials[f] = async () => { fingers.push(f); return null; };
    });
    const heard = () => page.evaluate(() => (window as unknown as { spoken: string[] }).spoken);
    let asked: string | null = null;
    page.on("request", (r) => { if (r.url().endsWith("/api/rob")) asked ??= r.postData(); });
    await page.goto(WALLET);
    await expect(page.getByRole("main").getByRole("button").first()).toHaveText("See the same scam hit two wallets");
    await press(page, "See the same scam hit two wallets");
    await heading(page, "Same scam. Two wallets.");
    await expect(page.locator("main")).toContainText("with a simulated finger for VOW");
    await accessible(page);
    await robbed(page);
    await accessible(page);

    const [ordinary, vow] = [page.getByRole("region", { name: "An ordinary wallet" }), page.getByRole("region", { name: "VOW" })];
    await expect(ordinary).toContainText("Savings: 200 dollars before, now 0");
    await expect(ordinary).toContainText("In hand: 500 dollars before, now 450");
    await expect(ordinary).toContainText("Robbed. The thief has your 200 dollars.");
    await expect(vow).toContainText("Savings: 200 dollars before, now 200");
    await expect(vow).toContainText("In hand: 500 dollars before, now 500");
    await expect(vow).toContainText("Stopped. Your money is safe.");

    // Said aloud, and given to screen readers, without anybody asking again.
    const said = "The ordinary wallet approved the scam. Robbed. The thief has your 200 dollars. Its savings were 200 dollars, and now they are 0. The VOW wallet approved the scam. Stopped. Your money is safe. Its savings were 200 dollars, and now they are 200.";
    await expect.poll(async () => (await heard()).at(-1)).toBe(said);
    await expect(page.getByRole("status")).toHaveText(said);
    expect(await page.evaluate(() => (window as unknown as { fingers: string[] }).fingers)).toEqual([]);

    // Another Stellar server, that VOW never talks to, tells the same story.
    const horizon = (path: string) => again(async () => (await page.request.get(`https://horizon-testnet.stellar.org/${path}`)).json());
    const links = await Promise.all([ordinary, vow].map((side) => side.getByRole("link").getAttribute("href")));
    console.log("ROBBED ", links[0], "\nSTOPPED", links[1]);
    const [stolen, stopped] = await Promise.all(links.map((l) => horizon(`transactions/${l!.split("/").pop()}`)));
    expect([stolen.successful, stopped.successful]).toEqual([true, false]);
    const account = await horizon(`accounts/${stolen.source_account}`);
    expect(account.balances.find((b: { asset_code?: string }) => b.asset_code === "VUSD").balance).toBe("450.0000000");
    const moved = await horizon(`transactions/${stolen.hash}/effects?limit=50`);
    expect(moved._embedded.records.filter((r: { type: string; account: string }) => r.type === "account_credited" && r.account === config.thief).map((r: { amount: string }) => r.amount)).toEqual(["200.0000000"]);

    // The same two wallets cannot be used again.
    const reuse = await page.evaluate(async (body) => { const r = await fetch("/api/rob", { method: "POST", body }); return [r.status, (await r.json()).error]; }, asked!);
    expect(reuse).toEqual([400, "These two wallets were already used, or waited too long. Start again"]);

    // Keyboard only.
    await page.getByRole("button", { name: "See how" }).focus();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("heading", { name: "What happened inside" })).toBeFocused();
    const steps = page.getByRole("list");
    await expect(steps.nth(0).getByRole("listitem")).toHaveText([
      "The shop took its price: 50 dollars.",
      "Hidden step: the shop sent 200 dollars of the savings to the thief.",
      "Nobody compared this with what was promised. Stellar kept it all.",
    ]);
    await expect(steps.nth(1).getByRole("listitem")).toHaveText([
      "VOW checked the approval: the right key, the right website, this exact ending.",
      "VOW wrote down the savings before the payment: 200 dollars.",
      "The shop took its price: 50 dollars.",
      "Hidden step: the shop sent 200 dollars of the savings to the thief.",
      "VOW looked at the savings again: 0 dollars.",
      "The ending is not the one that was approved. The wallet contract stopped with error 704.",
      "Stellar undid every step. All the money is back where it was.",
    ]);
    await page.waitForTimeout(3_500); // the steps appear one after another
    await page.getByRole("heading", { level: 1 }).focus();
    await accessible(page);
    await press(page, "Hear the steps");
    await expect.poll(async () => (await heard()).at(-1)).toContain('the approved ending was: Lucky Shop gets 50 dollars. You pay at most 50 dollars and keep at least 450.');
    await page.evaluate(() => { document.documentElement.style.fontSize = "250%"; });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    await page.evaluate(() => { document.documentElement.style.fontSize = ""; });

    // With a screen reader our voice stays silent.
    await page.getByLabel("I use a screen reader").check();
    await press(page, "Try it with your own finger");
    await heading(page, "Welcome to VOW");
    await press(page, "See the same scam hit two wallets");
    const before = (await heard()).length;
    await robbed(page);
    await expect(page.getByRole("status")).toHaveText(said);
    expect((await heard()).length).toBe(before);
    const again2 = await page.getByRole("region", { name: "VOW" }).getByRole("link").getAttribute("href");
    expect(again2).not.toBe(links[1]);
  });

  test("no wallets ready, and no passkey in the browser: it says so, and shows no result", async ({ page }) => {
    test.skip(!!process.env.VOW_WALLET_URL, "needs a server without wallets");
    page.removeAllListeners("console");
    await page.addInitScript(() => { delete (window as { PublicKeyCredential?: unknown }).PublicKeyCredential; });
    await page.goto(EMPTY);
    await heading(page, "This browser cannot be used");
    await accessible(page);
    await press(page, "See the same scam hit two wallets");
    await press(page, "Rob them both");
    await heading(page, "That did not work");
    await expect(page.locator("main")).toContainText("All prepared wallets were just used, and new ones are being made. Nothing was sent. Try again in half a minute. There is no result to show.");
    await accessible(page);
    await page.goto(`${EMPTY}#two-wallets`);
    await heading(page, "Same scam. Two wallets.");
  });

  test("Stellar does not answer: it says so, and shows no result", async ({ page }) => {
    test.setTimeout(200_000);
    page.removeAllListeners("console");
    let down = true;
    // The server still has a pair, but the page cannot reach Stellar.
    await page.route("https://soroban-testnet.stellar.org/**", (route) => (down ? route.abort() : route.continue()));
    await page.route("**/api/pair", (route) => route.fulfill({ json: { id: "0".repeat(64), ordinary: config.thief, vow: config.savings, pass: "0".repeat(64) } }));
    await page.goto(`${WALLET}#two-wallets`);
    await press(page, "Rob them both");
    await expect(page.getByRole("heading", { name: "That did not work" })).toBeVisible({ timeout: 90_000 });
    await expect(page.locator("main")).toContainText(/Stellar (is busy or could not be reached|could not be reached).*There is no result to show\./);
    await expect(page.getByRole("region")).toHaveCount(0);
    // Two wallets that do not start equal are not compared either.
    down = false;
    await press(page, "Try again");
    await press(page, "Rob them both");
    await heading(page, "That did not work");
    await expect(page.getByRole("region")).toHaveCount(0);
  });
});
