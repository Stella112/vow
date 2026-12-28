// Two of three helpers ask for a new key, on Stellar TESTNET. The wallet's recovery address is the
// `family` contract, and the helpers sign through delegated authentication (protocol 27, CAP-71-01).
// The wallet of this proof waits 20 seconds instead of 3 days. All phones are SIMULATED.
import { generateKeyPairSync, randomBytes } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { Keypair, SorobanDataBuilder, authorizeEntry, buildWithDelegatesEntry, nativeToScVal, rpc, xdr } from "@stellar/stellar-sdk";
import { LINK, NETWORK, ORIGIN, SITE, U, addr, app, approved, build, call, create, i128, loadKeys, mentions, publicKey, read, say, send, server, sha256, spec, submit } from "./lib.mjs";

const WAIT = 20n;
const k = loadKeys();
const usd = JSON.parse(readFileSync("deployments/testnet.json", "utf8")).contracts.coin;
const walletSpec = spec("wallet");
const [ada, bola, chidi, stranger] = Array.from({ length: 4 }, () => Keypair.random());
await Promise.all([ada, bola, chidi, stranger].map((h) => server.fundAddress(h.publicKey())));

say("1. Three helpers, and a wallet that names them");
const family = await create(k.deployer, "family", [nativeToScVal([ada, bola, chidi].map((h) => addr(h.publicKey())))]);
const wallet = await create(k.deployer, "wallet", walletSpec.funcArgsToScVals("__constructor", {
  owner: publicKey(k.owner), partner: undefined, names: [],
  setup: { site: sha256(SITE), origin: Buffer.from(ORIGIN), recovery: family, change_wait: WAIT, recovery_wait: WAIT },
  apps: [app(usd, "dollars", ["transfer"], true)],
}));
await send(k.issuer, call(usd, "mint", [addr(wallet), i128(10n * U)]));
say(`   family contract ${family}\n   wallet          ${wallet}`);

const newPhone = generateKeyPairSync("ec", { namedCurve: "P-256" }).privateKey;
const args = walletSpec.funcArgsToScVals("ask_recovery", { lost: publicKey(k.owner), new_key: publicKey(newPhone) });

/** An approval of the family contract for exactly this call, signed by these helpers. */
async function signedBy(helpers) {
  const first = await server.simulateTransaction(await build(k.deployer, call(wallet, "ask_recovery", args)));
  if (rpc.Api.isSimulationError(first)) throw new Error(first.error);
  const until = first.latestLedger + 60;
  let entry = buildWithDelegatesEntry({ entry: first.result.auth[0], validUntilLedgerSeq: until, delegates: helpers.map((h) => ({ address: h.publicKey() })) });
  for (const h of helpers) entry = await authorizeEntry(entry, h, until, NETWORK, h.publicKey());
  return entry;
}
async function ask(helpers) {
  const tx = await build(k.deployer, call(wallet, "ask_recovery", args, [await signedBy(helpers)]));
  const sim = await server.simulateTransaction(tx);
  if (rpc.Api.isSimulationError(sim)) throw new Error(sim.error);
  return { tx, sim };
}

const steps = [];
const note = (name, result, hash) => { steps.push({ name, result, link: LINK + hash }); say(`   ${name}: ${result}\n     ${LINK}${hash}`); };
function worked(name, done) {
  if (done.status !== "SUCCESS") throw new Error(`${name}: ${done.status} ${LINK}${done.hash}`);
  note(name, "WENT THROUGH", done.hash);
}
/** Sent on purpose, sized like a request that works, so that the refusal is on the ledger. */
async function refused(name, code, reason, helpers) {
  const { sim } = await ask([ada, bola]);
  const soroban = new SorobanDataBuilder(sim.transactionData.build());
  const more = [stranger, chidi].map((h) => xdr.LedgerKey.account(new xdr.LedgerKeyAccount({ accountId: h.xdrAccountId() })));
  soroban.appendFootprint(more, []);
  const { instructions, diskReadBytes, writeBytes } = soroban.build().resources;
  soroban.setResources(instructions * 2, diskReadBytes + 2_000, writeBytes + 1_000).setResourceFee(BigInt(sim.minResourceFee) * 2n + 200_000n);
  const done = await submit(k.deployer, await build(k.deployer, call(wallet, "ask_recovery", args, [await signedBy(helpers)]), soroban.build()));
  if (done.status !== "FAILED" || !(done.diagnosticEventsXdr ?? []).some((e) => mentions(e, code))) throw new Error(`${name}: ${done.status} ${LINK}${done.hash}`);
  note(name, `REFUSED by the family contract, error ${code} = ${reason}. Sent on purpose to show the refusal`, done.hash);
}
const waitOver = () => new Promise((r) => setTimeout(r, Number(WAIT) * 1000 + 6_000));
const w = { id: wallet, spec: walletSpec, owner: k.owner, payer: k.deployer };

say("2. Too few");
await refused("One helper alone", 901, "TooFew", [ada]);
await refused("One helper and a stranger", 902, "Stranger", [ada, stranger]);

say("3. Two of three");
const go = async (helpers) => { const { tx, sim } = await ask(helpers); return submit(k.deployer, rpc.assembleTransaction(tx, sim).build()); };
worked("Two helpers ask for a new key", await go([ada, bola]));
worked("The old phone stops it", await approved(w, "stop_recovery", {}));
worked("Two others of the three ask again", await go([bola, chidi]));
const early = await server.simulateTransaction(await build(k.deployer, call(wallet, "finish_recovery", [])));
if (!rpc.Api.isSimulationError(early) || !early.error.includes("#717")) throw new Error("finishing early was not refused");
steps.push({ name: "Finishing without waiting", result: "refused with error 717 in the dry run, nothing sent" });
say("   Finishing without waiting: refused with error 717 in the dry run");
await waitOver();
worked("After the wait, the new key takes over", await send(k.deployer, call(wallet, "finish_recovery", [])));

const payOne = async (owner) => approved({ ...w, owner }, "run", {
  steps: [{ to: usd, f: "transfer", args: [addr(wallet), addr(k.thief.publicKey()), i128(U)], may: [] }], // any account that can hold the test coin
  end: { id: randomBytes(32), rules: await read(k.deployer, wallet, "rules", []), coins: [[usd, { least: 9n * U, most_out: U }]], gets: [], lines: [], until: BigInt(Math.floor(Date.now() / 1000) + 240) },
});
const old = await payOne(k.owner).then(() => "it went through", (e) => e.message);
if (!old.includes("Error(Auth, InvalidAction)")) throw new Error(`expected the passkey check to fail, got: ${old}`);
steps.push({ name: "The old phone tries to pay", result: "refused in the dry run, nothing sent" });
say("   The old phone tries to pay: refused");
worked("The new phone pays", await payOne(newPhone));

writeFileSync("deployments/family.json", JSON.stringify({
  network: "Stellar testnet", when: new Date().toISOString(), phones: "SIMULATED by software keys",
  waits: `${WAIT} seconds on this wallet only. The page's wallets wait 3 days`, pages: "NOT BUILT. This is the contract, its tests and this proof",
  contracts: { family, wallet }, helpers: [ada, bola, chidi].map((h) => h.publicKey()),
  wasm: { family: sha256(readFileSync("deployments/wasm/vow_family.wasm")).toString("hex"), wallet: sha256(readFileSync("deployments/wasm/vow_wallet.wasm")).toString("hex") }, steps,
}, null, 2) + "\n");
say("Saved in deployments/family.json");
