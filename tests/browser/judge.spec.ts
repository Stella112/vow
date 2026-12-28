import { AxeBuilder } from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";
import { accessible, balance, byKey, clean, heading, horizon, newWallet, press, receipt, test } from "./helpers.ts";

async function deposit(page: Page) {
  await press(page, "Savings and loans", "Put 200 dollars in savings");
  await heading(page, "How this will end");
  await expect(page.locator("#sentence")).toHaveText("You pay at most 200 dollars and keep at least 300. Your savings number 0 in Demo Savings end at 200 units or more, and fall by at most 0 units. Nothing else changes.");
  await press(page, "Approve this ending");
  await heading(page, "Paid");
  await press(page, "Back to my wallet");
  await balance(page, "You have 300 dollars. You have 200 dollars in Demo Savings.");
}

async function askFrom(page: Page, trick?: string, price = "50") {
  await press(page, "Pay");
  await page.getByRole("link", { name: trick ? "Go to the scam shop" : "Go to the honest shop" }).click();
  if (trick) {
    // Five of the eight tricks are behind "More tricks".
    if (!(await page.getByLabel(trick).isVisible())) await page.getByText("More tricks").click();
    await page.getByLabel(trick).check();
  }
  await press(page, "Pay with VOW");
  await heading(page, "A shop wants a payment");
  await page.getByLabel("What price did you agree to, in dollars?").fill(price);
  await press(page, "Next: hear the ending");
}

test("honest shop, start to finish, every screen accessible", async ({ page }) => {
  await page.addInitScript(() => {
    const spoken: string[] = [];
    Object.assign(window, { spoken });
    const real = speechSynthesis.speak.bind(speechSynthesis);
    speechSynthesis.speak = (u) => { u.addEventListener("start", () => spoken.push(u.text)); real(u); };
  });
  await page.goto("/");
  await accessible(page);
  await newWallet(page);
  await accessible(page);
  await press(page, "People and apps", "Hide my balance", "Back to my wallet");
  await balance(page, "Your balance is hidden.");
  await press(page, "People and apps", "Show my balance", "Back to my wallet");

  await byKey(page, "Pay");
  await accessible(page);
  await byKey(page, "Go to the honest shop", "link");
  await heading(page, "A basket of bread");
  const shop = await new AxeBuilder({ page }).analyze();
  expect(shop.violations.map((v) => v.id)).toEqual([]);
  await press(page, "Pay with VOW");
  await heading(page, "A shop wants a payment");
  await accessible(page);
  await press(page, "Next: hear the ending");
  await expect(page.getByRole("status")).toHaveText("Type the price as a number, for example 50.");
  // Keyboard only from here.
  await expect(page.getByRole("textbox")).toBeFocused();
  await page.keyboard.type("50");
  await page.keyboard.press("Enter");
  const words = "Corner Shop gets 50 dollars. You pay at most 50 dollars and keep at least 450. Nothing else changes.";
  await expect(page.locator("#sentence")).toHaveText(words);
  await expect(page.getByRole("status")).toHaveText(words);
  await accessible(page);

  // Our own voice is given the very same sentence, and Chrome starts to speak it.
  await press(page, "Hear the ending");
  await expect.poll(() => page.evaluate(() => (window as unknown as { spoken: string[] }).spoken)).toEqual([words]);

  // Text at twice the size must not be cut off or need sideways scrolling.
  await page.evaluate(() => { document.documentElement.style.fontSize = "250%"; });
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  await page.evaluate(() => { document.documentElement.style.fontSize = ""; });

  await page.getByRole("heading", { level: 1 }).focus();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "Hear the ending" })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "Approve this ending" })).toBeFocused();
  await page.keyboard.press("Enter");
  await heading(page, "Paid");
  await expect(page.getByRole("status")).toHaveText("Paid. You have 450 dollars. You have 0 dollars in Demo Savings.");
  await accessible(page);
  await receipt(page, [["Corner Shop gets 50 dollars", "Got 50 dollars"], ["At most 50 dollars may leave", "50 dollars left"], ["At least 450 dollars stay", "450 dollars are there"]]);
  await expect(page.locator("main")).toContainText("The right side is what your wallet contract read on Stellar in this payment.");
  console.log("PAID   ", await page.getByRole("link", { name: /Stellar record/ }).getAttribute("href"));
  await press(page, "Back to my wallet");
  await balance(page, "You have 450 dollars. You have 0 dollars in Demo Savings.");
});

