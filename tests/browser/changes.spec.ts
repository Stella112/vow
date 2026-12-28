import { expect } from "@playwright/test";
import config from "../../shared/config.json" with { type: "json" };
import { accessible, addPasskey, balance, heading, newWallet, press, test } from "./helpers.ts";

const QUICK = "http://localhost:5175/"; // waits of 20 seconds instead of days
const ADA = config.thief; // an account that can hold the test coin

test("a person gets a name after the wait, and is paid by name", async ({ page }) => {
  await newWallet(page, QUICK);
  await press(page, "People and apps");
  await expect(page.getByText("You have not named anybody.")).toBeVisible();
  await accessible(page);
  const propose = async (name: string, who: string) => {
    await press(page, "Add a person");
    await page.getByLabel("Their name").fill(name);
    await page.getByLabel("Their Stellar address").fill(who);
    await press(page, "Next: hear the change");
  };
  await propose("Ada 50 dollars", ADA);
  await heading(page, "That did not work");
  await expect(page.locator("main")).toContainText("does not accept this name");
  await press(page, "Back");
  await propose("Ada", "nonsense");
  await expect(page.getByRole("status")).toHaveText("That is not a Stellar address.");
  await press(page, "Cancel");

  for (const [name, who] of [["Ada", ADA], ["Bola", config.payer]] as const) {
    await propose(name, who);
    await heading(page, "Add a person");
    await expect(page.locator("#sentence")).toHaveText(new RegExp(`^Give the name ${name} to SOMEBODY NEW, code( \\d{4}){5}\\. You can make this count after 20 seconds, and you can cancel it until then\\.$`));
    if (name === "Ada") await accessible(page);
    await press(page, "Approve this");
    await heading(page, "Done");
    await press(page, "Back");
  }
  const bola = page.getByRole("listitem").filter({ hasText: "Give the name Bola" });
  await bola.getByRole("button", { name: "Cancel this change" }).click();
  await expect(page.locator("#sentence")).toContainText("Cancel this change: Give the name Bola");
  await press(page, "Approve this");
  await heading(page, "Done");
  await press(page, "Back");
  await expect(bola).toHaveCount(0);
  await accessible(page);

  await expect(async () => {
    await press(page, "Back to my wallet");
    await press(page, "People and apps");
    await expect(page.getByRole("button", { name: "Make it count" })).toBeVisible({ timeout: 6000 });
  }).toPass();
  await press(page, "Make it count");
  await heading(page, "Done");
  await press(page, "Back");
  await expect(page.getByRole("button", { name: "Forget Ada" })).toBeVisible();
  await press(page, "Back to my wallet");
  await press(page, "Pay");
  await accessible(page);
  await page.getByLabel("Their Stellar address").fill(ADA);
  await page.getByLabel("How much, in dollars?").fill("5.5");
  await press(page, "Next: hear the ending");
  await expect(page.locator("#sentence")).toHaveText("Ada gets 5.5 dollars. You pay at most 5.5 dollars and keep at least 494.5. Nothing else changes.");
  await press(page, "Approve this ending");
  await heading(page, "Paid");
});

test("a lost phone: stopped by the old phone once, then recovered", async ({ page, browser }) => {
  test.setTimeout(240_000); // three waits of 20 seconds, and a slow connection at the end
  await newWallet(page, QUICK);
  await press(page, "People and apps", "Lost phone");
  await expect(page.locator("main")).toContainText("Simulated: in this demo");
  await accessible(page);
  const link = await page.getByLabel("Your recovery link").inputValue();

  const phone = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
  await addPasskey(phone);
  const ask = async () => {
    await phone.goto(QUICK);
    await phone.goto(link);
    await heading(phone, "Get your wallet back");
    await press(phone, "Make a new key on this phone");
    await heading(phone, "Your new key");
  };
  await ask();
  await accessible(phone);

  await press(page, "Back to my wallet");
  await expect(page.locator("main")).toContainText("Somebody asked for a new key for this wallet");
  await expect(page.getByRole("status")).toContainText("If this was not you, stop it.");
  await accessible(page);
  await press(page, "Stop the new key");
  await press(page, "Approve this");
  await heading(page, "Done");
  await press(phone, "Check again");
  await heading(phone, "Not your wallet's phone");
  await press(phone, "Forget this wallet on this phone");
  await heading(phone, "Welcome to VOW");

  await ask();
  await expect(async () => {
    await press(phone, "Check again");
    await expect(phone.getByRole("button", { name: "Take over the wallet" })).toBeVisible({ timeout: 6000 });
  }).toPass();
  await press(phone, "Take over the wallet");
  await heading(phone, "Done");
  await press(phone, "Back");
  await balance(phone, "You have 500 dollars. You have 0 dollars in Demo Savings.");
  await press(phone, "Savings and loans", "Put 200 dollars in savings");
  await press(phone, "Approve this ending");
  await heading(phone, "Paid");
  await press(page, "Back");
  await heading(page, "Not your wallet's phone");

  // The old link died with the old key, and the old phone does not show it any more.
  const finder = await (await browser.newContext()).newPage();
  await addPasskey(finder);
  await finder.goto(link);
  await press(finder, "Make a new key on this phone");
  await expect(finder.getByRole("status")).toHaveText("This recovery link is not right.");
  await page.route(config.rpc, async (r) => { await new Promise((d) => setTimeout(d, 1500)); await r.continue(); });
  await page.reload();
  await press(page, "People and apps", "Lost phone");
  await heading(page, "Not your wallet's phone");
  await expect(page.getByLabel("Your recovery link")).toHaveCount(0);
  await page.unrouteAll({ behavior: "ignoreErrors" });
});

