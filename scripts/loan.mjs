// "Close my loan" with real Blend on Stellar TESTNET: borrows lumens, and shows why "the loan ends at 0" matters.
// The passkey is SIMULATED by a software key. Blend's pool is not ours and is used as it is.
import { randomBytes } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { nativeToScVal } from "@stellar/stellar-sdk";
import {
  LINK, ORIGIN, SITE, U, addr, app, attack, call, cost, create, i128, loadKeys, may, mustBeRefused, pay, publicKey, read,
  refusedText, say, send, sha256, show, spec,
} from "./lib.mjs";

const { blendPool: POOL, blendReader: READER, lumens: XLM } = JSON.parse(readFileSync("shared/config.json", "utf8"));
const [SUPPLY, WITHDRAW, BORROW, REPAY] = [2, 3, 4, 5]; // RequestType in pool/src/pool/actions.rs
const [LOAN, COLLATERAL, RATE] = [0, 1000, 10n ** 12n]; // how our reader numbers the first coin, and Blend's 12 decimals

const k = loadKeys();
if ((await read(k.deployer, POOL, "get_reserve_list", []))[LOAN] !== XLM) throw new Error("Blend's pool has changed: lumens are not reserve 0");

say("1. A wallet that knows Blend and lumens. It has 200 lumens, saves 150 and borrows 100");
const walletSpec = spec("wallet");
const wallet = await create(k.deployer, "wallet", walletSpec.funcArgsToScVals("__constructor", {
  owner: publicKey(k.owner), partner: undefined, names: [],
  setup: { site: sha256(SITE), origin: Buffer.from(ORIGIN), recovery: k.recovery.publicKey(), change_wait: 86_400n, recovery_wait: 259_200n },
  apps: [app(XLM, "lumens", ["transfer"], true), app(POOL, "Blend", ["submit"], false, READER)],
}));
await send(k.deployer, call(XLM, "transfer", [addr(k.deployer.publicKey()), addr(wallet), i128(200n * U)]));

const thief = k.thief.publicKey();
const rate = async () => BigInt((await read(k.deployer, POOL, "get_reserve", [addr(XLM)])).data.d_rate);
const up = (a, b) => (a + b - 1n) / b;
const see = async () => {
  const [inHand, { keep, debt }, thiefHas, now] = await Promise.all([
    read(k.deployer, XLM, "balance", [addr(wallet)]), read(k.deployer, READER, "look", [addr(POOL), addr(wallet)]), read(k.deployer, XLM, "balance", [addr(thief)]), rate(),
  ]);
  const n = (m, id) => BigInt((m instanceof Map ? m.get(id) : m[id]) ?? 0n);
  return { inHand: String(inHand), savedShares: String(n(keep, COLLATERAL)), debtShares: String(n(debt, LOAN)), owed: String(up(n(debt, LOAN) * now, RATE)), thiefHas: String(thiefHas) };
};
// What is owed grows with every ledger, so only what cannot grow by itself is compared after a refusal.
const w = { id: wallet, spec: walletSpec, owner: k.owner, payer: k.deployer, see: async () => { const { owed, ...rest } = await see(); return rest; } };
const rules = await read(k.deployer, wallet, "rules", []);
const ending = (least, most_out, lines = []) => ({
  id: randomBytes(32), rules, coins: [[XLM, { least, most_out }]], gets: [], lines: lines.map(([id, debt, amount, by]) => ({ app: POOL, id, debt, amount, by })),
  until: BigInt(Math.floor(Date.now() / 1000) + 240),
});
const submit = (requests, permits = [], to = wallet) => ({
  to: POOL, f: "submit", may: permits,
  args: [addr(wallet), addr(wallet), addr(to), nativeToScVal(requests.map(([type, n]) => ({ request_type: type, address: addr(XLM), amount: i128(n) })), {
    type: { request_type: ["symbol", "u32"], address: ["symbol", null], amount: ["symbol", null] },
  })],
});
const gives = (n) => [may(XLM, "transfer", [addr(wallet), addr(POOL), i128(n)])];
const results = [];
const record = async (name, result, end, before, done) => {
  const r = { name, result, sentence: await read(k.deployer, wallet, "say", walletSpec.funcArgsToScVals("say", { end })), before, after: await see(), ...(result === "WENT THROUGH" ? { cost: cost(done) } : {}), link: LINK + done.hash };
  results.push(r);
  show(r);
  return r;
};
async function honest(name, step, end) {
  const before = await see();
  const done = await pay(w, [step], end);
  if (done.status !== "SUCCESS") throw new Error(`${name} failed ${LINK}${done.hash}`);
  return record(name, "WENT THROUGH", end, before, done);
}
const HUGE = 2n ** 100n;
async function refused(name, step, end, loose) {
  const before = await see();
  const { before: was, done } = await attack(w, [step], { ...loose, id: end.id }, end);
  mustBeRefused(name, done, 704, was, await w.see());
  return record(name, refusedText(704), end, before, done);
}

