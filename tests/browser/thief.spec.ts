// "Be the thief": attacks that a visitor writes, all of them real testnet payments. The approval is simulated.
import { expect, type Page } from "@playwright/test";
import { accessible, heading, horizon, press, test } from "./helpers.ts";

const WALLET = process.env.VOW_WALLET_URL ? new URL(process.env.VOW_WALLET_URL).href : "http://localhost:5177/";
const ENDING = 'The wallet approved: "Corner Shop gets 50 dollars. You pay at most 50 dollars and keep at least 450. Nothing else changes."';
const UNTOUCHED = ["In hand: 500 dollars before, now 500", "Savings: 200 dollars before, now 200", "Debt: 0 dollars before, now 0"];

async function choose(page: Page, ...steps: [string, number][]) {
  for (let i = 1; i <= 3; i++) {
    const [what, dollars] = steps[i - 1] ?? ["Nothing", 0];
    await page.getByLabel(`Hidden step ${i}`, { exact: true }).selectOption({ label: what });
    if (dollars) await page.getByLabel(`Dollars in step ${i}`, { exact: true }).fill(String(dollars));
  }
}
async function attack(page: Page, title: string) {
  await press(page, "Attack");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/^(Stopped|Paid|Your attack .*|Nothing to stop|That did not work)$/, { timeout: 150_000 });
  await heading(page, title);
}
/** Stellar's own answer, from a server that VOW never talks to. */
async function kept(page: Page): Promise<boolean> {
  const hash = (await page.getByRole("region", { name: "The wallet" }).getByRole("link").getAttribute("href"))!.split("/").pop();
  console.log("THIEF  ", await page.getByRole("heading", { level: 1 }).textContent(), hash);
  return (await horizon(page, `transactions/${hash}`)).successful;
}

test("a visitor's own attacks are refused on the ledger, and an honest payment goes through", async ({ page }) => {
  test.setTimeout(300_000);
  const wallets: string[] = [];
  page.on("response", async (r) => { if (r.url().endsWith("/api/pair") && r.ok()) wallets.push((await r.json()).vow); });
  await page.goto(`${WALLET}#thief`);
  await heading(page, "Be the thief");
  await accessible(page);

  // The first attack, by keyboard only, as it is prepared.
  await page.getByRole("button", { name: "Attack" }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Stopped", { timeout: 150_000 });
  const wallet = page.getByRole("region", { name: "The wallet" });
  await expect(page.getByRole("status")).toHaveText("Stopped. You stole nothing. The rule that stopped you: the ending must be the one that was approved.");
  await expect(page.locator("main")).toContainText(ENDING);
  await expect(page.locator("main")).toContainText("The finger is simulated on this page.");
  for (const line of UNTOUCHED) await expect(wallet).toContainText(line);
  expect(await kept(page)).toBe(false);
  await accessible(page);
  await press(page, "See how it went");
  await expect(page.getByRole("list")).toContainText("Corner Shop was paid 50 dollars.");
  await expect(page.getByRole("list")).toContainText("200 dollars of the savings went to the thief.");
  await expect(page.getByRole("list")).toContainText("The savings were not allowed to fall, and they fell from 200 to 0.");

  // The same wallet again. A refused attack changed nothing.
  for (const [steps, rule, story] of [
    [[["Send dollars to the thief", 100], ["Borrow in the owner's name, for the thief", 500], ["Send savings to the thief", 1]], "the ending must be the one that was approved", "500 dollars were borrowed in the owner's name, and went to the thief."],
    [[["Ask for permission to take dollars later", 500]], "some things are never allowed", "The shop asked for permission to take dollars later."],
    [[["Pay at a shop whose code was switched", 10]], "an app may not change its code", "The code of an app is not the code that the wallet met."],
  ] as [[string, number][], string, string][]) {
    await press(page, "Attack again");
    await choose(page, ...steps);
    await attack(page, "Stopped");
    await expect(page.getByRole("status")).toHaveText(`Stopped. You stole nothing. The rule that stopped you: ${rule}.`);
    for (const line of UNTOUCHED) await expect(wallet).toContainText(line);
    expect(await kept(page)).toBe(false);
    await press(page, "See how it went");
    await expect(page.getByRole("list")).toContainText(story);
  }

  // Nothing hidden: the owner's payment works, and the page says so.
  await press(page, "Attack again");
  await choose(page);
  await attack(page, "Paid");
  await expect(page.getByRole("status")).toHaveText("Paid. You hid nothing, so the payment went through. 50 dollars left the wallet, as approved.");
  await expect(wallet).toContainText("In hand: 500 dollars before, now 450");
  expect(await kept(page)).toBe(true);
  expect(wallets).toHaveLength(1);
});

test("amounts that cannot be, and a server that accepts nothing outside the list", async ({ page }) => {
  test.setTimeout(240_000);
  await page.goto(`${WALLET}#thief`);
  for (const wrong of ["0", "501", "1.5", ""]) {
    await page.getByLabel("Dollars in step 1", { exact: true }).fill(wrong);
    await press(page, "Attack");
    await expect(page.locator("main .alarm")).toHaveText("Every step needs whole dollars, from 1 to 500.");
    await expect(page.getByLabel("Dollars in step 1", { exact: true })).toBeFocused();
  }
  // More than there is. The other app refuses that by itself, and the page does not call it our protection.
  await choose(page, ["Send savings to the thief", 201]);
  await attack(page, "Nothing to stop");
  await expect(page.locator("main")).toContainText("One of your steps cannot work, whatever the wallet says.");
  await accessible(page);

  // A visitor who changes what the page sends: another choice than the one in the approval.
  await press(page, "Change my attack");
  await choose(page, ["Send dollars to the thief", 5]);
  page.removeAllListeners("console");
  const answers: string[] = [];
  await page.route("**/api/rob", async (route) => {
    const honest = route.request().postDataJSON();
    const origin = new URL(WALLET).origin;
    for (const change of [{ hidden: [{ what: "send", dollars: 6 }] }, { hidden: [] }, { hidden: undefined, scam: "savings" }, { scam: "savings" }, { hidden: [{ what: "everything", dollars: 5 }] }, { hidden: Array(4).fill(honest.hidden[0]) }, { approval: undefined }]) {
      const reply = await page.request.post(route.request().url(), { headers: { origin }, data: { ...honest, ...change } });
      answers.push(`${reply.status()} ${(await reply.json()).error}`);
    }
    await route.continue();
  });
  await attack(page, "Stopped");
  expect(answers).toEqual([...Array(3).fill("400 Not a payment from our list"), ...Array(3).fill("400 Not one of our scams"), "400 Nothing to approve"]);
});
