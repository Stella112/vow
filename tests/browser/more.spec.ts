import { expect, type Page } from "@playwright/test";
import config from "../../shared/config.json" with { type: "json" };
import { accessible, addPasskey, balance, heading, newWallet, press, test } from "./helpers.ts";

const QUICK = "http://localhost:5175/"; // waits of 20 seconds instead of days
const approveIt = async (page: Page) => {
  await press(page, "Approve this ending");
  await heading(page, "Paid");
  await press(page, "Back to my wallet");
};
async function listen(page: Page) {
  await page.addInitScript(() => {
    const spoken: string[] = [];
    Object.assign(window, { spoken });
    speechSynthesis.speak = (u) => { spoken.push(u.text); };
  });
  return () => page.evaluate(() => (window as unknown as { spoken: string[] }).spoken);
}

test("dollars are swapped for lumens, saved in the real Blend test pool, and taken out again", async ({ page }) => {
  await newWallet(page);
  await press(page, "Swap dollars for lumens");
  await accessible(page);
  await page.getByLabel("How many dollars do you want to swap?").fill("50");
  await press(page, "Next: hear the ending");
  await heading(page, "How this will end");
  await expect(page.locator("#sentence")).toHaveText("You pay at most 50 dollars and keep at least 450. You pay at most 0 lumens and keep at least 99. Nothing else changes.");
  await approveIt(page);
  await balance(page, "You have 450 dollars. You have 0 dollars in Demo Savings. You have 100 lumens.");

  await press(page, "Save in Blend");
  await expect(page.locator("main")).toContainText("Blend is a lending app that VOW did not make.");
  await accessible(page);
  await press(page, "Save lumens in Blend");
  await accessible(page);
  await page.getByLabel("How many lumens do you want to save?").fill("60");
  await press(page, "Next: hear the ending");
  await expect(page.locator("#sentence")).toHaveText(/^You pay at most 60 lumens and keep at least 40\. Your savings number 1000 in Blend end at [\d.]+ units or more, and fall by at most 0 units\. Nothing else changes\.$/);
  await approveIt(page);
  await balance(page, /^You have 450 dollars\. You have 0 dollars in Demo Savings\. You have 40 lumens\. You have about (59\.99|60) lumens in Blend\.$/);

  await press(page, "Save in Blend");
  await press(page, "Take lumens out of Blend");
  await page.getByLabel("How many lumens do you want to take out?").fill("20");
  await press(page, "Next: hear the ending");
  await expect(page.locator("#sentence")).toContainText("You pay at most 0 lumens and keep at least 59.8. Your savings number 1000 in Blend");
  await approveIt(page);
  await balance(page, /You have 60 lumens\. You have about (39\.99|40) lumens in Blend\.$/);
  await press(page, "Swap dollars for lumens");
  await page.getByLabel("How many dollars do you want to swap?").fill("451");
  await press(page, "Next: hear the ending");
  await expect(page.locator("main")).toContainText("You do not have enough dollars. You have 450 dollars.");
});

test("a balance only for earphones is never shown or said by itself", async ({ page }) => {
  const spoken = await listen(page);
  await newWallet(page);
  await press(page, "Only in my earphones");
  await balance(page, "Your balance is only for your earphones.");
  await accessible(page);
  await press(page, "Hear my balance");
  await heading(page, "Your earphones");
  await accessible(page);
  expect((await spoken()).join()).not.toContain("500");
  await expect(page.locator("body")).not.toContainText("500");
  await press(page, "They are in. Say my balance");
  await expect.poll(async () => (await spoken()).at(-1)).toBe("You have 500 dollars. You have 0 dollars in Demo Savings.");
  await expect(page.locator("body")).not.toContainText("You have 500");
  await page.reload();
  await balance(page, "Your balance is only for your earphones.");

  // With a screen reader the words go to that voice, and still not onto the visible screen.
  await page.getByLabel("I use a screen reader").check();
  await press(page, "Hear my balance");
  await expect(page.getByRole("button", { name: "They are in. Say my balance" })).toBeVisible();
  await press(page, "They are in. Say my balance");
  await expect(page.getByRole("status")).toContainText(/500|Still reading/);
  await expect(page.getByRole("status")).toHaveClass("unseen");
});

test("read everything to me: the first press only says the button", async ({ page }) => {
  const spoken = await listen(page);
  const last = async () => (await spoken()).at(-1) ?? "";
  await page.goto("/");
  await page.getByLabel("Read everything to me").check();
  await expect.poll(last).toContain("Welcome to VOW. You hear how a payment will end.");
  await expect.poll(last).toContain("You can press: See the same scam hit two wallets, Hear this, Create my wallet");
  await press(page, "Create my wallet");
  await expect.poll(last).toBe("Create my wallet. Press again to do this.");
  await heading(page, "Welcome to VOW");
  await press(page, "Create my wallet");
  await heading(page, "Your wallet");
  await expect.poll(last).toContain("You have 500 dollars.");
  await accessible(page);

  await press(page, "Put 200 dollars in savings");
  await press(page, "Put 200 dollars in savings");
  await heading(page, "How this will end");
  await expect.poll(last).toContain("You pay at most 200 dollars and keep at least 300.");
  // Hearing two different buttons approves nothing.
  await press(page, "Approve this ending");
  await expect.poll(last).toBe("Approve this ending. Press again to do this.");
  await press(page, "Cancel");
  await expect.poll(last).toBe("Cancel. Press again to do this.");
  await press(page, "Approve this ending");
  await page.waitForTimeout(1500);
  await heading(page, "How this will end");
  await press(page, "Approve this ending");
  await heading(page, "Paid");
  await expect.poll(last).toContain("Paid. You have 300 dollars.");
  await page.getByLabel("I use a screen reader").check();
  await expect(page.getByLabel("Read everything to me")).not.toBeChecked();
});

