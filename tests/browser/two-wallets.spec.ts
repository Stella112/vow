// "Same scam. Two wallets." Two real testnet payments for each robbery. Both keys are throwaway keys.
import { expect, type Page } from "@playwright/test";
import config from "../../shared/config.json" with { type: "json" };
import { accessible, heading, horizon, press, test } from "./helpers.ts";

/** Its own server, which keeps three pairs of wallets ready. */
const WALLET = process.env.VOW_WALLET_URL ? new URL(process.env.VOW_WALLET_URL).href : "http://localhost:5177/";
const EMPTY = "http://localhost:5173/"; // keeps none ready

/** One press. If no pair is ready, the page waits and says how far our server is. */
async function robbed(page: Page) {
  await press(page, "Rob them both");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/One wallet was robbed|Here is what happened|That did not work/, { timeout: 150_000 });
  await heading(page, "One wallet was robbed");
}
const side = (page: Page, name: "An ordinary wallet" | "VOW") => page.getByRole("region", { name, exact: true });
const LOST = (n: number) => `The ordinary wallet lost ${n} dollars. VOW lost nothing.`;

test.describe("two wallets", () => {
  test("the same scam robs an ordinary wallet and not VOW, and Stellar agrees", async ({ page }) => {
    test.setTimeout(240_000);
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
    await heading(page, "Pay with your eyes closed");
    await accessible(page);
    // One press on the very first button. Nothing to choose, nothing to type.
    await expect(page.getByRole("main").getByRole("button").first()).toHaveText("Rob them both");
    await robbed(page);
    await expect(page.locator("main")).toContainText("The finger is simulated on this page.");
    await accessible(page);

    const [ordinary, vow] = [side(page, "An ordinary wallet"), side(page, "VOW")];
    await expect(ordinary).toContainText("Savings: 200 dollars before, now 0");
    await expect(ordinary).toContainText("In hand: 500 dollars before, now 450");
    await expect(ordinary).toContainText("Robbed. The thief has 200 dollars.");
    await expect(vow).toContainText("Savings: 200 dollars before, now 200");
    await expect(vow).toContainText("In hand: 500 dollars before, now 500");
    await expect(vow).toContainText("Safe. The wallet contract stopped it.");

    // Said aloud, and given to screen readers, without anybody asking again.
    const said = LOST(200);
    await expect.poll(async () => (await heard()).at(-1)).toBe(said);
    await expect(page.getByRole("status")).toHaveText(said);
    expect(await page.evaluate(() => (window as unknown as { fingers: string[] }).fingers)).toEqual([]);

    // Another Stellar server, that VOW never talks to, tells the same story.
    const links = await Promise.all([ordinary, vow].map((side) => side.getByRole("link").getAttribute("href")));
    console.log("ROBBED ", links[0], "\nSTOPPED", links[1]);
    const [stolen, stopped] = await Promise.all(links.map((l) => horizon(page, `transactions/${l!.split("/").pop()}`)));
    expect([stolen.successful, stopped.successful]).toEqual([true, false]);
    // Horizon's account page answered 500 for every account on 28 December 2026. This index of the ledger is separate too.
    await expect.poll(async () => {
      const reply = await page.request.get(`https://api.stellar.expert/explorer/testnet/account/${stolen.source_account}/balance`);
      return reply.ok() ? (await reply.json()).balances.find((b: { asset: string }) => b.asset.startsWith("VUSD-")).balance : reply.status();
    }).toBe("4500000000");
    const moved = await horizon(page, `transactions/${stolen.hash}/effects?limit=50`);
    expect(moved._embedded.records.filter((r: { type: string; account: string }) => r.type === "account_credited" && r.account === config.thief).map((r: { amount: string }) => r.amount)).toEqual(["200.0000000"]);

    // The same two wallets cannot be used again.
    const reuse = await page.request.post(new URL("/api/rob", WALLET).href, { headers: { origin: new URL(WALLET).origin }, data: JSON.parse(asked!) });
    expect([reuse.status(), (await reuse.json()).error]).toEqual([400, "These two wallets were already used, or waited too long. Start again"]);

    // Keyboard only.
    await page.getByRole("button", { name: "See how it was stopped" }).focus();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("heading", { name: "What happened inside" })).toBeFocused();
    const steps = page.getByRole("list");
    await expect(steps.nth(0).locator("li > span")).toHaveText([
      "Lucky Shop was paid 50 dollars.",
      "200 dollars of the savings went to the thief.",
      "Nobody compared this with what was promised. Stellar kept it all.",
    ]);
    await expect(steps.nth(1).locator("li > span")).toHaveText([
      "VOW checked the approval: the right key, the right website, this exact ending.",
      "VOW wrote down what the wallet has: 500 dollars, 200 in Demo Savings.",
      "Lucky Shop was paid 50 dollars.",
      "200 dollars of the savings went to the thief.",
      "VOW compared the ending. The savings were not allowed to fall, and they fell from 200 to 0.",
      "The wallet contract refused, with error 704. The rule: the ending must be the one that was approved.",
      "Stellar undid every step. All the money is back where it was.",
    ]);
    await expect(steps.nth(1).getByRole("listitem").nth(3)).toContainText("Demo Savings: withdraw");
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
    await press(page, "Now try it with your own finger");
    await heading(page, "Pay with your eyes closed");
    const before = (await heard()).length;
    await robbed(page);
    await expect(page.getByRole("status")).toHaveText(said);
    expect((await heard()).length).toBe(before);
    expect(await side(page, "VOW").getByRole("link").getAttribute("href")).not.toBe(links[1]);
  });

  test("borrowing in the owner's name, and a shop that switched its code", async ({ page }) => {
    test.setTimeout(300_000);
    await page.goto(`${WALLET}#two-wallets`);
    await heading(page, "Same scam. Two wallets.");
    await accessible(page);
    for (const [scam, lost, robbery, row, error, step] of [
      ["Borrow in your name", 200, "Robbed. The thief has 200 dollars.", ["Debt: 0 dollars before, now 200", "Debt: 0 dollars before, now 0"], 704, "The debts were not allowed to rise, and they rose from 0 to 200."],
      ["Switch the shop's code", 100, "Robbed. The shop took 100 dollars too much.", ["In hand: 500 dollars before, now 350", "In hand: 500 dollars before, now 500"], 707, "The code of an app is not the code that the wallet met."],
    ] as const) {
      await page.getByLabel(scam).check();
      await robbed(page);
      await expect(page.getByRole("status")).toHaveText(LOST(lost));
      await expect(side(page, "An ordinary wallet")).toContainText(row[0]);
      await expect(side(page, "An ordinary wallet")).toContainText(robbery);
      await expect(side(page, "VOW")).toContainText(row[1]);
      await expect(side(page, "VOW")).toContainText("Safe. The wallet contract stopped it.");
      const hash = (await side(page, "VOW").getByRole("link").getAttribute("href"))!.split("/").pop();
      console.log("STOPPED", scam, hash);
      expect((await horizon(page, `transactions/${hash}`)).successful).toBe(false);
      await press(page, "See how it was stopped");
      await expect(page.getByRole("list").nth(1)).toContainText(step);
      await expect(page.getByRole("list").nth(1)).toContainText(`refused, with error ${error}`);
      await press(page, "Rob two new wallets");
      // The choice is remembered.
      await expect(page.getByLabel(scam)).toBeChecked();
    }
  });

  test("a swap at a terrible price robs the ordinary wallet, and the price check stops it in VOW", async ({ page }) => {
    test.setTimeout(240_000);
    await page.goto(`${WALLET}#two-wallets`);
    await page.getByLabel("Swap at a terrible price").check();
    await robbed(page);
    await expect(page.getByRole("status")).toHaveText("The ordinary wallet lost 45 dollars. VOW lost nothing.");
    await expect(side(page, "An ordinary wallet")).toContainText("Robbed. It paid 50 dollars for lumens worth about 5.");
    await expect(side(page, "VOW")).toContainText("In hand: 500 dollars before, now 500");
    await expect(side(page, "VOW")).toContainText("Safe. The price check stopped it.");
    await accessible(page);
    const links = await Promise.all(["An ordinary wallet", "VOW"].map((name) => side(page, name as "VOW").getByRole("link").getAttribute("href")));
    console.log("PRICE  ", links.join(" "));
    const found = await Promise.all(links.map((l) => horizon(page, `transactions/${l!.split("/").pop()}`)));
    expect(found.map((t) => t.successful)).toEqual([true, false]);
    await press(page, "See how it was stopped");
    await expect(page.getByRole("list").nth(1)).toContainText("The price check compared this with the market");
    await expect(page.getByRole("list").nth(1)).toContainText("The price check refused, with error 801. The rule: a swap may not be more than 2 percent worse than the market.");
  });

  test("no wallets ready, and no passkey in the browser: it says so, and shows no result", async ({ page }) => {
    test.skip(!!process.env.VOW_WALLET_URL, "needs a server without wallets");
    page.removeAllListeners("console");
    await page.addInitScript(() => { delete (window as { PublicKeyCredential?: unknown }).PublicKeyCredential; });
    await page.goto(EMPTY);
    await heading(page, "This browser cannot be used");
    await accessible(page);
    await press(page, "Rob them both");
    await heading(page, "That did not work");
    await expect(page.locator("main")).toContainText("All prepared wallets were just used, and new ones are being made. Nothing was sent. Try again in half a minute. There is no new result to show.");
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
    // While it waits for wallets, one lost answer and one refusal are no reason to give up.
    let asked = 0;
    await page.route("**/api/progress", (route) => (++asked === 1 ? route.abort() : asked === 2 ? route.fulfill({ status: 429, json: { error: "Too many requests. Wait a minute" } })
      : route.fulfill({ json: { ready: asked === 3 ? 0 : 1, making: true, done: 3, of: 6 } })));
    await page.goto(`${WALLET}#two-wallets`);
    await press(page, "Rob them both");
    await expect(page.locator("main .sentence")).toHaveText("Preparing two new wallets. 3 of 6 steps are done.");
    await expect(page.getByRole("heading", { name: "That did not work" })).toBeVisible({ timeout: 90_000 });
    expect(asked).toBe(4);
    await expect(page.locator("main")).toContainText(/Stellar (is busy or could not be reached|could not be reached).*There is no new result to show\./);
    await expect(page.getByRole("region")).toHaveCount(0);
    // An old result is only shown when asked for, and says that it is old.
    await press(page, "See one that was recorded earlier");
    await heading(page, "One wallet was robbed");
    await expect(page.locator("main .alarm").first()).toHaveText("Recorded earlier, on 28 December 2026. This is not happening now.");
    await expect(page.getByRole("status")).toHaveText(`Recorded earlier, on 28 December 2026. This is not happening now. ${LOST(200)}`);
    await accessible(page);
    // Two wallets that do not start equal are not compared either.
    down = false;
    await press(page, "Try it for real");
    await press(page, "Rob them both");
    await heading(page, "That did not work");
    await expect(page.getByRole("region")).toHaveCount(0);
  });
});
