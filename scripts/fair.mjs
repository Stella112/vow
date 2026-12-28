// The price check on Stellar TESTNET: an honest swap, a swap with a terrible price, a price feed that
// is too old, and feeds that disagree. The honest swap and the terrible one use the real feeds of
// Reflector and Chainlink. The last two use SIMULATED feeds, because nobody can break the real ones.
// The passkey is SIMULATED by a software key.
import { randomBytes } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { Asset, Keypair, SorobanDataBuilder, nativeToScVal, rpc } from "@stellar/stellar-sdk";
import {
  LINK, NETWORK, ORIGIN, SITE, U, addr, app, approveArgs, attack, build, call, cost, create, i128, loadKeys, may, mustBeRefused, pay, publicKey,
  read, refusedText, say, send, server, sha256, show, spec, submit,
} from "./lib.mjs";

/** Read and checked on 28 December 2026. Sources are in docs/EVIDENCE.md. */
const REFLECTOR = "CCYOZJCOPG34LLQQ7N24YXBM7LL62R7ONMZ3G6WZAAYPB5OYKOMJRN63";
const CHAINLINK = "CBUF6IADAWPWIDWRTHJNINKXHG2UTIQ6TU2F2HRAXWAI7OT3KJPKK6O4";
const XLM_USD = Buffer.from("017be2f55a000332000000000000000000000000000000000000000000000000", "hex");

const k = loadKeys();
const usd = JSON.parse(readFileSync("deployments/testnet.json", "utf8")).contracts.coin;
const lumens = Asset.native().contractId(NETWORK);
const [fairSpec, marketSpec, feedSpec, walletSpec] = ["fair_price", "demo_market", "demo_feed", "wallet"].map(spec);
const fairPrice = (reflector, chainlink) => fairSpec.funcArgsToScVals("__constructor", { feeds: { reflector, symbol: "XLM", chainlink, data_id: XLM_USD } });
const market = (feed, cut) => marketSpec.funcArgsToScVals("__constructor", { market: { feed, symbol: "XLM", takes: usd, gives: lumens, cut } });

say("1. The price check with the real feeds, an honest market, and one that keeps nine tenths");
const fair = await create(k.deployer, "fair_price", fairPrice(REFLECTOR, CHAINLINK));
const honest = await create(k.deployer, "demo_market", market(REFLECTOR, 0));
const greedy = await create(k.deployer, "demo_market", market(REFLECTOR, 900));
say("2. The same with SIMULATED feeds");
const [feedA, feedB] = [await create(k.deployer, "demo_feed", [addr(k.deployer.publicKey())]), await create(k.deployer, "demo_feed", [addr(k.deployer.publicKey())])];
const checkSim = await create(k.deployer, "fair_price", fairPrice(feedA, feedB));
const now = () => BigInt(Math.floor(Date.now() / 1000));
const set = (feed, price, ago = 60n) => send(k.deployer, call(feed, "set", feedSpec.funcArgsToScVals("set", { last: { price, timestamp: now() - ago }, decimals: 14 })));

say("3. Free test lumens for the two markets");
const fund = async (to) => {
  const giver = Keypair.random();
  await server.fundAddress(giver.publicKey());
  await send(giver, call(lumens, "transfer", [addr(giver.publicKey()), addr(to), i128(9_990n * U)]));
};
for (const some of [[honest, honest, honest], [honest, honest, greedy], [honest, honest, honest]]) await Promise.all(some.map(fund));

say("4. A wallet that knows them, with 500 dollars");
const wallet = await create(k.deployer, "wallet", walletSpec.funcArgsToScVals("__constructor", {
  owner: publicKey(k.owner), partner: undefined, names: [],
  setup: { site: sha256(SITE), origin: Buffer.from(ORIGIN), recovery: k.recovery.publicKey(), change_wait: 86_400n, recovery_wait: 259_200n },
  apps: [app(usd, "dollars", ["transfer"], true), app(lumens, "lumens", ["transfer"], true), app(honest, "Demo Swap", ["swap"], false),
    app(greedy, "Lucky Swap", ["swap"], false), app(fair, "Fair Price", ["check"], false), app(checkSim, "Simulated Price Check", ["check"], false)],
}));
await send(k.issuer, call(usd, "mint", [addr(wallet), i128(500n * U)]));

const see = async () => {
  const [dollars, lum] = await Promise.all([usd, lumens].map((coin) => read(k.deployer, coin, "balance", [addr(wallet)])));
  return { dollars: String(dollars), lumens: String(lum) };
};
const w = { id: wallet, spec: walletSpec, owner: k.owner, payer: k.deployer, see };
const rules = await read(k.deployer, wallet, "rules", []);
const PAID = 20n * U;
const swap = (at) => ({ to: at, f: "swap", args: [addr(wallet), i128(PAID)], may: [may(usd, "transfer", [addr(wallet), addr(at), i128(PAID)])] });
const check = (at, least) => ({ to: at, f: "check", args: [i128(PAID), i128(least)], may: [] });
/** As the page does it: the least is 99 percent of the shop's own price, and the check gets the very same number. */
const promise = async (at) => (PAID * (await read(k.deployer, at, "price", [])) / U) * 99n / 100n;
const ending = async (least) => {
  const have = await see();
  return {
    id: randomBytes(32), rules, gets: [], lines: [], until: BigInt(Math.floor(Date.now() / 1000) + 240),
    coins: [[usd, { least: BigInt(have.dollars) - PAID, most_out: PAID }], [lumens, { least: BigInt(have.lumens) + least, most_out: 0n }]],
  };
};
const sentence = (end) => read(k.deployer, wallet, "say", walletSpec.funcArgsToScVals("say", { end }));
const results = [];
const record = (r) => { results.push(r); show(r); };

