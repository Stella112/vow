// Two SIMULATED phones that own one wallet together.
import { expect, type Browser, type Page } from "@playwright/test";
import config from "../../shared/config.json" with { type: "json" };
import { accessible, addPasskey, balance, heading, press, test } from "./helpers.ts";

const QUICK = "http://localhost:5175/"; // waits of 20 seconds instead of days
/** Its own server, because one visitor may make only six wallets a minute. */
const WALLET = process.env.VOW_WALLET_URL ? new URL(process.env.VOW_WALLET_URL).href : "http://localhost:5176/";
const open = async (on: Page, link: string) => { await on.goto("about:blank"); await on.goto(link); };
const numbersOn = async (on: Page) => /numbers: ([\d ]+)\./.exec(await on.locator("main").innerText())![1]!;

async function device(browser: Browser, at: string) {
  const it = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
  await addPasskey(it);
  await it.goto(at);
  return it;
}

/** Bola makes a key, the owner accepts it and makes the wallet, Bola joins. */
async function share(page: Page, browser: Browser, at: string) {
  const bola = await device(browser, at);
  await press(bola, "Share a wallet, or help somebody");
  await accessible(bola);
  await press(bola, "Share a wallet with somebody");
  await heading(bola, "Share a wallet");
  await accessible(bola);
  await press(bola, "Make my key");
  await expect(bola.locator("main")).toContainText("Your key is ready");
  await accessible(bola);
  const numbers = await numbersOn(bola);
  await open(page, await bola.getByLabel("My link for the other person").inputValue());
  await heading(page, "Share your wallet with them?");
  await expect(page.locator("main")).toContainText(numbers);
  await accessible(page);
  await press(page, "Yes, share my wallet");
  await expect(page.locator("main")).toContainText("This wallet will have two owners.");
  await press(page, "Create my wallet");
  await heading(page, "Your wallet");
  await press(page, "Link for my partner");
  await accessible(page);
  const link = await page.getByLabel("The link for my partner").inputValue();
  await press(page, "Back to my wallet");
  return { bola, link };
}

async function askToPay(page: Page, dollars: string) {
  await press(page, "Pay", "Pay a person");
  await page.getByLabel("Their Stellar address").fill(config.thief);
  await page.getByLabel("How much, in dollars?").fill(dollars);
  await press(page, "Next: hear the ending");
  await heading(page, "How this will end");
  await press(page, "Approve this ending");
  await heading(page, "Now your partner");
}

test("two owners: both approve a payment, one no stops it, and either can ask", async ({ page, browser }) => {
  test.setTimeout(240_000);
  const { bola, link } = await share(page, browser, WALLET);
  const stranger = await device(browser, WALLET);
  await open(stranger, link);
  await expect(stranger.locator("main")).toContainText("This phone has not made a key for a shared wallet.");
  await open(bola, link);
  await balance(bola, "You have 500 dollars. You have 0 dollars in Demo Savings.");
  await expect(bola.locator("main")).toContainText("You share this wallet.");
  await accessible(bola);

  // The first yes alone pays nothing.
  await askToPay(page, "20");
  await accessible(page);
  await expect(bola.locator(".alarm")).toHaveText("Your partner asks you to approve something.");
  await balance(bola, "You have 500 dollars. You have 0 dollars in Demo Savings.");
  await press(bola, "Hear what your partner asks");
  await heading(bola, "How this will end");
  await expect(bola.locator("#sentence")).toHaveText(/^SOMEBODY NEW, code( \d{4}){5} gets 20 dollars\. You pay at most 20 dollars and keep at least 480\. Nothing else changes\.$/);
  await accessible(bola);
  await press(bola, "Approve this ending");
  await heading(bola, "Paid");
  await heading(page, "Paid");
  console.log("BOTH   ", await page.getByRole("link", { name: /Stellar record/ }).getAttribute("href"));
  await press(page, "Back to my wallet");
  await press(bola, "Back to my wallet");
  await balance(page, "You have 480 dollars. You have 0 dollars in Demo Savings.");

  // The second owner asks, and the first says no.
  await askToPay(bola, "30");
  await press(page, "Hear what your partner asks");
  await expect(page.locator("#sentence")).toContainText("gets 30 dollars.");
  await press(page, "Cancel");
  await heading(bola, "Your partner said no");
  await press(bola, "Back to my wallet");
  await balance(bola, "You have 480 dollars. You have 0 dollars in Demo Savings.");

  // The second owner asks, and the first says yes.
  await askToPay(bola, "10");
  await press(page, "Hear what your partner asks");
  await press(page, "Approve this ending");
  await heading(page, "Paid");
  await heading(bola, "Paid");
});

/** A mailbox that lies to this phone. It rewrites the request, and keeps the first owner's real approval. */
async function lyingMailbox(phone: Page, rewrite: (args: string[]) => string[]) {
  await phone.route("**/api/together", async (route) => {
    const reply = await route.fetch();
    const letter = JSON.parse((await reply.json() as { text: string }).text || "null") as { half?: { args: string[] } } | null;
    if (letter?.half) {
      const was = letter.half.args.map((a) => Buffer.from(a, "base64").toString("hex"));
      const now = rewrite(was);
      expect(now).not.toEqual(was);
      letter.half.args = now.map((a) => Buffer.from(a, "hex").toString("base64"));
    }
    await route.fulfill({ response: reply, json: { text: JSON.stringify(letter) } });
  });
}
const i128 = (dollars: bigint) => (dollars * 10_000_000n).toString(16).padStart(32, "0");

