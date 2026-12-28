// Records one real robbery of two wallets, for "See one that was recorded earlier".
// Run "npm run build:local" first. It presses the page's own button and reads everything from Stellar.
import { writeFileSync, readFileSync } from "node:fs";
import { spawn } from "node:child_process";
import { chromium } from "@playwright/test";
import { Account, Address, Operation, TransactionBuilder, rpc, scValToNative } from "@stellar/stellar-sdk";

const config = JSON.parse(readFileSync("shared/config.json", "utf8"));
const server = new rpc.Server(config.rpc);
const read = async (contract, f, args) => {
  const tx = new TransactionBuilder(new Account(config.payer, "0"), { fee: "100", networkPassphrase: config.passphrase })
    .addOperation(Operation.invokeContractFunction({ contract, function: f, args: args.map((a) => new Address(a).toScVal()) })).setTimeout(60).build();
  return scValToNative((await server.simulateTransaction(tx)).result.retval);
};
const number = (m) => String((m instanceof Map ? m.get(0) : m[0]) ?? 0);
const balances = async (who) => {
  const [inHand, { keep, debt }] = await Promise.all([read(config.coin, "balance", [who]), read(config.savings, "look", [config.savings, who])]);
  return { inHand: String(inHand), saved: number(keep), owed: number(debt) };
};

const site = spawn(process.execPath, ["node_modules/vite/bin/vite.js", "preview", "--mode", "wallet", "--port", "5179", "--bypass-lock"], { stdio: "ignore", env: { ...process.env, VOW_PAIRS: "1" } });
const browser = await chromium.launch({ channel: "chrome" });
try {
  for (let n = 0; n < 60 && !(await fetch("http://localhost:5179/").catch(() => null)); n++) await new Promise((r) => setTimeout(r, 500));
  const page = await browser.newPage();
  let before;
  await page.route("**/api/pair", async (route) => {
    const reply = await route.fetch();
    const pair = await reply.json();
    before = { pair, ordinary: await balances(pair.ordinary), vow: await balances(pair.vow) };
    await route.fulfill({ response: reply });
  });
  await page.goto("http://localhost:5179/#two-wallets");
  await page.getByRole("button", { name: "Rob them both" }).click();
  await page.getByRole("heading", { level: 1, name: "One wallet was robbed" }).waitFor({ timeout: 90_000 });
  const side = async (who, name) => {
    const hash = (await page.getByRole("region", { name, exact: true }).getByRole("link").getAttribute("href")).split("/").pop();
    const found = await server.getTransaction(hash);
    const events = found.diagnosticEventsXdr.filter((e) => !String(e.event.body.value.topics[0].value).includes("core_metrics"));
    return { address: before.pair[who], before: before[who], after: await balances(before.pair[who]), ok: found.status === "SUCCESS", hash, events: events.map((e) => e.toXdr("base64")) };
  };
  const [ordinary, vow] = [await side("ordinary", "An ordinary wallet"), await side("vow", "VOW")];
  await page.getByRole("button", { name: "See how it was stopped" }).click();
  const sentence = /approved: "(.+)"/.exec(await page.getByText("The ending that VOW approved").innerText())[1];
  const tried = /tried to (.+?)\. We sent/.exec(await page.getByText("VOW would have warned you too").innerText())[1];
  const date = new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
  writeFileSync("web/wallet/src/recorded.json", JSON.stringify({ about: "One real robbery on Stellar's test network, made by scripts/record-pair.mjs", date, scam: "savings", sentence, tried, ordinary, vow }, null, 1) + "\n");
  console.log(date, "\nordinary", ordinary.hash, ordinary.before, ordinary.after, ordinary.events.length, "\nvow", vow.hash, vow.before, vow.after, vow.events.length, "\n", sentence, "\n", tried);
} finally {
  await browser.close();
  site.kill();
}