say("5. An honest price, checked against both real feeds");
{
  const least = await promise(honest);
  const [before, end] = [await see(), await ending(least)];
  const heard = await sentence(end);
  const done = await pay(w, [swap(honest), check(fair, least)], end);
  if (done.status !== "SUCCESS") throw new Error(`the honest swap failed ${LINK}${done.hash}`);
  record({ name: "Honest: 20 dollars for lumens at the market price, checked by Reflector and Chainlink", result: "WENT THROUGH", sentence: heard, before, after: await see(), cost: cost(done), link: LINK + done.hash });
}

say("6. A tenth of the market price");
{
  // A practice run of a refused payment gives no numbers, so it is sized with an honest one of the same shape.
  const least = await promise(greedy);
  const end = await ending(least);
  const heard = await sentence(end);
  const steps = [swap(greedy), check(fair, least)];
  const [args, twin] = [[steps, end], [[swap(honest), check(fair, await promise(honest))], { ...await ending(0n), id: end.id }]].map(([steps, end]) => walletSpec.funcArgsToScVals("run", { steps, end }));
  const [sized, alone] = [await server.simulateTransaction(await build(k.deployer, call(wallet, "run", twin))), await server.simulateTransaction(await build(k.deployer, call(greedy, "swap", [addr(wallet), i128(PAID)])))];
  if (rpc.Api.isSimulationError(sized)) throw new Error(sized.error);
  if (rpc.Api.isSimulationError(alone)) throw new Error(alone.error);
  const data = new SorobanDataBuilder(sized.transactionData.build());
  const known = new Set([...data.getReadOnly(), ...data.getReadWrite()].map((x) => x.toXdr("base64")));
  const fresh = (keys) => keys.filter((x) => !known.has(x.toXdr("base64")) && known.add(x.toXdr("base64")));
  data.appendFootprint(fresh(alone.transactionData.getReadOnly()), fresh(alone.transactionData.getReadWrite()));
  const r = data.build().resources;
  data.setResources(r.instructions + 20_000_000, r.diskReadBytes + 2_000, r.writeBytes + 1_000);
  data.setResourceFee(BigInt(sized.minResourceFee) * 2n + 200_000n);
  const before = await see();
  const auth = [approveArgs(w, sized.result.auth[0], args, sized.latestLedger + 60)];
  const done = await submit(k.deployer, await build(k.deployer, call(wallet, "run", args, auth), data.build()));
  const after = await see();
  mustBeRefused("A tenth of the market price", done, 801, before, after);
  record({ name: "Scam: a swap at a tenth of the market price", result: refusedText(801), sentence: heard, before, after, link: LINK + done.hash });
}

say("7. SIMULATED feeds: both good, then one too old, then one wrong");
const price = (await read(k.deployer, REFLECTOR, "lastprice", [nativeToScVal(["Other", "XLM"], { type: ["symbol", "symbol"] })])).price;
for (const [name, why, spoil] of [
  ["A price feed is 16 minutes old (SIMULATED feeds)", 802, () => set(feedA, price, 960n)],
  ["The two feeds disagree by 3 percent (SIMULATED feeds)", 803, () => set(feedB, price * 103n / 100n)],
]) {
  await set(feedA, price);
  await set(feedB, price);
  const least = await promise(honest);
  const end = await ending(least);
  const heard = await sentence(end);
  const { before, done } = await attack(w, [swap(honest), check(checkSim, least)], end, end, spoil);
  const after = await see();
  mustBeRefused(name, done, why, before, after);
  record({ name, result: refusedText(why), sentence: heard, before, after, link: LINK + done.hash });
}

const wasm = (name) => sha256(readFileSync(`deployments/wasm/vow_${name}.wasm`)).toString("hex");
writeFileSync("deployments/fair.json", JSON.stringify({
  network: "Stellar testnet", when: new Date().toISOString(), passkey: "SIMULATED by a software key",
  contracts: { fair_price: fair, demo_market: honest, greedy_market: greedy, wallet, simulated_feed_a: feedA, simulated_feed_b: feedB, simulated_check: checkSim, reflector: REFLECTOR, chainlink: CHAINLINK },
  wasm: { fair_price: wasm("fair_price"), demo_market: wasm("demo_market"), demo_feed: wasm("demo_feed") }, results,
}, null, 2) + "\n");
say("Saved in deployments/fair.json");
