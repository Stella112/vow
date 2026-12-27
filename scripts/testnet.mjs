// Deploys VOW to Stellar TESTNET, then makes one honest payment and sends five attacks.
// Every run makes new contracts. The passkey is SIMULATED by a software key.
import { createHash, createPrivateKey, createPublicKey, generateKeyPairSync, randomBytes, sign } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import {
  Address, Asset, BASE_FEE, Keypair, Networks, Operation, SorobanDataBuilder, TransactionBuilder,
  buildAuthorizationEntryPreimage, contract, nativeToScVal, rpc, scValToNative, xdr,
} from "@stellar/stellar-sdk";

const NETWORK = Networks.TESTNET;
const server = new rpc.Server("https://soroban-testnet.stellar.org");
const LINK = "https://stellar.expert/explorer/testnet/tx/";
const WASM = "target/wasm32v1-none/release/";
const SITE = "localhost";
const ORIGIN = "http://localhost:5173";
const U = 10_000_000n;
const REASONS = { 704: "DifferentEnding", 707: "CodeChanged", 719: "TooMuchOut" };

// ----- throwaway keys, kept in the git-ignored .env -----

function loadKeys() {
  const env = existsSync(".env")
    ? Object.fromEntries(readFileSync(".env", "utf8").split(/\r?\n/).filter((l) => /^\w+=./.test(l)).map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1)]))
    : {};
  for (const who of ["DEPLOYER", "ISSUER", "THIEF", "RECOVERY"]) env[`${who}_SECRET`] ??= Keypair.random().secret();
  env.OWNER_TEST_KEY ??= generateKeyPairSync("ec", { namedCurve: "P-256" }).privateKey.export({ type: "pkcs8", format: "der" }).toString("base64");
  writeFileSync(".env", Object.entries(env).map(([k, v]) => `${k}=${v}\n`).join(""), { mode: 0o600 });
  const pair = (who) => Keypair.fromSecret(env[`${who}_SECRET`]);
  return {
    deployer: pair("DEPLOYER"), issuer: pair("ISSUER"), thief: pair("THIEF"), recovery: pair("RECOVERY"),
    owner: createPrivateKey({ key: Buffer.from(env.OWNER_TEST_KEY, "base64"), format: "der", type: "pkcs8" }),
  };
}

// ----- the simulated passkey -----

const sha256 = (...parts) => parts.reduce((h, p) => h.update(p), createHash("sha256")).digest();

function publicKey(key) {
  const { x, y } = createPublicKey(key).export({ format: "jwk" });
  return Buffer.concat([Buffer.from([4]), Buffer.from(x, "base64url"), Buffer.from(y, "base64url")]);
}

const N = 0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551n;

function passkeyAnswer(key, challenge) {
  const authenticator_data = Buffer.concat([sha256(SITE), Buffer.from([0b101, 0, 0, 0, 0])]);
  const client_data = Buffer.from(JSON.stringify({ type: "webauthn.get", challenge: Buffer.from(challenge).toString("base64url"), origin: ORIGIN, crossOrigin: false }));
  const signature = sign("sha256", Buffer.concat([authenticator_data, sha256(client_data)]), { key, dsaEncoding: "ieee-p1363" });
  const s = BigInt(`0x${signature.subarray(32).toString("hex")}`);
  if (s > N / 2n) Buffer.from((N - s).toString(16).padStart(64, "0"), "hex").copy(signature, 32);
  return nativeToScVal({ authenticator_data, client_data, signature }, { type: { authenticator_data: ["symbol", "bytes"], client_data: ["symbol", "bytes"], signature: ["symbol", "bytes"] } });
}

// ----- transactions -----

async function build(source, operation, data) {
  const builder = new TransactionBuilder(await server.getAccount(source.publicKey()), { fee: String(BigInt(BASE_FEE) * 100n), networkPassphrase: NETWORK }).addOperation(operation).setTimeout(120);
  if (data) builder.setSorobanData(data);
  return builder.build();
}

async function submit(source, tx) {
  tx.sign(source);
  const sent = await server.sendTransaction(tx);
  if (sent.status !== "PENDING") throw new Error(`not accepted: ${JSON.stringify(sent)}`);
  return { hash: sent.hash, ...(await server.pollTransaction(sent.hash, { attempts: 40, sleepStrategy: () => 1000 })) };
}

