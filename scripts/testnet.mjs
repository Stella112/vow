// Deploys VOW to Stellar TESTNET, then makes one honest payment and sends five attacks.
// Every run makes new contracts. The passkey is SIMULATED by a software key.
import { randomBytes } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { Asset, Operation, nativeToScVal } from "@stellar/stellar-sdk";
import {
  LINK, NETWORK, ORIGIN, SITE, U, WASM, addr, app, attack, bytes, call, cost, create, i128, loadKeys, may, mustBeRefused,
  pay, publicKey, read, refusedText, say, send, server, sha256, show, spec,
} from "./lib.mjs";

const k = loadKeys();
const specs = { wallet: spec("wallet"), scam_shop: spec("scam_shop") };
const accounts = [k.deployer, k.issuer, k.thief, k.recovery];

say("1. Free test money");
await Promise.all(accounts.map(async (a) => server.getAccount(a.publicKey()).catch(() => server.fundAddress(a.publicKey()))));

say("2. Uploading code, making the test coin");
const names = ["wallet", "demo_savings", "honest_shop", "scam_shop", "demo_switcher", "demo_greedy_shop"];
const hashes = Object.fromEntries(names.map((name) => [name, sha256(readFileSync(`${WASM}vow_${name}.wasm`))]));
// The two programs of the changing shop. The others are uploaded when they are made.
await Promise.all([
  send(k.recovery, Operation.uploadContractWasm({ wasm: readFileSync(`${WASM}vow_honest_shop.wasm`) })),
  send(k.deployer, Operation.uploadContractWasm({ wasm: readFileSync(`${WASM}vow_demo_greedy_shop.wasm`) })),
]);
const coin = new Asset("VUSD", k.issuer.publicKey());
const usd = coin.contractId(NETWORK);
// The thief's own coin with the very same name.
const fake = new Asset("VUSD", k.thief.publicKey());
const makeCoin = async (who, asset) => {
  const there = await read(who, asset.contractId(NETWORK), "decimals", []).then(() => true, () => false);
  if (!there) await send(who, Operation.createStellarAssetContract({ asset }));
};
await Promise.all([
  makeCoin(k.issuer, coin),
  send(k.thief, Operation.changeTrust({ asset: coin })).then(() => makeCoin(k.thief, fake)),
]);


say("3. Shops and demo savings");
const [savings, shop, scam, switcher] = await Promise.all([
  create(k.issuer, "demo_savings", [addr(k.issuer.publicKey()), addr(usd)]),
  create(k.recovery, "honest_shop", []),
  create(k.deployer, "scam_shop", [addr(k.thief.publicKey())]),
  create(k.thief, "demo_switcher", [addr(k.thief.publicKey()), bytes(hashes.honest_shop), bytes(hashes.demo_greedy_shop)]),
]);
const switchShop = await read(k.deployer, switcher, "shop", []);

say("4. The wallet");
const setup = { site: sha256(SITE), origin: Buffer.from(ORIGIN), recovery: k.recovery.publicKey(), change_wait: 86_400n, recovery_wait: 259_200n };
const wallet = await create(k.deployer, "wallet", specs.wallet.funcArgsToScVals("__constructor", {
  owner: publicKey(k.owner), partner: undefined, setup, names: [],
  apps: [
    app(usd, "dollars", ["transfer"], true),
    app(savings, "Demo Savings", ["deposit", "withdraw", "borrow"], false, savings),
    app(shop, "Corner Shop", ["checkout"], false),
    app(scam, "Lucky Shop", ["checkout"], false),
    app(switchShop, "Changing Shop", ["checkout"], false),
  ],
}));
await send(k.issuer, call(usd, "mint", [addr(wallet), i128(700n * U)]));
await send(k.issuer, call(usd, "mint", [addr(savings), i128(10_000n * U)]));

const w = { id: wallet, spec: specs.wallet, owner: k.owner, payer: k.deployer, see: () => see() };
const move = (to, n) => [addr(wallet), addr(to), i128(n)];
const rules = await read(k.deployer, wallet, "rules", []);
/** Keep at least `keep`, let at most `out` leave. Lines: [is it debt, where it ends, how far it may move]. */
const ending = (keep, out, gets, lines = []) => ({
  id: randomBytes(32),
  rules,
  coins: [[usd, { least: keep * U, most_out: out * U }]],
  gets: gets.map(([who, n]) => ({ coin: usd, who, amount: n * U })),
  lines: lines.map(([debt, n, by]) => ({ app: savings, id: 0, debt, amount: n * U, by: by * U })),
  until: BigInt(Math.floor(Date.now() / 1000) + 240),
});
const see = async () => {
  const [mine, position, theirs] = await Promise.all([
    read(k.deployer, usd, "balance", [addr(wallet)]),
    read(k.deployer, savings, "look", [addr(savings), addr(wallet)]),
    read(k.deployer, usd, "balance", [addr(k.thief.publicKey())]),
  ]);
  const n = (m) => (m instanceof Map ? m.get(0) : m[0]) ?? 0n;
  return { inHand: String(mine / U), saved: String(n(position.keep) / U), owed: String(n(position.debt) / U), thiefHas: String(theirs / U) };
};
const sentence = async (end) => read(k.deployer, wallet, "say", specs.wallet.funcArgsToScVals("say", { end }));

