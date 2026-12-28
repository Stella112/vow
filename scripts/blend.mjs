// Real Blend on Stellar TESTNET: saves lumens in Blend's own pool, then tries to steal them.
// The passkey is SIMULATED by a software key. Blend's pool is not ours and is used as it is.
import { randomBytes } from "node:crypto";
import { writeFileSync } from "node:fs";
import { nativeToScVal, scValToNative } from "@stellar/stellar-sdk";
import {
  LINK, ORIGIN, SITE, U, addr, app, attack, call, cost, create, i128, loadKeys, may, mustBeRefused, pay, publicKey, read,
  refusedText, say, send, sha256, show, spec,
} from "./lib.mjs";

// From blend-utils, testnet.contracts.json. Both are read from the network below before use.
const POOL = "CCEBVDYM32YNYCVNRXQKDFFPISJJCV557CDZEIRBEE4NCV4KHPQ44HGF";
const XLM = "CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC";
const [SUPPLY, WITHDRAW, BORROW] = [2, 3, 4]; // RequestType in pool/src/pool/actions.rs, with collateral
const COLLATERAL = 1000; // how our reader numbers collateral of reserve 0

const k = loadKeys();
const reserves = await read(k.deployer, POOL, "get_reserve_list", []);
if (reserves[0] !== XLM) throw new Error("Blend's pool has changed: lumens are not reserve 0");

say("1. The reader and a wallet that knows Blend and lumens");
const [reader, walletSpec] = [await create(k.deployer, "blend_reader", []), spec("wallet")];
const wallet = await create(k.deployer, "wallet", walletSpec.funcArgsToScVals("__constructor", {
  owner: publicKey(k.owner), partner: undefined, names: [],
  setup: { site: sha256(SITE), origin: Buffer.from(ORIGIN), recovery: k.recovery.publicKey(), change_wait: 86_400n, recovery_wait: 259_200n },
  apps: [app(XLM, "lumens", ["transfer"], true), app(POOL, "Blend", ["submit"], false, reader)],
}));
await send(k.deployer, call(XLM, "transfer", [addr(k.deployer.publicKey()), addr(wallet), i128(100n * U)]));

const thief = k.thief.publicKey();
const see = async () => {
  const [inHand, position, thiefHas] = await Promise.all([
    read(k.deployer, XLM, "balance", [addr(wallet)]),
    read(k.deployer, reader, "look", [addr(POOL), addr(wallet)]),
    read(k.deployer, XLM, "balance", [addr(thief)]),
  ]);
  const n = (m, id) => String((m instanceof Map ? m.get(id) : m[id]) ?? 0n);
  return { inHand: String(inHand), savedShares: n(position.keep, COLLATERAL), debtShares: n(position.debt, 0), thiefHas: String(thiefHas) };
};
const w = { id: wallet, spec: walletSpec, owner: k.owner, payer: k.deployer, see };
const rules = await read(k.deployer, wallet, "rules", []);
const ending = (least, most_out, lines = []) => ({
  id: randomBytes(32), rules, coins: [[XLM, { least, most_out }]], gets: [],
  lines: lines.map(([id, debt, amount, by]) => ({ app: POOL, id, debt, amount, by })),
  until: BigInt(Math.floor(Date.now() / 1000) + 240),
});
const submit = (to, type, n, permits = []) => ({
  to: POOL, f: "submit", may: permits,
  args: [addr(wallet), addr(wallet), addr(to), nativeToScVal([{ request_type: type, address: addr(XLM), amount: i128(n) }], {
    type: { request_type: ["symbol", "u32"], address: ["symbol", null], amount: ["symbol", null] },
  })],
});
const sentence = (end) => read(k.deployer, wallet, "say", walletSpec.funcArgsToScVals("say", { end }));
const results = [];
const record = (r) => { results.push(r); show(r); };

async function honest(name, step, end) {
  const before = await see();
  const heard = await sentence(end);
  const done = await pay(w, [step], end);
  if (done.status !== "SUCCESS") throw new Error(`${name} failed ${LINK}${done.hash}`);
  record({ name, result: "WENT THROUGH", sentence: heard, before, after: await see(), cost: cost(done), link: LINK + done.hash });
}

// Blend turns coins into shares at `b_rate` (12 decimals). The owner is promised 99% of what that gives.
const { data } = await read(k.deployer, POOL, "get_reserve", [addr(XLM)]);
const shares = (((50n * U * 10n ** 12n) / data.b_rate) * 99n) / 100n;

say("2. The owner saves 50 lumens in Blend");
await honest("Honest: save 50 lumens in Blend", submit(wallet, SUPPLY, 50n * U, [may(XLM, "transfer", [addr(wallet), addr(POOL), i128(50n * U)])]), ending(50n * U, 50n * U, [[COLLATERAL, false, shares, 0n]]));

say("3. Two thefts. The owner approves: nothing leaves, nothing else changes");
const { savedShares } = await see();
const HUGE = 2n ** 100n;
for (const t of [
  { name: "Real Blend: savings withdrawn to a thief", step: submit(thief, WITHDRAW, 40n * U), lines: [[COLLATERAL, false, 0n, HUGE]] },
  { name: "Real Blend: loan in the owner's name, money to a thief", step: submit(thief, BORROW, 10n * U), lines: [[0, true, HUGE, HUGE]] },
]) {
  const end = ending(50n * U, 0n);
  const loose = { ...ending(0n, HUGE, t.lines), id: end.id };
  const heard = await sentence(end);
  const { before, done } = await attack(w, [t.step], loose, end);
  const after = await see();
  mustBeRefused(t.name, done, 704, before, after);
  record({ name: t.name, result: refusedText(704), sentence: heard, before, after, link: LINK + done.hash });
}

say("4. The owner takes out her own 20 lumens");
const some = BigInt(savedShares);
await honest("Honest: take 20 of her own lumens out of Blend", submit(wallet, WITHDRAW, 20n * U), ending(70n * U, 0n, [[COLLATERAL, false, some / 2n, some / 2n]]));

writeFileSync("deployments/blend.json", JSON.stringify({
  network: "Stellar testnet", when: new Date().toISOString(), passkey: "SIMULATED by a software key",
  contracts: { wallet, blend_reader: reader, blend_pool: POOL, lumens: XLM }, results,
}, null, 2) + "\n");
say("Saved in deployments/blend.json");
