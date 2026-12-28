// What the testnet scripts share. The passkey is SIMULATED by a software key.
import { createHash, createPrivateKey, createPublicKey, generateKeyPairSync, randomBytes, sign } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import {
  Address, BASE_FEE, Keypair, Networks, Operation, SorobanDataBuilder, TransactionBuilder,
  buildAuthorizationEntryPreimage, contract, nativeToScVal, rpc, scValToNative, xdr,
} from "@stellar/stellar-sdk";
import { again } from "../shared/again.ts";

const NETWORK = Networks.TESTNET;
const server = new rpc.Server("https://soroban-testnet.stellar.org");
// One lost connection must not stop a script. All of these are safe to repeat: Stellar counts the same transaction once.
for (const name of ["simulateTransaction", "sendTransaction", "getTransaction"]) {
  const ask = server[name].bind(server);
  server[name] = (...what) => again(() => ask(...what));
}
/** Makes sure that this account exists. New ones get free test lumens. */
const open = (account) => again(() => server.getAccount(account.publicKey()).catch(() => server.fundAddress(account.publicKey())));
const LINK = "https://stellar.expert/explorer/testnet/tx/";
/** The built contracts are kept in the project, so that a judge does not need Rust to try VOW. */
export const WASM = "deployments/wasm/";
const SITE = "localhost";
const ORIGIN = "http://localhost:5173";
const U = 10_000_000n;
const REASONS = { 704: "DifferentEnding", 707: "CodeChanged", 719: "TooMuchOut", 722: "NeedBoth", 801: "BadPrice", 802: "NoPrice", 803: "Disagree" };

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

function passkeyAnswer(key, challenge, partner = false) {
  const authenticator_data = Buffer.concat([sha256(SITE), Buffer.from([0b101, 0, 0, 0, 0])]);
  const client_data = Buffer.from(JSON.stringify({ type: "webauthn.get", challenge: Buffer.from(challenge).toString("base64url"), origin: ORIGIN, crossOrigin: false }));
  const signature = sign("sha256", Buffer.concat([authenticator_data, sha256(client_data)]), { key, dsaEncoding: "ieee-p1363" });
  const s = BigInt(`0x${signature.subarray(32).toString("hex")}`);
  if (s > N / 2n) Buffer.from((N - s).toString(16).padStart(64, "0"), "hex").copy(signature, 32);
  return nativeToScVal({ authenticator_data, client_data, partner, signature }, { type: { authenticator_data: ["symbol", "bytes"], client_data: ["symbol", "bytes"], partner: ["symbol", "bool"], signature: ["symbol", "bytes"] } });
}

// ----- transactions -----

async function build(source, operation, data) {
  const builder = new TransactionBuilder(await again(() => server.getAccount(source.publicKey())), { fee: String(BigInt(BASE_FEE) * 100n), networkPassphrase: NETWORK }).addOperation(operation).setTimeout(120);
  if (data) builder.setSorobanData(data);
  return builder.build();
}