test("the recovery link leaves this phone once it is saved, and a strange link is not trusted", async ({ page, browser }) => {
  await newWallet(page, QUICK);
  await press(page, "People and apps", "Lost phone");
  const link = await page.getByLabel("Your recovery link").inputValue();
  await press(page, "I have saved it, remove it from this phone");
  await expect(page.getByLabel("Your recovery link")).toHaveCount(0);
  await accessible(page);
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain(link.split(".").pop());

  const phone = await (await browser.newContext()).newPage();
  await addPasskey(phone);
  await phone.goto(link);
  await expect(phone.locator("main")).toContainText("Only go on if you saved this link yourself");
  // "Not now" while the answer is on its way: a late answer must not replace a newer wallet.
  let release = () => {};
  const held = new Promise<void>((r) => { release = r; });
  await phone.route("**/api/recover", async (r) => { await held; await r.continue(); });
  await press(phone, "Make a new key on this phone");
  await expect(phone.getByRole("status")).toHaveText("Asking your wallet.");
  await press(phone, "Not now");
  await press(phone, "Create my wallet");
  await heading(phone, "Your wallet");
  const mine = await phone.evaluate(() => localStorage.getItem("vow"));
  const answered = phone.waitForResponse("**/api/recover");
  release();
  await answered;
  await phone.waitForTimeout(12_000);
  expect(await phone.evaluate(() => localStorage.getItem("vow"))).toBe(mine);
});

test.describe("with a bad connection", () => {
  test.use({ networkFaults: true });
  test("changes are never called harmless or refused without knowing", async ({ page }) => {
    const block = (method: string, how: "abort" | "hang") => page.route((url) => url.href.startsWith(config.rpc), async (r) => {
      if (r.request().postDataJSON()?.method !== method) return r.continue();
      if (how === "abort") return r.abort();
    });
    await newWallet(page, QUICK);
    await press(page, "People and apps");
    await press(page, "Remove Blend");
    await expect(page.locator("#sentence")).toContainText("Remove the app Blend.");
    await block("getTransaction", "hang");
    await press(page, "Approve this");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Not known yet");
    await page.unrouteAll({ behavior: "ignoreErrors" });
    await block("simulateTransaction", "abort");
    await press(page, "Back");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("That did not work");
    await expect(page.locator("main")).not.toContainText("no longer accepts");
  });
});

test("the real waits are days", async ({ page }) => {
  await newWallet(page);
  await press(page, "People and apps", "Lost phone");
  await expect(page.locator("main")).toContainText("can take over after 3 days");
  await press(page, "Back to my wallet");
  await press(page, "People and apps");
  await press(page, "Remove Blend");
  await expect(page.locator("#sentence")).toHaveText("Remove the app Blend. You can make this count after 1 day, and you can cancel it until then.");
  await press(page, "Approve this");
  await heading(page, "Done");
  await press(page, "Back");
  await expect(page.getByRole("listitem").filter({ hasText: "Remove the app Blend" })).toContainText("Counts from");
  await expect(page.getByRole("button", { name: "Make it count" })).toHaveCount(0);
});

test("an app is removed, and added again after hearing what it may do", async ({ page }) => {
  test.setTimeout(200_000);
  await newWallet(page, QUICK);
  const change = async (name: string, sentence: RegExp) => {
    await press(page, name);
    await expect(page.locator("#sentence")).toHaveText(sentence);
    await press(page, "Approve this");
    await heading(page, "Done");
    await press(page, "Back");
    await expect(async () => {
      await press(page, "Back to my wallet");
      await press(page, "People and apps");
      await expect(page.getByRole("button", { name: "Make it count" })).toBeVisible({ timeout: 6000 });
    }).toPass();
    await press(page, "Make it count");
    await heading(page, "Done");
    await press(page, "Back");
  };
  await press(page, "People and apps");
  await change("Remove Blend", /^Remove the app Blend\. /);
  await press(page, "Back to my wallet");
  await press(page, "Savings and loans");
  await expect(page.getByRole("button", { name: "Swap dollars for lumens" })).toBeVisible();
  await expect(page.locator("main")).not.toContainText("Blend");
  await press(page, "Back to my wallet");
  await press(page, "People and apps");
  await change("Add Blend", /^Add the app Blend, code( \d{4}){5}\. The wallet may ask it to: submit\. It is not a coin\. Its numbers have 7 decimal places\. Your savings there are read by SOMEBODY NEW, code( \d{4}){5}\. You can make this count after 20 seconds, and you can cancel it until then\.$/);
  await press(page, "Back to my wallet");
  await press(page, "Savings and loans");
  await expect(page.locator("p.sentence")).toHaveText("You have 0 dollars in Demo Savings. You have no savings in Blend yet.");
});