/** A dry run with a readable error. */
async function prepare(tx) {
  const sim = await server.simulateTransaction(tx);
  if (!rpc.Api.isSimulationError(sim)) return rpc.assembleTransaction(tx, sim).build();
  throw new Error(`${sim.error}\n${(sim.events ?? []).map((e) => JSON.stringify(readable(e))).join("\n")}`);
}

async function send(source, operation) {
  const tx = await build(source, operation);
  const done = await submit(source, tx.operations[0].type === "invokeHostFunction" ? await prepare(tx) : tx);
  if (done.status !== "SUCCESS") throw new Error(`failed: ${LINK}${done.hash}`);
  return done;
}

const call = (at, f, args, auth) => Operation.invokeContractFunction({ contract: at, function: f, args, auth });
const addr = (a) => new Address(a).toScVal();
const bytes = (b) => nativeToScVal(b, { type: "bytes" });
const i128 = (n) => nativeToScVal(n, { type: "i128" });

async function read(source, at, f, args) {
  const sim = await server.simulateTransaction(await build(source, call(at, f, args)));
  if (rpc.Api.isSimulationError(sim)) throw new Error(sim.error);
  return scValToNative(sim.result.retval);
}

// ----- the wallet -----

/** The owner's approval of exactly these arguments, in the newer signature type (V2). */
function approve(key, entry, args, until) {
  const old = entry.credentials.addressV2;
  if (!old) throw new Error(`expected V2 credentials, got ${entry.credentials.type}`);
  const root = new xdr.SorobanAuthorizedInvocation({
    function: xdr.SorobanAuthorizedFunction.sorobanAuthorizedFunctionTypeContractFn(
      new xdr.InvokeContractArgs({ contractAddress: old.address, functionName: "run", args }),
    ),
    subInvocations: [],
  });
  const make = (signature) => new xdr.SorobanAuthorizationEntry({
    credentials: xdr.SorobanCredentials.sorobanCredentialsAddressV2(
      new xdr.SorobanAddressCredentials({ address: old.address, nonce: old.nonce, signatureExpirationLedger: until, signature }),
    ),
    rootInvocation: root,
  });
  const preimage = buildAuthorizationEntryPreimage(make(xdr.ScVal.scvVoid()), until, NETWORK);
  return make(passkeyAnswer(key, sha256(preimage.toXdr())));
}

/** Dry run, approve, second dry run that includes the approval. Throws if the ending would break. */
async function plan(w, args) {
  const first = await server.simulateTransaction(await build(w.payer, call(w.id, "run", args)));
  if (rpc.Api.isSimulationError(first)) throw new Error(first.error);
  const until = first.latestLedger + 60;
  const entry = first.result.auth[0];
  const tx = await build(w.payer, call(w.id, "run", args, [approve(w.owner, entry, args, until)]));
  const second = await server.simulateTransaction(tx);
  if (rpc.Api.isSimulationError(second)) throw new Error(second.error);
  return { entry, until, tx, second };
}

async function pay(w, steps, end) {
  const { tx, second } = await plan(w, w.spec.funcArgsToScVals("run", { steps, end }));
  return submit(w.payer, rpc.assembleTransaction(tx, second).build());
}

/**
 * Sent on purpose to show the refusal. A dry run of a refused payment gives no resource numbers, so nothing could be sent and there
 * would be no link. So: size it with `loose`, an ending that allows the theft and is NEVER sent,
 * then send the same steps with the ending the owner really approves. `between` is what the
 * world does after the owner's yes and before the payment lands.
 */
async function attack(w, steps, loose, end, between) {
  const { entry, until, second } = await plan(w, w.spec.funcArgsToScVals("run", { steps, end: loose }));
  const args = w.spec.funcArgsToScVals("run", { steps, end });
  const operation = call(w.id, "run", args, [approve(w.owner, entry, args, until)]);
  await between?.();
  const before = await see();
  const soroban = new SorobanDataBuilder(second.transactionData.build());
  soroban.setResourceFee(BigInt(second.minResourceFee) * 2n);
  return { before, done: await submit(w.payer, await build(w.payer, operation, soroban.build())) };
}

// ----- the run -----

const say = (...x) => console.log(...x);
const k = loadKeys();
const spec = (name) => contract.Spec.fromWasm(readFileSync(`${WASM}vow_${name}.wasm`));
const specs = { wallet: spec("wallet"), scam_shop: spec("scam_shop") };
const accounts = [k.deployer, k.issuer, k.thief, k.recovery];