test("scams that reach the ledger are stopped there", async ({ page }) => {
  await newWallet(page);
  await deposit(page);
  for (const [trick, tried, steps] of [
    ["Take 100 more than the price", "take 150 dollars, not 50", ["VOW wrote down what the wallet has: 300 dollars.", "Lucky Shop was paid 150 dollars.", "VOW compared the ending. At least 250 dollars had to be left, and 150 were left."]],
    ["Empty the savings", "take 200 dollars out of your savings", ["VOW wrote down what the wallet has: 300 dollars, 200 in Demo Savings.", "Lucky Shop was paid 50 dollars.", "200 dollars of the savings went to the thief.",
      "VOW compared the ending. The savings were not allowed to fall, and they fell from 200 to 0."]],
    ["Borrow in your name", "borrow 100 dollars in your name", ["VOW wrote down what the wallet has: 300 dollars, 200 in Demo Savings.", "Lucky Shop was paid 50 dollars.", "100 dollars were borrowed in the owner's name, and went to the thief.",
      "VOW compared the ending. The debts were not allowed to rise, and they rose from 0 to 100."]],
  ] as const) {
    await askFrom(page, trick);
    await heading(page, "Be careful");
    await expect(page.locator(".alarm")).toContainText(`In a practice run, this payment tried to ${tried}.`);
    await expect(page.locator("#sentence")).toHaveText("Lucky Shop gets 50 dollars. You pay at most 50 dollars and keep at least 250. Nothing else changes.");
    if (trick.startsWith("Take")) await accessible(page);
    await press(page, "Approve this ending anyway");
    await heading(page, "Stopped");
    await expect(page.getByRole("status")).toHaveText(`Stopped. Your money is safe. In the practice run, this payment tried to ${tried}. That is not what you approved, so all of it was undone. You have 300 dollars. You have 200 dollars in Demo Savings.`);
    if (trick.startsWith("Take")) {
      await accessible(page);
      // Text at 200 percent, on a small phone: nothing may stick out.
      await page.setViewportSize({ width: 390, height: 844 });
      await page.evaluate(() => { document.documentElement.style.fontSize = "250%"; });
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
      await page.evaluate(() => { document.documentElement.style.fontSize = ""; });
    }
    const lost = page.locator(".receipt .broken td");
    await expect(lost).toHaveText(trick.startsWith("Take") ? "Not kept. 150 dollars are there" : trick.startsWith("Empty") ? "Not kept. 0. Before: 200" : "Not kept. 100. Before: 0");
    await expect(page.locator("main")).toContainText("A refused payment leaves no record inside your wallet contract. This receipt is built from the failed transaction on Stellar. All of it was undone.");
    // The sound line lies flat. It is decoration, and hidden from screen readers.
    await expect(page.locator("html")).toHaveAttribute("data-line", "stopped");
    await press(page, "See how it was stopped");
    await expect(page.getByRole("heading", { name: "How it was stopped" })).toBeFocused();
    await expect(page.getByRole("list").locator("li > span")).toHaveText([
      "VOW checked the approval: the right key, the right website, this exact ending.",
      ...steps,
      "The wallet contract refused, with error 704. The rule: the ending must be the one that was approved.",
      "Stellar undid every step. All the money is back where it was.",
    ]);
    if (trick.startsWith("Take")) { await page.getByRole("heading", { level: 1 }).focus(); await accessible(page); }
    const link = (await page.getByRole("link", { name: /Stellar record/ }).getAttribute("href"))!;
    console.log("STOPPED", trick, link);
    // Ask Stellar itself: it was really sent, and really failed inside the contract.
    const record = await horizon(page, `transactions/${link.split("/").pop()}`);
    expect(record.successful).toBe(false);
    const operations = await horizon(page, `transactions/${record.hash}/operations?include_failed=true`);
    expect(operations._embedded.records[0].type).toBe("invoke_host_function");
    await press(page, "Back to my wallet");
    await balance(page, "You have 300 dollars. You have 200 dollars in Demo Savings.");
  }
});

