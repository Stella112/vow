import { AxeBuilder } from "@axe-core/playwright";
import { expect, test as base, type Page } from "@playwright/test";

/** A page with a SIMULATED passkey, that fails on any page error or blocked resource. */
const test = base.extend<{ page: Page; networkFaults: boolean }>({
  networkFaults: [false, { option: true }],
  page: async ({ page, networkFaults }, use) => {
    const wrong: string[] = [];
    page.on("pageerror", (e) => wrong.push(e.message));
    page.on("console", (m) => { if (m.type() === "error") wrong.push(m.text()); });
    const devtools = await page.context().newCDPSession(page);
    await devtools.send("WebAuthn.enable");
    await devtools.send("WebAuthn.addVirtualAuthenticator", {
      options: { protocol: "ctap2", transport: "internal", hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true },
    });
    await use(page);
    expect(wrong.filter((w) => !networkFaults || !w.includes("net::ERR_FAILED"))).toEqual([]);
  },
});

const heading = (page: Page, text: string) => expect(page.getByRole("heading", { level: 1, name: text, exact: true })).toBeVisible();
const press = (page: Page, name: string) => page.getByRole("button", { name, exact: true }).click();

async function accessible(page: Page) {
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"]).analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(" ")}`)).toEqual([]);
  const small = await page.locator("button, a.button, a.plain, label.check, input[type=text]").evaluateAll((all) => all.filter((x) => x.getBoundingClientRect().height < 48).map((x) => x.textContent));
  expect(small, "touch areas under 48 pixels").toEqual([]);
  await expect(page.getByRole("heading", { level: 1 })).toBeFocused();
}

async function newWallet(page: Page) {
  await page.goto("/");
  await heading(page, "Welcome to VOW");
  await press(page, "Create my wallet");
  await heading(page, "Your wallet");
  await balance(page, "You have 500 dollars. You have 0 dollars in Demo Savings.");
}
const balance = (page: Page, text: string) => expect(page.locator("p.sentence")).toHaveText(text);

async function deposit(page: Page) {
  await press(page, "Put 200 dollars in savings");
  await heading(page, "How this will end");
  await expect(page.locator("#sentence")).toHaveText("You pay at most 200 dollars and keep at least 300. Your savings number 0 in Demo Savings end at 200 or more, and fall by at most 0. Nothing else changes.");
  await press(page, "Approve this ending");
  await heading(page, "Paid");
  await press(page, "Back to my wallet");
  await balance(page, "You have 300 dollars. You have 200 dollars in Demo Savings.");
}

async function askFrom(page: Page, trick?: string, price = "50") {
  await page.getByRole("link", { name: trick ? "Go to the scam shop" : "Go to the honest shop" }).click();
  if (trick) await page.getByLabel(trick).check();
  await press(page, "Pay with VOW");
  await heading(page, "A shop wants a payment");
  await page.getByLabel("What price did you agree to, in dollars?").fill(price);
  await press(page, "Next: hear the ending");
}

test("honest shop, start to finish, every screen accessible", async ({ page }) => {
  await page.goto("/");
  await accessible(page);
  await newWallet(page);
  await accessible(page);
  await press(page, "Hide my balance");
  await balance(page, "Your balance is hidden.");
  await press(page, "Show my balance");

  await page.getByRole("link", { name: "Go to the honest shop" }).click();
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
  await expect(page.getByRole("status")).toHaveText("Paid.");
  await accessible(page);
  console.log("PAID   ", await page.getByRole("link", { name: /Stellar record/ }).getAttribute("href"));
  await press(page, "Back to my wallet");
  await balance(page, "You have 450 dollars. You have 0 dollars in Demo Savings.");
});

test("scams that reach the ledger are stopped there", async ({ page }) => {
  await newWallet(page);
  await deposit(page);
  for (const trick of ["Take 100 more than the price", "Empty the savings", "Borrow in your name"]) {
    await askFrom(page, trick);
    await heading(page, "Be careful");
    await expect(page.locator("#sentence")).toHaveText("Lucky Shop gets 50 dollars. You pay at most 50 dollars and keep at least 250. Nothing else changes.");
    if (trick.startsWith("Take")) await accessible(page);
    await press(page, "Approve this ending anyway");
    await heading(page, "Stopped");
    await expect(page.getByRole("status")).toHaveText("Stopped. Your money is safe.");
    if (trick.startsWith("Take")) await accessible(page);
    const link = (await page.getByRole("link", { name: /Stellar record/ }).getAttribute("href"))!;
    console.log("STOPPED", trick, link);
    // Ask Stellar itself: it was really sent, and really failed inside the contract.
    const record = await (await page.request.get(`https://horizon-testnet.stellar.org/transactions/${link.split("/").pop()}`)).json();
    expect(record.successful).toBe(false);
    const operations = await (await page.request.get(`https://horizon-testnet.stellar.org/transactions/${record.hash}/operations?include_failed=true`)).json();
    expect(operations._embedded.records[0].type).toBe("invoke_host_function");
    await press(page, "Back to my wallet");
    await balance(page, "You have 300 dollars. You have 200 dollars in Demo Savings.");
  }
});

test("scams the wallet never allows, and saying no", async ({ page }) => {
  await newWallet(page);
  const blocked: [string, RegExp][] = [
    ["Secretly change the shop's code", /An app changed its code since your wallet met it/],
    ["Use a fake coin with the same name", /It uses an app or coin your wallet does not know/],
    ["Hide a permission to take money later", /It asks for something your wallet never allows/],
  ];
  for (const [trick, reason] of blocked) {
    await askFrom(page, trick);
    await heading(page, "Stopped");
    await expect(page.locator("main")).toContainText(reason);
    await expect(page.locator("main")).toContainText("nothing was sent and there is no Stellar record");
    await press(page, "Back to my wallet");
  }
  await askFrom(page, "Send the money to somebody else");
  await heading(page, "Be careful");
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

test.describe("the page never says something untrue about money", () => {
  test.use({ networkFaults: true });

  test("while waiting, and when an answer is lost", async ({ page }) => {
    await newWallet(page);
    await askFrom(page);
    await page.route("**/api/send", async (r) => { await new Promise((d) => setTimeout(d, 4000)); await r.continue(); });
    await press(page, "Approve this ending");
    await expect(page.getByRole("status")).toHaveText("Approved. Waiting for Stellar.");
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
