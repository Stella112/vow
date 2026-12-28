// "Same scam. Two wallets." Keeps pairs of demo wallets ready: an ordinary Stellar account and a VOW
// wallet, each with 500 test dollars and 200 in Demo Savings. Every pair is used once.
// Both keys are throwaway keys in this server's memory, so both approvals are SIMULATED. The
// payments are real testnet transactions.
import { Address, Asset, BASE_FEE, Keypair, Operation, TransactionBuilder, nativeToScVal, rpc, scValToNative, xdr } from "@stellar/stellar-sdk";
import { Refused, bytes, makeWallet, need, server, spec, submit, type Env } from "./ledger.ts";
import { again } from "../shared/again.ts";
import { approvable, type Answer } from "../shared/approval.ts";
import { SCAM } from "../shared/scam.ts";
import config from "../shared/config.json" with { type: "json" };

interface Pair { ordinary: Keypair; vow: string; finger: CryptoKey; origin: string }

const [START, SAVE] = [7_000_000_000n, 2_000_000_000n]; // 700 test dollars, 200 of them into savings
const READY = 4;
/** A pair that was given out and not used goes back after this long. */
const HOLD = 120_000;
const N = 0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551n;

const ready: Pair[] = [];
const given = new Map<string, { pair: Pair; at: number }>();
let filling = false;
let trouble = false;
let more = () => {};

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
const address = (a: string) => new Address(a).toScVal();
const i128 = (n: bigint) => nativeToScVal(n, { type: "i128" });
const hex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
const base64 = (b: Uint8Array) => btoa(String.fromCharCode(...b));

async function landed(hash: string) {
  const { status } = await server.pollTransaction(hash, { attempts: 40, sleepStrategy: () => 1000 });
  if (status !== "SUCCESS") throw new Error(`${status} ${hash}`);
}

// ----- the ordinary wallet: a normal Stellar account that signs what it is asked to sign -----

/** Sends a transaction of this account. The account pays the fee itself, as ordinary wallets do. */
async function sendAs(account: Keypair, operations: xdr.Operation[], also: Keypair[] = []): Promise<string> {
  const builder = new TransactionBuilder(await again(() => server.getAccount(account.publicKey())), { fee: String(Number(BASE_FEE) * 100), networkPassphrase: config.passphrase }).setTimeout(90);
  operations.forEach((o) => builder.addOperation(o));
  const draft = builder.build();
  const tx = draft.operations[0]!.type === "invokeHostFunction" ? await again(() => server.prepareTransaction(draft)) : draft;
  tx.sign(account, ...also);
  // Sending the very same transaction twice is safe: Stellar counts it once.
  const sent = await again(() => server.sendTransaction(tx));
  if (sent.status !== "PENDING" && sent.status !== "DUPLICATE") throw new Error(`Stellar did not accept it: ${sent.status}`);
  return sent.hash;
}

async function ordinaryWallet(env: Env): Promise<Keypair> {
  const [account, issuer] = [Keypair.random(), Keypair.fromSecret(env.ISSUER_SECRET)];
  await again(() => server.fundAddress(account.publicKey()));
  const asset = new Asset("VUSD", issuer.publicKey());
  await landed(await sendAs(account, [
    Operation.changeTrust({ asset }),
    Operation.payment({ source: issuer.publicKey(), destination: account.publicKey(), asset, amount: String(START / 10_000_000n) }),
  ], [issuer]));
  await landed(await sendAs(account, [Operation.invokeContractFunction({ contract: config.savings, function: "deposit", args: [address(account.publicKey()), i128(SAVE)] })]));
  return account;
}

// ----- the VOW wallet, with a software key instead of a finger -----

const newFinger = () => crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, false, ["sign", "verify"]);

/** What a passkey would answer on this site. SIMULATED: nobody touched anything. */
async function touch(finger: CryptoKey, payload: Uint8Array, origin: string): Promise<Answer> {
  const text = new TextEncoder();
  const sha256 = async (b: Uint8Array) => new Uint8Array(await crypto.subtle.digest("SHA-256", new Uint8Array(b)));
  const challenge = base64(payload).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  const client_data = text.encode(JSON.stringify({ type: "webauthn.get", challenge, origin, crossOrigin: false }));
  const authenticator_data = new Uint8Array([...await sha256(text.encode(new URL(origin).hostname)), 0b101, 0, 0, 0, 0]);
  const signature = new Uint8Array(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, finger, new Uint8Array([...authenticator_data, ...await sha256(client_data)])));
  // Stellar takes only the lower of the two possible values of s.
  const s = BigInt(`0x${hex(signature.subarray(32))}`);
  if (s > N / 2n) signature.set(Uint8Array.from((N - s).toString(16).padStart(64, "0").match(/../g)!, (h) => parseInt(h, 16)), 32);
  return { authenticator_data, client_data, signature };
}

