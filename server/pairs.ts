// "Same scam. Two wallets." Keeps pairs of demo wallets ready: an ordinary Stellar account and a VOW
// wallet, each with 500 test dollars and 200 in Demo Savings. Every pair goes to one visitor.
// Both keys are throwaway keys in this server's memory, so both approvals are SIMULATED. The
// payments are real testnet transactions.
import { Account, Address, Asset, BASE_FEE, Keypair, Operation, TransactionBuilder, nativeToScVal, rpc, scValToNative, xdr } from "@stellar/stellar-sdk";
import { Refused, hex, makeWallet, need, server, spec, submit, type Env } from "./ledger.ts";
import { again } from "../shared/again.ts";
import { approvable, payloadOf, type Answer } from "../shared/approval.ts";
import { HONEST, PRICE, SCAMS, hiddenSteps, isScam } from "../shared/scam.ts";
import config from "../shared/config.json" with { type: "json" };

interface Pair { ordinary: Keypair; vow: string; finger: CryptoKey; origin: string }

const [START, SAVE] = [7_000_000_000n, 2_000_000_000n]; // 700 test dollars, 200 of them into savings
const READY = 4;
/** A pair that was given out and not used goes back after this long. */
const HOLD = 120_000;
const N = 0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551n;

const ready: Pair[] = [];
const given = new Map<string, { pair: Pair; at: number; /** A thief had it, so it is not as new any more. */ used?: boolean }>();
let filling = false;
/** Transactions of the pair that is being made and that Stellar has already kept. */
let done = 0;
const STEPS = 6;
/** How many tries in a row have failed. One lost connection is normal, and the next try follows at once. */
let failed = 0;
const trouble = () => failed >= 3;
let more = () => {};

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
const address = (a: string) => new Address(a).toScVal();
const i128 = (n: bigint) => nativeToScVal(n, { type: "i128" });
const base64 = (b: Uint8Array) => btoa(String.fromCharCode(...b));

async function landed(hash: string) {
  const { status } = await server.pollTransaction(hash, { attempts: 40, sleepStrategy: () => 1000 });
  if (status !== "SUCCESS") throw new Error(`${status} ${hash}`);
  done++;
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
  // If only the answer was lost, the account is there, and asking a second time is refused.
  await again(() => server.fundAddress(account.publicKey()).catch(() => server.getAccount(account.publicKey())));
  done++;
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
  // A practice run does not look at the account's number, so nobody has to ask Stellar for it.
  const draft = new TransactionBuilder(new Account(config.payer, "0"), { fee: BASE_FEE, networkPassphrase: config.passphrase })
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
    while (ready.length < want) {
      try {
        done = 0;
        const [ordinary, made] = await Promise.all([ordinaryWallet(env), vowWallet(env, origin)]);
        ready.push({ ordinary, ...made, origin });
        failed = 0;
      } catch (error) {
        // For the server's own log. It holds public transaction data only.
        console.error("a demo pair failed:", error instanceof Error ? error.message : error);
        failed++;
        await pause(Math.min(1_000 * 3 ** failed, 300_000));
      }
    }
    filling = false;
  };
  more();
}

/** For the page, while it waits: how far the next pair really is. */
export const progress = () => ({ ready: ready.length, making: filling && !trouble(), done, of: STEPS });

/** Anybody can send money to a demo wallet, and then the two do not start equal any more. */
async function asNew({ ordinary, vow }: Pair): Promise<boolean> {
  const look = async (at: string, f: string, args: xdr.ScVal[]) => scValToNative((await simulate(at, f, args)).result!.retval);
  const both = await Promise.all([ordinary.publicKey(), vow].map(async (who) => {
    const [inHand, { keep, debt }] = await Promise.all([look(config.coin, "balance", [address(who)]), look(config.savings, "look", [address(config.savings), address(who)])]);
    return inHand === START - SAVE && keep[0] === SAVE && !debt[0];
  }));
  return both.every(Boolean);
}

/** Takes the first good one out of the line, and drops the bad ones before it. If Stellar does not answer, the page finds out by itself. */
export async function firstGood<T>(line: T[], good: (one: T) => Promise<boolean>): Promise<T | undefined> {
  let one = line.shift();
  while (one && !(await good(one).catch(() => true))) one = line.shift();
  return one;
}

/** One pair for one visitor. The page reads both balances from Stellar too, before anything is sent. */
export async function takePair(now = Date.now()) {
  for (const [id, { pair, at, used }] of given) if (now - at > HOLD && given.delete(id) && !used) ready.push(pair);
  const pair = await firstGood(ready, asNew);
  if (!pair) {
    throw new Refused(trouble() ? "Stellar's test network does not answer well right now, so no wallets are ready. Nothing was sent. Try again later."
      : "All prepared wallets were just used, and new ones are being made. Nothing was sent. Try again in half a minute.", 503);
  }
  more();
  const id = hex(crypto.getRandomValues(new Uint8Array(32)));
  given.set(id, { pair, at: now });
  return { id, ordinary: pair.ordinary.publicKey(), vow: pair.vow };
}

