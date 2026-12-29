import { AxeBuilder } from "@axe-core/playwright";
import { expect, test as base, type Page } from "@playwright/test";
import { again } from "../../shared/again.ts";

/** A SIMULATED passkey device. Each one has its own keys, like a separate phone. */
export async function addPasskey(page: Page) {
  const devtools = await page.context().newCDPSession(page);
  await devtools.send("WebAuthn.enable");
  await devtools.send("WebAuthn.addVirtualAuthenticator", {
    options: { protocol: "ctap2", transport: "internal", hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true },
  });
}

/** A page with a SIMULATED passkey, that fails on any page error or blocked resource. */
export const test = base.extend<{ page: Page; networkFaults: boolean }>({
  networkFaults: [false, { option: true }],
  page: async ({ page, networkFaults }, use) => {
    const wrong: string[] = [];
    page.on("pageerror", (e) => wrong.push(e.message));
    page.on("console", (m) => { if (m.type() === "error") wrong.push(m.text()); });
    await addPasskey(page);
    await use(page);
    expect(wrong.filter((w) => !networkFaults || !w.includes("net::ERR_FAILED"))).toEqual([]);
  },
});

export const heading = (page: Page, text: string | RegExp) => expect(page.getByRole("heading", { level: 1, name: text, exact: true })).toBeVisible();
/** Presses one button after the other, for example a place on the home screen and then something in it. */
export async function press(page: Page, ...names: string[]) {
  for (const name of names) await page.getByRole("button", { name, exact: true }).click();
}

/** By keyboard only: Tab until the button is reached, then Enter. */
export async function byKey(page: Page, name: string, role: "button" | "link" = "button") {
  const button = page.getByRole(role, { name, exact: true });
  await button.waitFor();
  for (let i = 0; i < 40 && !(await button.evaluate((b) => b === document.activeElement)); i++) await page.keyboard.press("Tab");
  await expect(button).toBeFocused();
  await page.keyboard.press("Enter");
}

/** Lists of steps fade in, one line after the other. A line that is half faded has too little contrast for a third of a second. */
export const settled = (page: Page) => page.waitForFunction(() => document.getAnimations().every((a) => a.playState === "finished" || a.effect?.getTiming().iterations === Infinity));

export async function accessible(page: Page) {
  await clean(page);
  await expect(page.getByRole("heading", { level: 1 })).toBeFocused();
}
/** The same for a shop's page, which does not move the focus. */
export async function clean(page: Page) {
  await settled(page);
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"]).analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(" ")}`)).toEqual([]);
  // Only what is on the screen: a hidden link is 0 pixels tall, and nobody can press it.
  const small = await page.locator("button, a.button, a.plain, .go a, label.check, input[type=text], input[type=number], select, summary").evaluateAll((all) => all.filter((x) => x.checkVisibility() && x.getBoundingClientRect().height < 48).map((x) => x.textContent));
  expect(small, "touch areas under 48 pixels").toEqual([]);
}

export async function newWallet(page: Page, at = "/") {
  await page.goto(at);
  await heading(page, "Pay with your eyes closed");
  await press(page, "Create my wallet");
  await heading(page, "Your wallet");
  await balance(page, "You have 500 dollars. You have 0 dollars in Demo Savings.");
}
export const balance = (page: Page, text: string | RegExp) => expect(page.locator("p.sentence")).toHaveText(text);

/** What the receipt says, line by line: approved, then happened. */
export const receipt = (page: Page, lines: [approved: string | RegExp, happened: string | RegExp][]) => expect(page.locator(".receipt tbody tr > *")).toHaveText(lines.flat());

/** Another Stellar server, that VOW never talks to. When it is too busy it sends an error page, and that is not an answer. */
export const horizon = (page: Page, path: string) => again(async () => {
  const reply = await page.request.get(`https://horizon-testnet.stellar.org/${path}`);
  if (!reply.ok()) throw new Error(`Horizon answered ${reply.status()} for ${path}`);
  return reply.json();
}, 2_000);
