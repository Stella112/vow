// The demo swap on Stellar TESTNET: one honest swap, one where the price moves a little after the
// owner's yes, and one where it moves too far. The passkey is SIMULATED by a software key.
import { randomBytes } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { Asset, Keypair } from "@stellar/stellar-sdk";
import {
  LINK, NETWORK, ORIGIN, SITE, U, addr, app, attack, call, cost, create, i128, loadKeys, may, mustBeRefused, pay, publicKey, read,
  refusedText, say, send, server, sha256, show, spec,
} from "./lib.mjs";

const k = loadKeys();
const usd = JSON.parse(readFileSync("deployments/testnet.json", "utf8")).contracts.coin;
const lumens = Asset.native().contractId(NETWORK);
const PRICE = 2n * U; // two lumens for a dollar

say("1. The swap, with free test lumens to give out");
const swap = await create(k.issuer, "demo_swap", [addr(k.issuer.publicKey()), addr(usd), addr(lumens), i128(PRICE)]);
const givers = Array.from({ length: 4 }, () => Keypair.random());
await Promise.all(givers.map(async (g) => {
  await server.fundAddress(g.publicKey());
  await send(g, call(lumens, "transfer", [addr(g.publicKey()), addr(swap), i128(9_990n * U)]));
}));

say("2. A wallet that knows it, with 500 dollars");
const walletSpec = spec("wallet");
const wallet = await create(k.deployer, "wallet", walletSpec.funcArgsToScVals("__constructor", {
  owner: publicKey(k.owner), partner: undefined, names: [],
  setup: { site: sha256(SITE), origin: Buffer.from(ORIGIN), recovery: k.recovery.publicKey(), change_wait: 86_400n, recovery_wait: 259_200n },
  apps: [app(usd, "dollars", ["transfer"], true), app(lumens, "lumens", ["transfer"], true), app(swap, "Demo Swap", ["swap"], false)],
}));
await send(k.issuer, call(usd, "mint", [addr(wallet), i128(500n * U)]));

const see = async () => {
  const [dollars, lum] = await Promise.all([usd, lumens].map((coin) => read(k.deployer, coin, "balance", [addr(wallet)])));
  return { dollars: String(dollars), lumens: String(lum) };
};
const w = { id: wallet, spec: walletSpec, owner: k.owner, payer: k.deployer, see };
const rules = await read(k.deployer, wallet, "rules", []);
const price = (n) => send(k.issuer, call(swap, "set_price", [i128(n)]));
const step = { to: swap, f: "swap", args: [addr(wallet), i128(50n * U)], may: [may(usd, "transfer", [addr(wallet), addr(swap), i128(50n * U)])] };
/** Pay 50 dollars and get at least 99 of the 100 lumens. */
const ending = async (least = 99n * U) => {
  const now = await see();
  return {
    id: randomBytes(32), rules, gets: [], lines: [],
    coins: [[usd, { least: BigInt(now.dollars) - 50n * U, most_out: 50n * U }], [lumens, { least: BigInt(now.lumens) + least, most_out: 0n }]],
    until: BigInt(Math.floor(Date.now() / 1000) + 240),
  };
};
const sentence = (end) => read(k.deployer, wallet, "say", walletSpec.funcArgsToScVals("say", { end }));
const results = [];
const record = (r) => { results.push(r); show(r); };

say("3. An honest swap");
{
  const [before, end] = [await see(), await ending()];
  const heard = await sentence(end);
  const done = await pay(w, [step], end);
  if (done.status !== "SUCCESS") throw new Error(`swap failed ${LINK}${done.hash}`);
  record({ name: "Honest: 50 dollars for 100 lumens", result: "WENT THROUGH", sentence: heard, before, after: await see(), cost: cost(done), link: LINK + done.hash });
}

say("4. The price moves after the owner's yes");
{
  const end = await ending();
  const loose = { ...await ending(0n), id: end.id };
  const heard = await sentence(end);
  const { before, done } = await attack(w, [step], loose, end, () => price(PRICE - U / 100n));
  if (done.status !== "SUCCESS") throw new Error(`a small move was refused ${LINK}${done.hash}`);
  record({ name: "The price falls by half a percent after the yes", result: "WENT THROUGH, inside the limit", sentence: heard, before, after: await see(), link: LINK + done.hash });
}
await price(PRICE);
{
  const end = await ending();
  const loose = { ...await ending(0n), id: end.id };
  const heard = await sentence(end);
  const { before, done } = await attack(w, [step], loose, end, () => price(PRICE / 2n));
  const after = await see();
  mustBeRefused("The price halves after the yes", done, 704, before, after);
  record({ name: "The price halves after the yes", result: refusedText(704), sentence: heard, before, after, link: LINK + done.hash });
}
await price(PRICE);

writeFileSync("deployments/swap.json", JSON.stringify({
  network: "Stellar testnet", when: new Date().toISOString(), passkey: "SIMULATED by a software key",
  contracts: { wallet, demo_swap: swap, lumens }, wasm: sha256(readFileSync("deployments/wasm/vow_demo_swap.wasm")).toString("hex"), results,
}, null, 2) + "\n");
say("Saved in deployments/swap.json");