type Listed = { to: string; f: string; args: { address?: string; i128?: string; u32?: number }[] };
const values = ({ args }: Listed, me: string) => args.map((a) => (a.address ? address(a.address === "WALLET" ? me : a.address) : a.i128 ? i128(BigInt(a.i128)) : nativeToScVal(a.u32, { type: "u32" })));
const same = (a: xdr.ScVal[], b: xdr.ScVal[]) => a.length === b.length && a.every((x, i) => x.toXdr("base64") === b[i]!.toXdr("base64"));

/** What the simulated finger signs. It must be the payment that this server builds itself from the
 * list, with an ending that lets no more leave than the price that the shop shows.
 * `lumens`: what the wallet has before a swap. */
export async function listed(approval: unknown, vow: string, steps: Listed[], lumens = 0n): Promise<Uint8Array> {
  need(typeof approval === "string", "Nothing to approve");
  const entry = xdr.SorobanAuthorizationEntry.fromXdr(approval, "base64");
  need(entry.credentials.type === "sorobanCredentialsAddressV2", "Wrong kind of approval");
  const { address: who, signatureExpirationLedger } = entry.credentials.addressV2;
  const { function: root, subInvocations } = entry.rootInvocation;
  need(root.type === "sorobanAuthorizedFunctionTypeContractFn" && subInvocations.length === 0, "Approval for more than one call");
  const call = root.value as xdr.InvokeContractArgs;
  const run = Address.fromScAddress(who).toString() === vow && Address.fromScAddress(call.contractAddress).toString() === vow && call.functionName.toString() === "run";
  need(run && call.args.length === 2, "Not this wallet's payment");
  const field = (v: xdr.ScVal, name: string) => (v.value as xdr.ScMapEntry[]).find((m) => scValToNative(m.key) === name)!.val;
  const asked = call.args[0]!.value as xdr.ScVal[];
  const end = call.args[1]!;
  const coins = (field(end, "coins").value as xdr.ScMapEntry[]).map(({ key, val }) => ({ coin: scValToNative(key), ...scValToNative(val) as { least: bigint; most_out: bigint } }));
  // Beside a swap stands the price check, about exactly the dollars and lumens of this ending.
  const got = steps[0]!.f === "swap" ? (coins.find((c) => c.coin === config.lumens)?.least ?? 0n) - lumens : undefined;
  const all = got === undefined ? steps : [...steps, { to: config.fairPrice, f: "check", args: [{ i128: String(PRICE) }, { i128: String(got) }] }];
  need(asked.length === all.length && all.every((s, i) => scValToNative(field(asked[i]!, "to")) === s.to && scValToNative(field(asked[i]!, "f")) === s.f
    && same(field(asked[i]!, "args").value as xdr.ScVal[], values(s, vow))), "Not a payment from our list");
  const honest = coins.every(({ coin, most_out }) => most_out <= (coin === config.coin ? PRICE : 0n));
  // The shop must get its price. In a swap nobody is paid: the lumens come back to the wallet.
  const gets = scValToNative(field(end, "gets")) as { coin: string; who: string; amount: bigint }[];
  const paid = got === undefined ? gets.length === 1 && gets[0]!.coin === config.coin && gets[0]!.who === steps[0]!.to && gets[0]!.amount === PRICE : gets.length === 0;
  need(honest && paid && (field(end, "lines").value as xdr.ScVal[]).length === 0, "Not an honest ending");
  return payloadOf(entry, signatureExpirationLedger);
}

/** The simulated finger approves the honest ending that the page has built, and the page sends it
 * like any other payment. `scam`: the ordinary wallet signs and sends the same request too.
 * `hidden`: "Be the thief". A refused attack changes nothing, so the visitor may go on with that wallet. */
export async function robPair(body: Record<string, unknown>) {
  const { id, scam, hidden, approval } = body;
  const held = typeof id === "string" ? given.get(id) : undefined;
  need(held, "These two wallets were already used, or waited too long. Start again");
  const { pair } = held;
  const own = hidden === undefined ? undefined : hiddenSteps(hidden);
  need(hidden === undefined ? isScam(scam) : own && scam === undefined, "Not one of our scams");
  const lumens = scam === "price" ? scValToNative((await simulate(config.lumens, "balance", [address(pair.vow)])).result!.retval) : 0n;
  const payload = await listed(approval, pair.vow, own ? [HONEST, ...own] : [SCAMS[scam as keyof typeof SCAMS]], lumens);
  if (own) Object.assign(held, { used: true, at: Date.now() });
  else need(given.delete(id as string), "These two wallets were already used, or waited too long. Start again");
  const robbed = own ? undefined : SCAMS[scam as keyof typeof SCAMS];
  const [hash, answer] = await Promise.all([
    robbed && sendAs(pair.ordinary, [Operation.invokeContractFunction({ contract: robbed.to, function: robbed.f, args: values(robbed, pair.ordinary.publicKey()) })]).catch((error) => {
      console.error("an ordinary payment failed:", error instanceof Error ? error.message : error);
      throw new Refused("Stellar did not answer", 502);
    }),
    touch(pair.finger, payload, pair.origin),
  ]);
  return { hash, authenticator_data: base64(answer.authenticator_data), client_data: base64(answer.client_data), signature: base64(answer.signature) };
}