const { data } = await read(k.deployer, POOL, "get_reserve", [addr(XLM)]);
await honest("Honest: save 150 lumens in Blend", submit([[SUPPLY, 150n * U]], gives(150n * U)), ending(50n * U, 150n * U, [[COLLATERAL, false, ((150n * U * RATE) / data.b_rate) * 99n / 100n, 0n]]));
const LOANED = 100n * U;
const borrow = async (name) => {
  const [{ inHand }, most] = [await see(), up(LOANED * RATE, await rate())];
  await honest(name, submit([[BORROW, LOANED]]), ending(BigInt(inHand) + LOANED, 0n, [[LOAN, true, most, most]]));
  say("   Waiting a minute, so that interest is added");
  await new Promise((r) => setTimeout(r, 60_000));
  return BigInt(inHand) + LOANED;
};
let inHand = await borrow("Honest: borrow 100 lumens");
const atZero = (n) => ending(inHand - n, n, [[LOAN, true, 0n, 0n]]);
const exact = submit([[REPAY, LOANED]], gives(LOANED));

say("2. The owner pays back what was borrowed. The ending says that the loan ends at 0");
await refused('Pay back 100, approved as "the loan ends at 0"', exact, atZero(LOANED), ending(0n, HUGE));

say("3. A little more than is owed. Blend gives the rest back");
const cent = U / 100n;
const { owed } = await see();
const closing = (BigInt(owed) * 1001n / 1000n / cent + 1n) * cent; // the same as `toClose` in the page
await refused("Close the loan, but the request also sends the savings to a thief", submit([[REPAY, closing], [WITHDRAW, 50n * U]], gives(closing), thief), atZero(closing), ending(0n, HUGE, [[COLLATERAL, false, 0n, HUGE]]));
const closed = await honest('Close the loan, approved as "the loan ends at 0"', submit([[REPAY, closing]], gives(closing)), atZero(closing));
if (closed.after.debtShares !== "0") throw new Error("The loan is still open");
console.log(`It cost ${inHand - BigInt(closed.after.inHand)} of the ${closing} that were sent (7 decimals).`);

say("4. The same loan again, and the same payment of 100, approved only as a spending limit");
inHand = await borrow("Honest: borrow 100 lumens again");
const left = await honest("Pay back 100, approved only as a spending limit", exact, ending(inHand - LOANED, LOANED));
if (BigInt(left.after.debtShares) === 0n) throw new Error("Nothing was left of the loan, so this run shows nothing");

writeFileSync("deployments/loan.json", JSON.stringify({
  network: "Stellar testnet", when: new Date().toISOString(), passkey: "SIMULATED by a software key",
  contracts: { wallet, blend_reader: READER, blend_pool: POOL, lumens: XLM }, results,
}, null, 2) + "\n");
say("Saved in deployments/loan.json");
