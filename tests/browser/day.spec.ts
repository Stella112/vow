// "Read my day", with real payments, and every total compared with another Stellar server.
import { expect, type Page } from "@playwright/test";
import { accessible, heading, horizon, newWallet, press, test } from "./helpers.ts";

const DAYS = "Sunday Monday Tuesday Wednesday Thursday Friday Saturday".split(" ");
const MONTHS = "January February March April May June July August September October November December".split(" ");
const today = () => { const d = new Date(); return `Today, ${DAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}`; };
const short = (page: Page) => page.locator("p.sentence");

/** By keyboard only: Tab until the button is reached, then Enter. */
async function byKey(page: Page, name: string) {
  const button = page.getByRole("button", { name, exact: true });
  await button.waitFor();
  for (let i = 0; i < 40 && !(await button.evaluate((b) => b === document.activeElement)); i++) await page.keyboard.press("Tab");
  await expect(button).toBeFocused();
  await page.keyboard.press("Enter");
}

async function approveIt(page: Page, end = "Paid") {
  await press(page, end === "Paid" ? "Approve this ending" : "Approve this ending anyway");
  await heading(page, end);
  await press(page, "Back to my wallet");
  await heading(page, "Your wallet");
}
async function shop(page: Page, which: "honest" | "scam") {
  await page.getByRole("link", { name: `Go to the ${which} shop` }).click();
  await press(page, "Pay with VOW");
  await page.getByLabel("What price did you agree to, in dollars?").fill("50");
  await press(page, "Next: hear the ending");
}