say("5. Setup: the owner puts 200 in Demo Savings");
const deposit = await pay(w, [{ to: savings, f: "deposit", args: [addr(wallet), i128(200n * U)], may: [may(usd, "transfer", move(savings, 200n * U))] }], ending(500n, 200n, [], [[false, 200n, 0n]]));
if (deposit.status !== "SUCCESS") throw new Error(`deposit failed ${LINK}${deposit.hash}`);

const results = [];
const record = (r) => { results.push(r); show(r); };

say("6. One honest payment");
{
  const end = ending(450n, 50n, [[shop, 50n]]);
  const before = await see();
  const heard = await sentence(end);
  const done = await pay(w, [{ to: shop, f: "checkout", args: [addr(wallet), addr(usd), i128(50n * U)], may: [may(usd, "transfer", move(shop, 50n * U))] }], end);
  const after = await see();
  if (done.status !== "SUCCESS" || after.inHand !== "450" || after.saved !== "200") throw new Error(`honest payment went wrong ${LINK}${done.hash}`);
  record({ name: "Honest: pay Corner Shop 50", result: "PAID", sentence: heard, before, after, ledger: done.ledger, cost: cost(done), link: LINK + done.hash });
}

say("7. Five attacks. The owner approves: pay the shop 50, at most 50 leaves, keep 400");
const thief = k.thief.publicKey();
const lucky = (trick, ...may) => ({
  shop: scam, may,
  args: specs.scam_shop.funcArgsToScVals("checkout", { from: wallet, coin: usd, price: 50n * U, savings, extra: 100n * U, trick }),
});
const all = 100_000n;
const tricks = [
  { name: "Scam: takes 100 more than the price", why: 704, ...lucky(1, may(usd, "transfer", move(scam, 150n * U))), lines: [] },
  { name: "Scam: empties the savings", why: 704, ...lucky(3, may(usd, "transfer", move(scam, 50n * U)), may(savings, "withdraw", move(thief, 100n * U))), lines: [[false, 0n, all]] },
  { name: "Scam: borrows in the owner's name", why: 704, ...lucky(4, may(usd, "transfer", move(scam, 50n * U)), may(savings, "borrow", move(thief, 100n * U))), lines: [[true, all, all]] },
  {
    name: "Scam: 100 salary lands after the yes and a hidden step takes it", why: 719,
    ...lucky(1, may(usd, "transfer", move(scam, 150n * U))), lines: [],
    between: () => send(k.issuer, call(usd, "mint", [addr(wallet), i128(100n * U)])),
  },
  {
    name: "Scam: the shop's owner switches its code after the yes (real shared code, protocol 28)", why: 707,
    shop: switchShop, args: [addr(wallet), addr(usd), i128(50n * U)], may: [may(usd, "transfer", move(switchShop, 50n * U))], lines: [],
    between: () => send(k.thief, call(switcher, "switch", [nativeToScVal(true)])),
  },
];
for (const t of tricks) {
  const steps = [{ to: t.shop, f: "checkout", args: t.args, may: t.may }];
  const end = ending(400n, 50n, [[t.shop, 50n]]);
  // The same payment number, so that both touch the same ledger entries.
  const loose = { ...ending(0n, all, [[t.shop, 50n]], t.lines), id: end.id };
  const heard = await sentence(end);
  const { before, done } = await attack(w, steps, loose, end, t.between);
  const after = await see();
  mustBeRefused(t.name, done, t.why, before, after);
  record({ name: t.name, result: refusedText(t.why), sentence: heard, before, after, ledger: done.ledger, link: LINK + done.hash });
}

writeFileSync("deployments/testnet.json", JSON.stringify({
  network: "Stellar testnet", when: new Date().toISOString(), passkey: "SIMULATED by a software key", coin: "VUSD, a test coin worth nothing",
  site: SITE,
  contracts: { wallet, coin: usd, demo_savings: savings, honest_shop: shop, scam_shop: scam, switcher, switch_shop: switchShop, fake_coin: fake.contractId(NETWORK) },
  wasm: Object.fromEntries(Object.entries(hashes).map(([n, h]) => [n, h.toString("hex")])),
  setup: { name: "Owner puts 200 in Demo Savings", link: LINK + deposit.hash },
  results,
}, null, 2) + "\n");
say("Saved in deployments/testnet.json");