test("a name that sounds like one the wallet knows gets a warning", async ({ page }) => {
  await newWallet(page);
  await press(page, "People and apps");
  const add = async (name: string, who: string) => {
    await press(page, "Add a person");
    await page.getByLabel("Their name").fill(name);
    await page.getByLabel("Their Stellar address").fill(who);
    await press(page, "Next: hear the change");
    await heading(page, "Add a person");
    await expect(page.locator("#sentence")).toBeVisible();
  };
  await add("Chidi", config.thief);
  await expect(page.locator(".alarm")).toHaveCount(0);
  await press(page, "Approve this");
  await heading(page, "Done");
  await press(page, "Back");
  await add("Chidy", config.payer);
  await expect(page.locator(".alarm")).toContainText("Chidy sounds like Chidi, a name your wallet already knows.");
  await accessible(page);
  await press(page, "Cancel");
  await add("Corner Shopp", config.payer);
  await expect(page.locator(".alarm")).toContainText("sounds like Corner Shop");
});

test("a lost phone comes back through a trusted person's own device, not our server", async ({ page, browser }) => {
  test.setTimeout(240_000);
  const device = async () => {
    const it = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
    await addPasskey(it);
    await it.goto(QUICK);
    return it;
  };
  const open = async (on: Page, link: string) => { await on.goto("about:blank"); await on.goto(link); };
  const [friend, phone, stranger] = [await device(), await device(), await device()];
  await press(friend, "Help somebody else who loses a phone");
  await heading(friend, "Help somebody");
  await accessible(friend);
  const numbers = /numbers: ([\d ]+)\./.exec(await friend.locator("main").innerText())![1]!;
  await open(page, await friend.getByLabel("My helper link").inputValue());
  await heading(page, "Who helps if you lose this phone?");
  await expect(page.locator("main")).toContainText(numbers);
  await accessible(page);
  await press(page, "Yes, they help me");
  await press(page, "Create my wallet");
  await heading(page, "Your wallet");
  await press(page, "Lost phone");
  await expect(page.locator("main")).toContainText("You chose somebody to help you.");
  await expect(page.locator("main")).not.toContainText("Simulated");
  await accessible(page);
  const tell = await page.getByLabel("The link for my trusted person").inputValue();

  // Somebody else's device cannot become the helper.
  await press(stranger, "Help somebody else who loses a phone");
  await heading(stranger, "Help somebody");
  await open(stranger, tell);
  await expect(stranger.locator("main")).toContainText("did not choose this device");

  await open(friend, tell);
  await friend.getByRole("button", { name: /^They lost their phone: wallet/ }).click();
  await open(phone, await friend.getByLabel("The link for their new phone").inputValue());
  await heading(phone, "Get your wallet back");
  await accessible(phone);
  await press(phone, "Make a new key on this phone");
  await expect(phone.locator("main")).toContainText("Your new key is ready");
  await accessible(phone);
  const key = /numbers: ([\d ]+)\./.exec(await phone.locator("main").innerText())![1]!;
  const approve = await phone.getByLabel("The link for my trusted person").inputValue();

  // The stranger has the link and a helper key of their own. The wallet refuses them.
  await open(stranger, approve);
  await press(stranger, "They read the same numbers. Ask for the new key");
  await expect(stranger.getByRole("status")).toContainText("did not accept this in the practice run");

  await open(friend, approve);
  await heading(friend, "A new key for them");
  await expect(friend.locator("main")).toContainText(key);
  await accessible(friend);
  await press(friend, "They read the same numbers. Ask for the new key");
  await heading(friend, "Asked");
  console.log("ASKED  ", await friend.getByRole("link", { name: /Stellar record/ }).getAttribute("href"));

  await press(page, "Back to my wallet");
  await expect(page.locator("main")).toContainText("Somebody asked for a new key for this wallet");
  await expect(async () => {
    await press(phone, "Check again");
    await expect(phone.getByRole("button", { name: "Take over the wallet" })).toBeVisible({ timeout: 6000 });
  }).toPass();
  await press(phone, "Take over the wallet");
  await heading(phone, "Done");
  await press(phone, "Back");
  await balance(phone, "You have 500 dollars. You have 0 dollars in Demo Savings.");
});

test("any website can ask for a payment with a plain link, and cannot choose the price", async ({ page }) => {
  await newWallet(page);
  const wallet = page.url();
  const ask = Buffer.from(JSON.stringify({ to: config.coin, f: "transfer", args: [{ address: "WALLET" }, { address: config.thief }, { i128: "70000000" }] })).toString("base64url");
  await page.route("https://other-shop.example/", (r) => r.fulfill({ contentType: "text/html", body: `<!doctype html><title>Other shop</title><a href="${wallet}#request=${ask}">Pay 7 dollars with VOW</a>` }));
  await page.goto("https://other-shop.example/");
  await page.getByRole("link").click();
  await heading(page, "A shop wants a payment");
  await page.getByRole("textbox").fill("7");
  await press(page, "Next: hear the ending");
  await expect(page.locator("#sentence")).toHaveText(/^SOMEBODY NEW, code( \d{4}){5} gets 7 dollars\. You pay at most 7 dollars and keep at least 493\. Nothing else changes\.$/);
  await press(page, "Cancel");
  await page.goto("https://other-shop.example/");
  await page.getByRole("link").click();
  await page.getByRole("textbox").fill("5");
  await press(page, "Next: hear the ending");
  await heading(page, "Be careful");
  await expect(page.locator(".alarm")).toContainText("tried to take 7 dollars, not 5.");
});