async function submit(source, tx) {
  tx.sign(source);
  const sent = await server.sendTransaction(tx);
  if (sent.status !== "PENDING" && sent.status !== "DUPLICATE") throw new Error(`not accepted: ${JSON.stringify(sent)}`);
  for (let tries = 1; ; tries++) {
    const found = await server.getTransaction(sent.hash);
    if (found.status !== "NOT_FOUND" || tries === 40) return { hash: sent.hash, ...found };
    await new Promise((r) => setTimeout(r, 1000));
  }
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
/** The coins of an ending, in the order that Stellar wants: by address. */
const inOrder = (coins) => coins.sort(([a], [b]) => Buffer.compare(addr(a).toXdr(), addr(b).toXdr()));

async function read(source, at, f, args) {
  const sim = await server.simulateTransaction(await build(source, call(at, f, args)));
  if (rpc.Api.isSimulationError(sim)) throw new Error(sim.error);
  return scValToNative(sim.result.retval);
}

// ----- the wallet -----

/** The owners' approval of exactly these arguments, in the newer signature type (V2). `by.partner` is the second owner, if any. */
function approve(by, entry, args, until, f = "run") {
  const old = entry.credentials.addressV2;
  if (!old) throw new Error(`expected V2 credentials, got ${entry.credentials.type}`);
  const root = new xdr.SorobanAuthorizedInvocation({
    function: xdr.SorobanAuthorizedFunction.sorobanAuthorizedFunctionTypeContractFn(
      new xdr.InvokeContractArgs({ contractAddress: old.address, functionName: f, args }),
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
  const payload = sha256(preimage.toXdr());
  return make(xdr.ScVal.scvVec([by.owner && passkeyAnswer(by.owner, payload), by.partner && passkeyAnswer(by.partner, payload, true)].filter(Boolean)));
}

/** Dry run, approve, second dry run that includes the approval. Throws if the ending would break. */
async function plan(w, args, f = "run") {
  const first = await server.simulateTransaction(await build(w.payer, call(w.id, f, args)));
  if (rpc.Api.isSimulationError(first)) throw new Error(first.error);
  const until = first.latestLedger + 60;
  const entry = first.result.auth[0];
  const tx = await build(w.payer, call(w.id, f, args, [approve(w, entry, args, until, f)]));
  const second = await server.simulateTransaction(tx);
  if (rpc.Api.isSimulationError(second)) throw new Error(second.error);
  return { entry, until, tx, second };
}

/** One call the owner approves with the (simulated) passkey. */
async function approved(w, f, args) {
  const { tx, second } = await plan(w, w.spec.funcArgsToScVals(f, args), f);
  return submit(w.payer, rpc.assembleTransaction(tx, second).build());
}
const pay = (w, steps, end) => approved(w, "run", { steps, end });

/**
 * Sent on purpose to show the refusal. A dry run of a refused payment gives no resource numbers, so nothing could be sent and there
 * would be no link. So: size it with `loose`, an ending that allows the theft and is NEVER sent,
 * then send the same steps with the ending the owner really approves. `between` is what the
 * world does after the owner's yes and before the payment lands. `by`: who approves what is sent.
 */
async function attack(w, steps, loose, end, between, by = w) {
  const { entry, until, second } = await plan(w, w.spec.funcArgsToScVals("run", { steps, end: loose }));
  const args = w.spec.funcArgsToScVals("run", { steps, end });
  const operation = call(w.id, "run", args, [approve(by, entry, args, until)]);
  await between?.();
  const before = await w.see();
  const soroban = new SorobanDataBuilder(second.transactionData.build());
  soroban.setResourceFee(BigInt(second.minResourceFee) * 2n);
  return { before, done: await submit(w.payer, await build(w.payer, operation, soroban.build())) };
}

function mentions(event, code) {
  const body = event.event.body.value;
  return [...body.topics, body.data].some((v) => v.type === "scvError" && v.value.type === "sceContract" && Number(v.value.value) === code);
}
function readable(event) {
  const body = event.event.body.value;
  return [...body.topics, body.data].map((v) => JSON.stringify(scValToNative(v), (_, x) => (typeof x === "bigint" ? String(x) : x)) ?? v.type);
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

const say = (...x) => console.log(...x);
const spec = (name) => contract.Spec.fromWasm(readFileSync(`${WASM}vow_${name}.wasm`));
const may = (at, fn_name, args) => ({ tag: "Contract", values: [{ context: { contract: at, fn_name, args }, sub_invocations: [] }] });
const app = (at, name, can, isCoin, reader) => ({ at, name, can, coin: isCoin, decimals: 7, reader });

const uploaded = new Set();
/** Uploads the code once and makes one contract. */
async function create(source, name, constructorArgs) {
  const wasm = readFileSync(`${WASM}vow_${name}.wasm`);
  if (!uploaded.has(name)) await send(source, Operation.uploadContractWasm({ wasm }));
  uploaded.add(name);
  const done = await send(source, Operation.createCustomContract({ address: new Address(source.publicKey()), wasmHash: sha256(wasm), salt: randomBytes(32), constructorArgs }));
  return scValToNative(done.returnValue);
}

/** Fails loudly unless the wallet itself refused, for the expected reason, and nothing moved. */
function mustBeRefused(name, done, why, before, after) {
  const events = done.diagnosticEventsXdr ?? [];
  if (done.status !== "FAILED" || !events.some((e) => mentions(e, why))) throw new Error(`${name}: not refused by the wallet: ${done.status} ${LINK}${done.hash}\n${JSON.stringify(events.map(readable))}`);
  if (JSON.stringify(before) !== JSON.stringify(after)) throw new Error(`${name}: MONEY MOVED ${LINK}${done.hash}`);
}
const refusedText = (why) => `STOPPED by the ${why > 800 ? "price check" : "wallet"}, error ${why} = ${REASONS[why]}. Sent on purpose to show the refusal`;
const show = (r) => say(`   ${r.name}: ${r.result}\n     heard: "${r.sentence}"\n     before ${JSON.stringify(r.before)}\n     after  ${JSON.stringify(r.after)}\n     ${r.cost ? `cost ${JSON.stringify(r.cost)}\n     ` : ""}${r.link}`);

export {
  LINK, NETWORK, ORIGIN, SITE, U, addr, app, approve as approveArgs, approved, attack, build, bytes, call, cost, create, i128, inOrder, loadKeys, may, mentions, mustBeRefused, open,
  pay, publicKey, read, refusedText, say, send, server, sha256, show, spec, submit,
};