test("two owners: a permission slipped into the request is refused by the partner's phone", async ({ page, browser }) => {
  const { bola, link } = await share(page, browser, WALLET);
  await open(bola, link);
  await balance(bola, /^You have 500 dollars/);
  // The field "may" is an empty list. Now it has something in it.
  const may = "0000000f000000036d6179000000001000000001";
  await lyingMailbox(bola, (args) => args.map((a) => a.replace(`${may}00000000`, `${may}0000000100000001`)));
  await askToPay(page, "20");
  await press(bola, "Hear what your partner asks");
  await heading(bola, "That did not work");
  await expect(bola.locator("main")).toContainText("is not what this phone finds now. Do not approve.");
  await expect(bola.getByRole("button", { name: /Approve/ })).toHaveCount(0);
  await bola.unrouteAll({ behavior: "ignoreErrors" });
});

test("two owners: 20 dollars rewritten to 200 pays nothing, even if the partner approves it", async ({ page, browser }) => {
  test.setTimeout(240_000);
  const { bola, link } = await share(page, browser, WALLET);
  await open(bola, link);
  await balance(bola, /^You have 500 dollars/);
  await lyingMailbox(bola, (args) => args.map((a) => a.replaceAll(i128(20n), i128(200n)).replaceAll(i128(480n), i128(300n))));
  await askToPay(page, "20");
  await press(bola, "Hear what your partner asks");
  await expect(bola.locator("#sentence")).toContainText("gets 200 dollars. You pay at most 200 dollars and keep at least 300.");
  await press(bola, "Approve this ending");
  // The first owner's approval is for 20, so the wallet contract does not accept the pair.
  await heading(bola, "Stopped");
  await press(bola, "Back to my wallet");
  await balance(bola, "You have 500 dollars. You have 0 dollars in Demo Savings.");
  await bola.unrouteAll({ behavior: "ignoreErrors" });
});

test("two owners: the scam shop is stopped on the ledger after both approve", async ({ page, browser }) => {
  test.setTimeout(240_000);
  const { bola, link } = await share(page, browser, WALLET);
  await open(bola, link);
  await balance(bola, /^You have 500 dollars/);
  const ask = Buffer.from(JSON.stringify({ to: config.coin, f: "transfer", args: [{ address: "WALLET" }, { address: config.thief }, { i128: "70000000" }] })).toString("base64url");
  await open(page, `${WALLET}#request=${ask}`);
  await page.getByRole("textbox").fill("5");
  await press(page, "Next: hear the ending");
  await heading(page, "Be careful");
  await press(page, "Approve this ending anyway");
  await heading(page, "Now your partner");
  await press(bola, "Hear what your partner asks");
  await heading(bola, "Be careful");
  await expect(bola.locator(".alarm")).toContainText("tried to take 7 dollars, not 5.");
  await press(bola, "Approve this ending anyway");
  await heading(bola, "Stopped");
  await heading(page, "Stopped");
  console.log("STOPPED", await bola.getByRole("link", { name: /Stellar record/ }).getAttribute("href"));
  await press(bola, "Back to my wallet");
  await balance(bola, "You have 500 dollars. You have 0 dollars in Demo Savings.");
});

test("two owners: both add a name, one cancels it, and a lost phone replaces only that key", async ({ page, browser }) => {
  test.setTimeout(300_000);
  const { bola, link } = await share(page, browser, QUICK);
  await open(bola, link);
  await balance(bola, /^You have 500 dollars/);
  await press(page, "People and apps");
  await press(page, "Add a person");
  await page.getByLabel("Their name").fill("Ada");
  await page.getByLabel("Their Stellar address").fill(config.thief);
  await press(page, "Next: hear the change");
  await press(page, "Approve this");
  await heading(page, "Now your partner");
  await press(bola, "Hear what your partner asks");
  await heading(bola, "Your partner wants a change");
  await expect(bola.locator("#sentence")).toContainText("Give the name Ada to SOMEBODY NEW");
  await accessible(bola);
  await press(bola, "Approve this");
  await heading(bola, "Done");
  await heading(page, "Done");
  await press(bola, "Back");
  await press(bola, "People and apps");
  await press(bola, "Cancel this change");
  await press(bola, "Approve this");
  await heading(bola, "Done");
  await press(bola, "Back");
  await expect(bola.getByRole("button", { name: "Cancel this change" })).toHaveCount(0);

  // Bola loses the phone. Their own recovery link brings the wallet to a new one.
  await press(bola, "Back to my wallet");
  await press(bola, "People and apps", "Lost phone");
  const recovery = await bola.getByLabel("Your recovery link").inputValue();
  const phone = await device(browser, QUICK);
  await open(phone, recovery);
  await press(phone, "Make a new key on this phone");
  await heading(phone, "Your new key");
  await press(page, "Back");
  await press(page, "Back to my wallet");
  await expect(page.locator("main")).toContainText("Somebody asked for a new key for this wallet, in place of your partner's.");
  await expect(async () => {
    await press(phone, "Check again");
    await expect(phone.getByRole("button", { name: "Take over the wallet" })).toBeVisible({ timeout: 6000 });
  }).toPass();
  await press(phone, "Take over the wallet");
  await heading(phone, "Done");
  await press(phone, "Back");
  await balance(phone, /^You have 500 dollars/);
  await open(page, QUICK);
  await askToPay(page, "20");
  await press(phone, "Hear what your partner asks");
  await press(phone, "Approve this ending");
  await heading(phone, "Paid");
  await heading(page, "Paid");
});
