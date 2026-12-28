// "Savings and loans" with the real Blend test pool: borrow, pay back some, a loan that would stay open, and closing it.
import { Address, scValToNative, nativeToScVal, xdr } from "@stellar/stellar-sdk";
import { expect, type Page } from "@playwright/test";
import config from "../../shared/config.json" with { type: "json" };
import { accessible, balance, byKey, heading, newWallet, test } from "./helpers.ts";

if (!process.env.VOW_WALLET_URL) test.use({ baseURL: "http://localhost:5176" });
const ending = (page: Page) => page.locator("#sentence");
async function fill(page: Page, label: string, n: string) {
  await page.getByLabel(label).fill(n);
  await page.keyboard.press("Enter");
}
async function approveIt(page: Page) {
  await byKey(page, "Approve this ending");
  await heading(page, "Paid");
  await byKey(page, "Back to my wallet");
  await heading(page, "Your wallet");
}

/** Stellar's true answers, but with a smaller debt: as if the page had looked long ago, before the loan grew. */
async function oldDebt(page: Page) {
  const reader = new Address(config.blendReader).toScAddress();
  await page.route(config.rpc, async (route) => {
    const body = route.request().postDataJSON();
    if (body?.method !== "simulateTransaction") return route.continue();
    const { operations } = (xdr.TransactionEnvelope.fromXdr(body.params.transaction, "base64").value as xdr.TransactionV1Envelope).tx;
    const { hostFunction } = operations[0]!.body.value as xdr.InvokeHostFunctionOp;
    const call = hostFunction.value as xdr.InvokeContractArgs;
    if (JSON.stringify(call.contractAddress) !== JSON.stringify(reader) || call.functionName.toString() !== "look") return route.continue();
    const reply = await route.fetch();
    const json = await reply.json();
    const { keep, debt } = scValToNative(xdr.ScVal.fromXdr(json.result.results[0].xdr, "base64")) as { keep: Record<string, bigint>; debt: Record<string, bigint> };
    const table = (m: Record<string, bigint>, part = 100n) => xdr.ScVal.scvMap(Object.entries(m).map(([id, n]) => new xdr.ScMapEntry({ key: nativeToScVal(Number(id), { type: "u32" }), val: nativeToScVal((n * part) / 100n, { type: "i128" }) })));
    const word = (w: string) => nativeToScVal(w, { type: "symbol" });
    json.result.results[0].xdr = xdr.ScVal.scvMap([new xdr.ScMapEntry({ key: word("debt"), val: table(debt, 90n) }), new xdr.ScMapEntry({ key: word("keep"), val: table(keep) })]).toXdr("base64");
    await route.fulfill({ response: reply, json });
  });
}

test("a real loan by keyboard: borrowed, partly paid back, and closed to exactly 0", async ({ page }) => {
  test.setTimeout(300_000);
  await newWallet(page);
  await byKey(page, "Savings and loans");
  await expect(page.locator("p.sentence")).toHaveText("You have 0 dollars in Demo Savings. You have no savings in Blend yet.");
  await expect(page.getByRole("button", { name: /loan|Borrow|Pay back/ })).toHaveCount(0);
  await accessible(page);
  await byKey(page, "Swap dollars for lumens");
  await fill(page, "How many dollars do you want to swap?", "10");
  await heading(page, "How this will end");
  await approveIt(page);
  await byKey(page, "Savings and loans");
  await byKey(page, "Save lumens in Blend");
  await fill(page, "How many lumens do you want to save?", "60");
  await approveIt(page);

  // Borrow, but not more than half of the savings behind it.
  await byKey(page, "Savings and loans");
  await byKey(page, "Borrow lumens from Blend");
  await accessible(page);
  await fill(page, "How many lumens do you want to borrow?", "31");
  await expect(page.getByRole("status")).toHaveText("That is more than half of your savings there. Borrow less, or save more first.");
  await fill(page, "How many lumens do you want to borrow?", "20");
  await expect(ending(page)).toHaveText(/^You pay at most 0 lumens and keep at least [\d.]+\. Your debt number 0 in Blend ends at ([\d.]+) units or less, and rises by at most \1 units\. Nothing else changes\.$/);
  await approveIt(page);
  await balance(page, /You owe about 20(\.01)? lumens to Blend\.$/);

  await byKey(page, "Savings and loans");
  await expect(page.locator("p.sentence")).toHaveText(/You owe about 20(\.01)? lumens to Blend\.$/);
  await accessible(page);
  await byKey(page, "Pay back some");
  await accessible(page);
  await fill(page, "How many lumens do you want to pay back?", "5");
  await expect(ending(page)).toHaveText(/^You pay at most 5 lumens and keep at least [\d.]+\. Your debt number 0 in Blend ends at [\d.]+ units or less, and rises by at most 0 units\. Nothing else changes\.$/);
  await expect(page.locator("main")).not.toContainText("closes your loan");
  await approveIt(page);

  // Almost everything: the page says that the loan would stay open, and offers to close it.
  await byKey(page, "Savings and loans");
  await byKey(page, "Pay back some");
  await fill(page, "How many lumens do you want to pay back?", "15");
  await heading(page, "Your loan would stay open");
  await expect(page.locator("main")).toContainText(/You owe about 15\.01 lumens\. After this, the loan would still be open, with about 0\.\d+ lumens left\. That grows again\./);
  await accessible(page);

  // An old look at the debt gives too small an amount. The wallet's check sees it, and the page offers the right one.
  await oldDebt(page);
  await byKey(page, "Close my loan");
  await heading(page, "Be careful");
  await expect(page.locator("main")).toContainText("this payment tried to leave a part of your loan open.");
  await accessible(page);
  await page.unrouteAll({ behavior: "wait" });
  await byKey(page, "Close my loan with the right amount");
  await heading(page, "How this will end");
  await expect(page.locator("main")).toContainText("This closes your loan. That is the page's summary. Your wallet contract says:");
  await expect(ending(page)).toHaveText(/^You pay at most 15\.0[234] lumens and keep at least [\d.]+\. Your debt number 0 in Blend ends at 0 units or less, and rises by at most 0 units\. Nothing else changes\.$/);
  await accessible(page);
  await approveIt(page);
  await balance(page, /lumens in Blend\.$/);
  await byKey(page, "Savings and loans");
  await expect(page.locator("p.sentence")).toHaveText(/^You have 0 dollars in Demo Savings\. Your savings in Blend are worth about (59\.99|60) lumens today\.$/);
  await expect(page.getByRole("button", { name: /my loan|Pay back/ })).toHaveCount(0);

  // The day tells a loan from savings, and the loan is not counted as growth.
  await byKey(page, "Back to my wallet");
  await byKey(page, "Read my day");
  await heading(page, /^Today, /);
  await expect(page.locator("p.sentence")).toHaveText(/You put 60 lumens in savings\. You borrowed 20 lumens\. You paid back (about )?20(\.\d+)? lumens of a loan\./);
  await accessible(page);
  await byKey(page, "Back to my wallet");
  await byKey(page, "Savings and loans");
  await byKey(page, "How much has it grown?");
  await expect(page.getByRole("status")).toHaveText(/^It has (grown by 0\.00\d+ lumens since you put it in|not grown yet)/);
});
