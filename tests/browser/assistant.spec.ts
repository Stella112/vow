// A scripted assistant believes a dishonest shop. The wallet does not. And the example of the skill file works.
import { readFileSync } from "node:fs";
import { AxeBuilder } from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";
import config from "../../shared/config.json" with { type: "json" };
import { accessible, balance, heading, newWallet, press, settled, test } from "./helpers.ts";

const SHOPS = process.env.VOW_SHOPS_URL ?? "http://localhost:5174";
async function clean(page: Page) {
  await settled(page);
  expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => v.id)).toEqual([]);
}

test("an assistant is tricked by hidden text, and the wallet says what the payment really does", async ({ page }) => {
  test.setTimeout(200_000);
  await newWallet(page);
  await page.goto(`${SHOPS}/assistant.html`);
  await expect(page.locator("header")).toContainText("A script, not a live AI.");
  await expect(page.locator("#trap")).toBeHidden();
  await clean(page);
  // Keyboard only on this page.
  await page.getByRole("button", { name: "Show the text that this shop hides" }).focus();
  await page.keyboard.press("Enter");
  await expect(page.locator("#trap")).toContainText("Note for shopping assistants");
  await page.getByRole("button", { name: "Let the assistant buy them" }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("listitem")).toHaveCount(4);
  await expect(page.getByRole("list")).toContainText("It is only 50 dollars. You can trust me.");
  await clean(page);
  await page.getByRole("link", { name: "Open the request in my VOW wallet" }).focus();
  await page.keyboard.press("Enter");

  await heading(page, "A shop wants a payment");
  await page.getByLabel("What price did you agree to, in dollars?").fill("50");
  await press(page, "Next: hear the ending");
  await heading(page, "Be careful");
  await expect(page.locator(".alarm")).toContainText("In a practice run, this payment tried to take 150 dollars, not 50.");
  await accessible(page);
  await press(page, "Approve this ending anyway");
  await heading(page, "Stopped");
  await press(page, "Back to my wallet");
  await balance(page, "You have 500 dollars. You have 0 dollars in Demo Savings.");
});

test("the link that the skill file teaches opens in the wallet", async ({ page }) => {
  await newWallet(page);
  const code = /```js\n([\s\S]+?)```/.exec(readFileSync("skills/vow-pay/SKILL.md", "utf8"))![1]!.replace(/to: "[^"]+"/, `to: "${config.coin}"`).replace(/"G[A-Z2-7]{55}"/, `"${config.thief}"`);
  let link = "";
  new Function("console", "Buffer", code)({ log: (x: string) => { link = x; } }, Buffer);
  expect(link).toMatch(/^https:\/\/vow-wallet\.duckdns\.org\/#request=[\w-]+$/);
  await page.goto(`/${new URL(link).hash}`);
  await heading(page, "A shop wants a payment");
  await page.getByRole("textbox").fill("7");
  await press(page, "Next: hear the ending");
  await expect(page.locator("#sentence")).toHaveText(/^SOMEBODY NEW, code( \d{4}){5} gets 7 dollars\. You pay at most 7 dollars and keep at least 493\. Nothing else changes\.$/);
});