say("1. Free test money");
await Promise.all(accounts.map(async (a) => server.getAccount(a.publicKey()).catch(() => server.fundAddress(a.publicKey()))));

say("2. Uploading code, making the test coin");
const names = ["wallet", "demo_savings", "honest_shop", "scam_shop", "demo_switcher", "demo_greedy_shop"];
const hashes = {};
// One account can only send one transaction at a time.
await Promise.all(accounts.map(async (account, i) => {
  for (const name of names.filter((_, n) => n % accounts.length === i)) {
    const wasm = readFileSync(`${WASM}vow_${name}.wasm`);
    await send(account, Operation.uploadContractWasm({ wasm }));
    hashes[name] = sha256(wasm);
  }
}));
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

const create = async (source, name, constructorArgs) => {
  const done = await send(source, Operation.createCustomContract({ address: new Address(source.publicKey()), wasmHash: hashes[name], salt: randomBytes(32), constructorArgs }));
  return scValToNative(done.returnValue);
};

say("3. Shops and demo savings");
const [savings, shop, scam, switcher] = await Promise.all([
  create(k.issuer, "demo_savings", [addr(k.issuer.publicKey()), addr(usd)]),
  create(k.recovery, "honest_shop", []),
  create(k.deployer, "scam_shop", [addr(k.thief.publicKey())]),
  create(k.thief, "demo_switcher", [addr(k.thief.publicKey()), bytes(hashes.honest_shop), bytes(hashes.demo_greedy_shop)]),
]);
const switchShop = await read(k.deployer, switcher, "shop", []);

say("4. The wallet");
const app = (at, name, can, isCoin, reader) => ({ at, name, can, coin: isCoin, decimals: 7, reader });
const setup = { site: sha256(SITE), origin: Buffer.from(ORIGIN), recovery: k.recovery.publicKey(), change_wait: 86_400n, recovery_wait: 259_200n };
const wallet = await create(k.deployer, "wallet", specs.wallet.funcArgsToScVals("__constructor", {
  owner: publicKey(k.owner), setup, names: [],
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

const w = { id: wallet, spec: specs.wallet, owner: k.owner, payer: k.deployer };
const may = (at, fn_name, args) => ({ tag: "Contract", values: [{ context: { contract: at, fn_name, args }, sub_invocations: [] }] });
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
const record = (r) => { results.push(r); say(`   ${r.name}: ${r.result}\n     heard: "${r.sentence}"\n     before ${JSON.stringify(r.before)}\n     after  ${JSON.stringify(r.after)}\n     ${r.cost ? `cost ${JSON.stringify(r.cost)}\n     ` : ""}${r.link}`); };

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
  // The reason must be the wallet's own, not a lack of fee or resources.
  const events = done.diagnosticEventsXdr ?? [];
  if (done.status !== "FAILED" || !events.some((e) => mentions(e, t.why))) throw new Error(`${t.name}: not refused by the wallet: ${done.status} ${LINK}${done.hash}\n${JSON.stringify(events.map(readable))}`);
  if (JSON.stringify(before) !== JSON.stringify(after)) throw new Error(`${t.name}: MONEY MOVED ${LINK}${done.hash}`);
  record({ name: t.name, result: `STOPPED by the wallet, error ${t.why} = ${REASONS[t.why]}. Sent on purpose to show the refusal`, sentence: heard, before, after, ledger: done.ledger, link: LINK + done.hash });
}

/** What the transaction asked for, and what it really paid. */
function cost(done) {
  const envelope = done.envelopeXdr;
  const r = envelope.value.tx.ext.value.resources;
  return {
    work: r.instructions, readBytes: r.diskReadBytes, writeBytes: r.writeBytes,
    transactionBytes: envelope.toXdr().length, feePaidStroops: String(done.resultXdr.feeCharged),
  };
}

function mentions(event, code) {
  const body = event.event.body.value;
  return [...body.topics, body.data].some((v) => v.type === "scvError" && v.value.type === "sceContract" && Number(v.value.value) === code);
}
function readable(event) {
  const body = event.event.body.value;
  return [...body.topics, body.data].map((v) => JSON.stringify(scValToNative(v), (_, x) => (typeof x === "bigint" ? String(x) : x)) ?? v.type);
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