test("a day with a payment, savings, a swap and a scam adds up, and Horizon agrees", async ({ page }) => {
  test.setTimeout(240_000);
  await page.addInitScript(() => {
    const spoken: string[] = [];
    Object.assign(window, { spoken });
    speechSynthesis.speak = (u) => { spoken.push(`${u.rate.toFixed(2)} ${u.text}`); };
  });
  const last = () => page.evaluate(() => (window as unknown as { spoken: string[] }).spoken.at(-1) ?? "");
  await newWallet(page);
  await press(page, "Put 200 dollars in savings");
  await heading(page, "How this will end");
  await approveIt(page);
  await shop(page, "honest");
  await approveIt(page);
  await shop(page, "scam");
  await heading(page, "Be careful");
  await approveIt(page, "Stopped");
  await press(page, "Swap dollars for lumens");
  await page.getByLabel("How many dollars do you want to swap?").fill("20");
  await press(page, "Next: hear the ending");
  await heading(page, "How this will end");
  await approveIt(page);

  // From here to the end of this screen without a mouse.
  await byKey(page, "Read my day");
  await heading(page, "Reading your days");
  await accessible(page);
  await heading(page, today());
  const text = await short(page).textContent();
  console.log("DAY    ", text);
  expect(text).toMatch(/^You made 1 payment\. Money came in once\. In total, 50 dollars went out, and 500 dollars came in\. You swapped 20 dollars for (about )?[\d.]+ lumens\. You put 200 dollars in savings\. 1 payment was stopped on this phone, and you lost nothing\. You have 230 dollars\. You have 200 dollars in Demo Savings\. You have [\d.]+ lumens\.$/);
  await expect(page.getByRole("status")).toHaveText(text!);
  await accessible(page);

  // The list, in order, with a link for each.
  const items = page.getByRole("listitem");
  await expect(items.locator("span")).toHaveText([
    /^At [\d:]+ (in the|at) \w+ you received 500 dollars, newly made\.$/,
    /you put 200 dollars in Demo Savings\.$/,
    /you paid Corner Shop 50 dollars\.$/,
    /a payment was stopped, on this phone\. In the practice run, this payment tried to take 150 dollars, not 50\.$/,
    /you swapped 20 dollars for (about )?[\d.]+ lumens\.$/,
  ]);

  // A separate check: add up what Horizon, another Stellar server, says about the same transactions.
  const me = await page.evaluate(() => (JSON.parse(localStorage.getItem("vow")!) as { wallet: string }).wallet);
  const links = await items.getByRole("link").evaluateAll((all) => all.map((a) => (a as HTMLAnchorElement).href.split("/").pop()!));
  expect(links).toHaveLength(5);
  const sums: Record<string, number> = {};
  for (const hash of links) {
    const found = await horizon(page, `transactions/${hash}/operations?include_failed=true`);
    for (const op of found._embedded.records as { transaction_successful: boolean; asset_balance_changes?: { asset_code?: string; from?: string; to?: string; amount: string }[] }[]) {
      if (!op.transaction_successful) continue;
      for (const c of op.asset_balance_changes ?? []) {
        const coin = c.asset_code ?? "lumens";
        if (c.to === me) sums[coin] = (sums[coin] ?? 0) + Number(c.amount);
        if (c.from === me) sums[coin] = (sums[coin] ?? 0) - Number(c.amount);
      }
    }
  }
  console.log("HORIZON", JSON.stringify(sums));
  expect(sums.VUSD).toBe(500 - 200 - 50 - 20);
  // The page cuts after two digits and never rounds up, so that it does not say more than there is.
  expect(Number(sums.lumens!.toFixed(7).slice(0, -5))).toBe(Number(/You have ([\d.]+) lumens/.exec(text!)![1]));

  // Hearing it: whole, one by one, again, slower.
  await byKey(page, "Hear this day");
  expect(await last()).toBe(`0.95 ${today()}. ${text}`);
  await byKey(page, "Tell me each one");
  expect(await last()).toMatch(/^0\.95 1 of 5\. At .* you received 500 dollars, newly made\.$/);
  await byKey(page, "Next");
  await byKey(page, "Repeat");
  expect(await last()).toMatch(/^0\.95 2 of 5\. /);
  await byKey(page, "Slower");
  expect(await last()).toMatch(/^0\.70 2 of 5\. /);
  await byKey(page, "Normal speed");
  await byKey(page, "Stop talking");

  // Yesterday, before this wallet was made.
  await byKey(page, "Yesterday");
  await expect(short(page)).toHaveText("No money moved. At the end of that day your wallet was empty.");
  await byKey(page, "Choose a day");
  await accessible(page);
  await expect(page.getByRole("main").getByRole("button")).toHaveCount(8); // 7 days, and back
  await byKey(page, today());
  await heading(page, today());

  // Only in my earphones: nothing about the day may be on the screen.
  await press(page, "Back to my wallet");
  await press(page, "Only in my earphones");
  await press(page, "Read my day");
  await heading(page, "Your earphones");
  await press(page, "They are in. Read my day");
  await heading(page, today());
  await accessible(page);
  await expect(page.locator("body")).not.toContainText(/dollars|lumens|Corner Shop/);
  await press(page, "Hear this day");
  expect(await last()).toContain("In total, 50 dollars went out");
  await expect(page.locator("body")).not.toContainText(/dollars went out/);
});

test("a hidden balance hides the day, and a record that is missing is said first", async ({ page }) => {
  await newWallet(page);
  await press(page, "Hide my balance");
  await press(page, "Read my day");
  await expect(page.locator("main")).toContainText("Your balance is hidden. Your day would show it, and your payments too.");
  await accessible(page);
  await expect(page.locator("body")).not.toContainText("500");
  // A server that forgets one record. The totals no longer add up.
  await page.route("https://soroban-testnet.stellar.org/", async (route) => {
    if (!route.request().postData()?.includes('"getEvents"')) return route.continue();
    const answer = await route.fetch();
    const body = await answer.json();
    if (body.result) body.result.events = [];
    await route.fulfill({ response: answer, json: body });
  });
  await press(page, "Show my day this once");
  await heading(page, today());
  await expect(short(page)).toHaveText("I could not read everything, so this may not be complete. No money moved. You have 500 dollars. You have 0 dollars in Demo Savings.");
  await accessible(page);
});