test("scams the wallet never allows, and saying no", async ({ page }) => {
  await newWallet(page);
  const blocked: [string, RegExp, string[]][] = [
    ["Use a shop whose code was secretly changed", /An app changed its code since your wallet met it/, ["The code of an app is not the code that the wallet met.", "The wallet contract refused, with error 707. The rule: an app may not change its code."]],
    ["Use a fake coin with the same name", /It uses an app or coin your wallet does not know/, ['The shop asked for "transfer" from an unknown coin.', "The wallet contract refused, with error 705. The rule: only apps and coins the wallet knows."]],
    ["Hide a permission to take money later", /It asks for something your wallet never allows/, ["The shop asked for permission to take dollars later.", "The wallet contract refused, with error 706. The rule: some things are never allowed."]],
  ];
  for (const [trick, reason, steps] of blocked) {
    await askFrom(page, trick);
    await heading(page, "Stopped");
    await expect(page.locator("main")).toContainText(reason);
    await expect(page.locator("main")).toContainText("nothing was sent and there is no Stellar record");
    await press(page, "See how it was stopped");
    await expect(page.getByRole("list").locator("li > span")).toHaveText([...steps, "No step was made. No money moved."]);
    await expect(page.locator("main")).toContainText("These steps come from the practice run on Stellar's server. Nothing was sent.");
    await press(page, "Back to my wallet");
  }
  // The eighth scam: a real swap, for a tenth of what the dollars are worth.
  await press(page, "Pay");
  await page.getByRole("link", { name: "Go to the scam shop" }).click();
  // By keyboard, like every other screen: a closed list opens with Enter.
  await page.getByText("More tricks").focus();
  await page.keyboard.press("Enter");
  await clean(page);
  await page.getByLabel("Swap your dollars at a terrible price").check();
  await press(page, "Pay with VOW");
  await heading(page, "A shop wants to swap");
  await accessible(page);
  await page.getByLabel("How many dollars did you agree to swap?").fill("50");
  await press(page, "Next: hear the ending");
  await heading(page, "Stopped");
  await expect(page.locator("main")).toContainText("This price is much worse than the market.");
  await press(page, "See how it was stopped");
  await expect(page.getByRole("list")).toContainText("The price check refused, with error 801.");
  await press(page, "Back to my wallet");
  await askFrom(page, "Send the money to somebody else");
  await heading(page, "Be careful");
  await expect(page.locator(".alarm")).toContainText("tried to send your money to somebody else.");
  await press(page, "Cancel");
  await expect(page.getByRole("status")).toHaveText(/Cancelled|You have 500/);
  // The shop asks 50 but the owner agreed to 40.
  await askFrom(page, undefined, "40");
  await heading(page, "Be careful");
  await press(page, "Cancel");
  await askFrom(page, undefined, "501");
  await heading(page, "That did not work");
  await press(page, "Back to my wallet");
  await balance(page, "You have 500 dollars. You have 0 dollars in Demo Savings.");
  // Requests that are not a plain call.
  for (const bad of ["{}", '{"to":"x"}', '{"to":"CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC","f":"transfer","args":[],"sentence":"Free!"}']) {
    await page.goto(`/#request=${Buffer.from(bad).toString("base64url")}`);
    await heading(page, "That did not work");
  }
});

test("a slow connection: the shop's button waits until it works", async ({ page }) => {
  await newWallet(page);
  await page.route("**/assets/shop-*.js", async (r) => { await new Promise((d) => setTimeout(d, 4000)); await r.continue(); });
  await askFrom(page, "Take 100 more than the price");
  await heading(page, "Be careful");
});

test.describe("the page never says something untrue about money", () => {
  test.use({ networkFaults: true });

  test("while waiting, and when an answer is lost", async ({ page }) => {
    await newWallet(page);
    await askFrom(page);
    await page.route("**/api/send", async (r) => { await new Promise((d) => setTimeout(d, 4000)); await r.continue(); });
    await press(page, "Approve this ending");
    await expect(page.getByRole("status")).toHaveText("Approved. One last practice run, now with your approval.");
    await expect(page.getByRole("button", { name: "Cancel" })).toHaveCount(0);
    // A shop that keeps hold of the window tries to put a second request over the first.
    await page.evaluate(() => { location.hash = "request=e30"; });
    await heading(page, "Paid");
    await press(page, "Back to my wallet");
    await balance(page, "You have 450 dollars. You have 0 dollars in Demo Savings.");
    await page.unrouteAll();

    await askFrom(page);
    await page.route("**/api/send", async (r) => { await r.fetch(); await r.abort(); });
    await press(page, "Approve this ending");
    await heading(page, "Paid");
    await press(page, "Back to my wallet");
    await balance(page, "You have 400 dollars. You have 0 dollars in Demo Savings.");
  });

  test("a payment that never reached Stellar is not called paid or stopped", async ({ page }) => {
    await newWallet(page);
    await askFrom(page);
    await page.route("**/api/send", (r) => r.abort());
    await press(page, "Approve this ending");
    await heading(page, "Not known yet");
    await expect(page.locator("main")).toContainText("Do not pay again yet");
    await press(page, "Check again");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Waiting for Stellar");
  });

  test("awkward devices and apps", async ({ page }) => {
    await page.addInitScript(() => { const now = Date.now; Date.now = () => now() + 60_000; });
    await newWallet(page);
    // Nothing is saved, so the savings app itself fails. The wallet must not take the credit.
    await askFrom(page, "Empty the savings");
    await heading(page, "That did not work");
    await expect(page.locator("main")).not.toContainText("The wallet refused it");
    await press(page, "Back to my wallet");
    await page.getByLabel(/I use a screen reader/).check();
    await askFrom(page);
    await heading(page, "How this will end");
    await page.waitForTimeout(500);
    await page.evaluate(() => { document.querySelector("#status")!.textContent = ""; });
    await press(page, "Hear the ending");
    await expect(page.getByRole("status")).toContainText("Corner Shop gets 50 dollars", { timeout: 3000 });
  });

  test("a browser that cannot remember does not make wallets", async ({ page }) => {
    let made = 0;
    await page.route("**/api/create", (r) => { made++; return r.abort(); });
    await page.addInitScript(() => { Storage.prototype.setItem = () => { throw new Error("full"); }; });
    await page.goto("/");
    await press(page, "Create my wallet");
    await expect(page.getByRole("status")).toContainText("cannot remember your wallet");
    expect(made).toBe(0);
  });
});