async function simulate(wallet: string, f: string, args: xdr.ScVal[], auth?: xdr.SorobanAuthorizationEntry[]) {
  const draft = new TransactionBuilder(await again(() => server.getAccount(config.payer)), { fee: BASE_FEE, networkPassphrase: config.passphrase })
    .addOperation(Operation.invokeContractFunction({ contract: wallet, function: f, args, auth })).setTimeout(90).build();
  const practice = await again(() => server.simulateTransaction(draft));
  if (!rpc.Api.isSimulationSuccess(practice)) throw new Error(practice.error);
  return practice;
}

async function vowWallet(env: Env, origin: string): Promise<{ vow: string; finger: CryptoKey }> {
  const { publicKey, privateKey: finger } = await newFinger();
  const owner = new Uint8Array(await crypto.subtle.exportKey("raw", publicKey));
  const { wallet, made, money } = await makeWallet(env, origin, { owner, dollars: START });
  await Promise.all([landed(made), landed(money)]);
  // The wallet's own way to put 200 in savings: an ending, approved and checked.
  const [rules, { closeTime }] = await Promise.all([simulate(wallet, "rules", []), again(() => server.getLatestLedger())]);
  const transfer = { context: { contract: config.coin, fn_name: "transfer", args: [address(wallet), address(config.savings), i128(SAVE)] }, sub_invocations: [] };
  const args = spec.funcArgsToScVals("run", {
    steps: [{ to: config.savings, f: "deposit", args: [address(wallet), i128(SAVE)], may: [{ tag: "Contract", values: [transfer] }] }],
    end: {
      id: crypto.getRandomValues(new Uint8Array(32)), rules: scValToNative(rules.result!.retval), gets: [], until: BigInt(closeTime) + 240n,
      coins: [[config.coin, { least: START - SAVE, most_out: SAVE }]],
      lines: [{ app: config.savings, id: 0, debt: false, amount: SAVE, by: 0n }],
    },
  });
  const { payload, sign } = await approvable(wallet, "run", args, await simulate(wallet, "run", args));
  const auth = [sign(await touch(finger, payload, origin), false)];
  const checked = await simulate(wallet, "run", args, auth);
  await landed(await submit(env, Operation.invokeContractFunction({ contract: wallet, function: "run", args, auth }), { data: checked.transactionData.build() }));
  return { vow: wallet, finger };
}

// ----- the pairs -----

/** Starts filling, and fills up again after every use. One pair at a time, so that visitors are never slowed down. */
export function keepPairs(env: Env, origin: string) {
  const want = env.VOW_PAIRS === undefined ? READY : Number(env.VOW_PAIRS);
  more = async () => {
    if (filling) return;
    filling = true;
    for (let wait = 5_000; ready.length < want; ) {
      try {
        const [ordinary, made] = await Promise.all([ordinaryWallet(env), vowWallet(env, origin)]);
        ready.push({ ordinary, ...made, origin });
        [trouble, wait] = [false, 5_000];
      } catch (error) {
        // For the server's own log. It holds public transaction data only.
        console.error("a demo pair failed:", error instanceof Error ? error.message : error);
        trouble = true;
        await pause(wait);
        wait = Math.min(wait * 2, 300_000);
      }
    }
    filling = false;
  };
  more();
}

/** One pair for one visitor. The page reads both balances from Stellar before anything is sent. */
export function takePair(now = Date.now()) {
  for (const [id, { pair, at }] of given) if (now - at > HOLD && given.delete(id)) ready.push(pair);
  const pair = ready.shift();
  if (!pair) {
    throw new Refused(trouble ? "Stellar's test network does not answer well right now, so no wallets are ready. Nothing was sent. Try again later."
      : "All prepared wallets were just used, and new ones are being made. Nothing was sent. Try again in half a minute.", 503);
  }
  more();
  const id = hex(crypto.getRandomValues(new Uint8Array(32)));
  given.set(id, { pair, at: now });
  return { id, ordinary: pair.ordinary.publicKey(), vow: pair.vow };
}

/** The ordinary wallet signs and sends the shop's request. The VOW wallet's simulated finger
 * approves the ending that the page has built, and the page sends that one like any other payment. */
export async function robPair(body: Record<string, unknown>) {
  const { id, payload } = body;
  const pair = typeof id === "string" ? given.get(id)?.pair : undefined;
  need(pair, "These two wallets were already used, or waited too long. Start again");
  need(typeof payload === "string" && payload.length === 44 && bytes(payload).length === 32, "Nothing to approve");
  given.delete(id as string);
  const me = pair.ordinary.publicKey();
  const args = SCAM.args.map((a) => ("address" in a ? address(a.address === "WALLET" ? me : a.address!) : "i128" in a ? i128(BigInt(a.i128!)) : nativeToScVal(a.u32, { type: "u32" })));
  const [hash, answer] = await Promise.all([
    sendAs(pair.ordinary, [Operation.invokeContractFunction({ contract: SCAM.to, function: SCAM.f, args })]).catch((error) => {
      console.error("an ordinary payment failed:", error instanceof Error ? error.message : error);
      throw new Refused("Stellar did not answer", 502);
    }),
    touch(pair.finger, bytes(payload), pair.origin),
  ]);
  return { hash, authenticator_data: base64(answer.authenticator_data), client_data: base64(answer.client_data), signature: base64(answer.signature) };
}
