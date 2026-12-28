// Talks to Stellar testnet. A dry run ("practice run") is only a guess: the contract is the proof.
import {
  Account, Address, Keypair, Operation, SorobanDataBuilder, StrKey, TransactionBuilder,
  authorizeEntry, buildAuthorizationEntryPreimage, contract, nativeToScVal, rpc, scValToNative, xdr,
} from "@stellar/stellar-sdk";
import { again, inTime } from "../../../shared/again.ts";
import { base64, instance, ownersIn } from "../../../shared/instance.ts";
import config from "../../../shared/config.json";
import type { Answer } from "./passkey.ts";
import { amount, changeSentence, sentence, type Change, type Ending, type NewApp } from "./words.ts";

export { config };
const server = new rpc.Server(config.rpc);
const spec = new contract.Spec(config.walletSpec);
const MOST = 2n ** 127n - 1n;

/** `raw` is only ever made by this page. A shop's request may not contain it. */
type Arg = { address: string } | { i128: string } | { u32: number } | { raw: xdr.ScVal };
/** What a shop may send: one call, nothing else. No sentence, no ending, no permissions. */
export interface Step { to: string; f: string; args: Arg[] }
type May = { tag: "Contract"; values: [{ context: { contract: string; fn_name: string; args: xdr.ScVal[] }; sub_invocations: May[] }] };
export interface Money {
  inHand: bigint; saved: bigint; owed: bigint; rules: number; ledgerTime: number;
  lumens: bigint;
  /** Shares in Blend, and what they are worth in lumens today. Null if Blend could not be read. */
  blend: { shares: bigint; worth: bigint } | null;
}

export function readRequest(text: string): Step {
  const step = JSON.parse(text) as Step;
  const good = (a: Arg) =>
    ("address" in a && (a.address === "WALLET" || StrKey.isValidContract(a.address) || StrKey.isValidEd25519PublicKey(a.address))) ||
    ("i128" in a && /^\d{1,30}$/.test(a.i128)) ||
    ("u32" in a && Number.isInteger(a.u32) && a.u32 >= 0 && a.u32 < 2 ** 32);
  if (Object.keys(step).sort().join() !== "args,f,to" || !StrKey.isValidContract(step.to) || !/^[a-zA-Z0-9_]{1,32}$/.test(step.f) || !Array.isArray(step.args) || step.args.length > 10 || !step.args.every(good)) {
    throw new Error("This is not a request the wallet understands");
  }
  return step;
}

const toVal = (a: Arg, wallet: string): xdr.ScVal =>
  "raw" in a ? a.raw
  : "address" in a ? new Address(a.address === "WALLET" ? wallet : a.address).toScVal()
  : "i128" in a ? nativeToScVal(BigInt(a.i128), { type: "i128" })
  : nativeToScVal(a.u32, { type: "u32" });

/** Reading and dry runs. A technical fault becomes words the owner can use. */
const reach = <T>(ask: () => Promise<T>) => again(ask).catch((): never => { throw new Error("Stellar is busy or could not be reached. Nothing was sent. Try again in a moment."); });

function simulate(at: string, f: string, args: xdr.ScVal[], auth?: xdr.SorobanAuthorizationEntry[]) {
  const tx = new TransactionBuilder(new Account(config.payer, "0"), { fee: "100", networkPassphrase: config.passphrase })
    .addOperation(Operation.invokeContractFunction({ contract: at, function: f, args, auth }))
    .setTimeout(300).build();
  return reach(() => server.simulateTransaction(tx));
}

async function read(at: string, f: string, args: xdr.ScVal[]) {
  const sim = await simulate(at, f, args);
  if (!rpc.Api.isSimulationSuccess(sim) || !sim.result) throw new Error("Stellar could not be read");
  return { value: scValToNative(sim.result.retval), keys: sim.transactionData };
}

const address = (a: string) => new Address(a).toScVal();

const at = (m: Map<number, bigint> | Record<number, bigint>, id: number) => BigInt((m instanceof Map ? m.get(id) : m[id]) ?? 0);

/** How our reader numbers collateral in lumens, and Blend's 12 decimals for what a share is worth. */
const COLLATERAL = 1000;
const RATE = 10n ** 12n;
const blendRate = async () => BigInt((await read(config.blendPool, "get_reserve", [address(config.lumens)])).value.data.b_rate);
async function inBlend(wallet: string) {
  const shares = at((await read(config.blendReader, "look", [address(config.blendPool), address(wallet)])).value.keep, COLLATERAL);
  return { shares, worth: shares === 0n ? 0n : (shares * (await blendRate())) / RATE };
}

export async function money(wallet: string): Promise<Money> {
  const [coin, position, rules, ledger, lumens, blend] = await Promise.all([
    read(config.coin, "balance", [address(wallet)]),
    read(config.savings, "look", [address(config.savings), address(wallet)]),
    read(wallet, "rules", []),
    reach(() => server.getLatestLedger()),
    read(config.lumens, "balance", [address(wallet)]),
    inBlend(wallet).catch(() => null),
  ]);
  return { lumens: BigInt(lumens.value), blend, inHand: BigInt(coin.value), saved: at(position.value.keep, 0), owed: at(position.value.debt, 0), rules: Number(rules.value), ledgerTime: Number(ledger.closeTime) };
}

/** The payee, worked out from the call itself: the person in a transfer, else the app that is called. */
function payee(step: Step): string {
  const to = step.args[1];
  return step.to === config.coin && step.f === "transfer" && to && "address" in to ? to.address : step.to;
}

/** What every ending has: a new payment number, today's rules and a time limit under five minutes,
 * counted from Stellar's clock because a phone's clock can be wrong. */
const fresh = (now: Money) => ({
  id: crypto.getRandomValues(new Uint8Array(32)),
  rules: now.rules,
  until: BigInt(now.ledgerTime + 280),
});

export function paymentEnding(step: Step, expected: bigint, now: Money): Ending {
  return {
    ...fresh(now),
    coins: [[config.coin, { least: now.inHand - expected, most_out: expected }]],
    gets: [{ coin: config.coin, who: payee(step), amount: expected }],
    lines: [],
  };
}

export function savingEnding(amount: bigint, now: Money): Ending {
  return {
    ...fresh(now),
    coins: [[config.coin, { least: now.inHand - amount, most_out: amount }]],
    gets: [],
    lines: [{ app: config.savings, id: 0, debt: false, amount: now.saved + amount, by: 0n }],
  };
}

/** The contract lists coins in the order of their addresses, so the second writer must too. */
function inOrder(coins: Ending["coins"]): Ending["coins"] {
  const key = (a: string) => Array.from(StrKey.decodeContract(a), (b) => b.toString(16).padStart(2, "0")).join("");
  return coins.sort(([a], [b]) => (key(a) < key(b) ? -1 : 1));
}

export const swapStep = (n: bigint): Step => ({ to: config.swap, f: "swap", args: [{ address: "WALLET" }, { i128: String(n) }] });
/** Prices move. The owner is promised 99 percent of what the price gives right now. */
export async function swapEnding(n: bigint, now: Money): Promise<Ending> {
  const price = BigInt((await read(config.swap, "price", [])).value);
  const least = ((n * price) / 10_000_000n) * 99n / 100n;
  return {
    ...fresh(now), gets: [], lines: [],
    coins: inOrder([[config.coin, { least: now.inHand - n, most_out: n }], [config.lumens, { least: now.lumens + least, most_out: 0n }]]),
  };
}

/** Blend's own numbers for "supply" and "withdraw", with collateral. */
export function blendStep(wallet: string, what: "save" | "take", n: bigint): Step {
  const requests = nativeToScVal([{ request_type: what === "save" ? 2 : 3, address: address(config.lumens), amount: nativeToScVal(n, { type: "i128" }) }], {
    type: { request_type: ["symbol", "u32"], address: ["symbol", null], amount: ["symbol", null] },
  });
  return { to: config.blendPool, f: "submit", args: [{ address: wallet }, { address: wallet }, { address: wallet }, { raw: requests }] };
}
/** Blend counts shares. Both ways the owner is promised at least 99 percent of today's rate. */
export async function blendEnding(what: "save" | "take", n: bigint, now: Money): Promise<Ending> {
  if (!now.blend) throw new Error("Blend could not be read. Nothing was sent. Try again in a moment.");
  const [shares, had] = [(n * RATE) / (await blendRate()), now.blend.shares];
  const save = what === "save";
  const gone = shares * 101n / 100n + 1n < had ? shares * 101n / 100n + 1n : had;
  return {
    ...fresh(now), gets: [],
    coins: [[config.lumens, save ? { least: now.lumens - n, most_out: n } : { least: now.lumens + n * 99n / 100n, most_out: 0n }]],
    lines: [{ app: config.blendPool, id: COLLATERAL, debt: false, amount: save ? had + shares * 99n / 100n : had - gone, by: save ? 0n : gone }],
  };
}

/** A request that one owner of a shared wallet has approved, on its way to the other. */
export interface Half {
  f: "run" | "propose";
  args: string[];
  nonce: string;
  until: number;
  /** The first approval, and what the transaction needs. */
  answer: string;
  data: string;
  /** True if the second owner approved first. */
  partner: boolean;
}

/** What `run` and `propose` have in common for one owner or two. */
interface Shareable {
  owners: string[];
  /** For the other owner, after this phone's approval. */
  half?: (answer: Answer, partner: boolean) => Half;
}

export async function ownersOf(wallet: string): Promise<string[]> {
  const { code, storage } = await reach(() => instance(server, wallet));
  if (code !== config.walletCode) throw new Error(OLD);
  return ownersIn(storage);
}
export const OLD = "This test wallet is from before an update of VOW. Go to your wallet to make a new one.";

export interface Plan extends Shareable {
  sentence: string;
  /** What the practice run showed. "blocked": it fails whatever the ending says. Without a `reason`, the other app failed and not the wallet. */
  practice: "same" | "different" | "blocked";
  reason?: number;
  /** What it did in the practice run that the ending does not allow, in plain words. */
  tried?: string;
  /** The approved payment number and time limit. */
  id: Uint8Array;
  until: bigint;
  /** On this page's own clock. After this the wallet would say it is too late. */
  staleAt: number;
  payload?: Uint8Array<ArrayBuffer>;
  finish?: (answer: Answer, partner: boolean, pass: string) => Promise<string>;
}

/** Read from the call itself and the permissions that the practice run needed, never from the shop's own words. */
function triedTo(step: Step, may: May[], end: Ending, wallet: string): string {
  const first = { contract: step.to, fn_name: step.f, args: step.args.map((a) => toVal(a, wallet)) };
  const calls = [first, ...may.map((m) => m.values[0]!.context)].map(({ contract, fn_name, args }) => ({ contract, fn_name, args: args.map((a) => scValToNative(a) as unknown) }));
  const sum = (f: string, at: string) => calls.filter((c) => c.contract === at && c.fn_name === f && c.args[0] === wallet).reduce((n, c) => n + (c.args[2] as bigint), 0n);
  const [taken, most] = [sum("transfer", config.coin), end.coins.find(([c]) => c === config.coin)?.[1].most_out ?? 0n];
  const [saved, borrowed] = [sum("withdraw", config.savings), sum("borrow", config.savings)];
  const stranger = calls.some((c) => c.contract === config.coin && c.fn_name === "transfer" && c.args[1] !== step.to && !end.gets.some((g) => g.who === c.args[1]));
  return [
    ...(taken > most ? [`take ${amount(taken)} dollars, not ${amount(most)}`] : []),
    ...(taken <= most && stranger ? ["send your money to somebody else"] : []),
    ...(saved ? [`take ${amount(saved)} dollars out of your savings`] : []),
    ...(borrowed ? [`borrow ${amount(borrowed)} dollars in your name`] : []),
  ].join(" and ") || (step.to === config.swap ? "give you less than the ending promises" : "do something the ending does not allow");
}

const reasonIn = (error: string) => Number(/Error\(Contract, #(7\d\d)\)/.exec(error)?.[1]) || undefined;

/** The nested permissions a call really needs, taken from the practice run and never from the shop. */
function permissions(calls: xdr.SorobanAuthorizedInvocation[]): May[] {
  return calls.map((c) => {
    if (c.function.type !== "sorobanAuthorizedFunctionTypeContractFn") throw new Error("This request wants to create a contract");
    const call = c.function.value as xdr.InvokeContractArgs;
    const context = { contract: Address.fromScAddress(call.contractAddress).toString(), fn_name: call.functionName.toString(), args: call.args };
    return { tag: "Contract", values: [{ context, sub_invocations: permissions(c.subInvocations) }] };
  });
}

/** The 20 digits the contract makes from an address. */
export const codeOf = (a: string) => digits(new Uint8Array(address(a).toXdr()));
/** The same kind of digits, so that two people can compare a new key over the phone. */
export async function digits(bytes: Uint8Array<ArrayBuffer>): Promise<string> {
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  const code = (hash.slice(0, 16).reduce((n, b) => n * 256n + BigInt(b), 0n) % 10n ** 20n).toString().padStart(20, "0");
  return code.match(/.{4}/g)!.join(" ");
}

async function namesOf(addresses: string[], wallet: string) {
  const found = await Promise.all([...new Set(addresses)].map(async (a): Promise<[string, string]> => {
    const known = (await read(wallet, "name", [address(a)])).value as string | null | undefined;
    return [a, known || `SOMEBODY NEW, code ${await codeOf(a)}`];
  }));
  const book = new Map(found);
  return (a: string) => book.get(a)!;
}

const DISAGREE = "The page and the wallet contract disagree about the sentence. Do not approve.";

/** An approval of exactly one call on the wallet, ready to be signed by the passkey. */
async function approvable(wallet: string, f: string, args: xdr.ScVal[], used: rpc.Api.SimulateTransactionSuccessResponse, first?: Half) {
  const draft = used.result!.auth[0]!;
  if (draft.credentials.type !== "sorobanCredentialsAddressV2" || draft.rootInvocation.subInvocations.length) throw new Error("Unexpected approval from Stellar");
  const { address: who } = draft.credentials.addressV2;
  // The second owner approves the very same thing as the first.
  const nonce = first ? BigInt(first.nonce) : draft.credentials.addressV2.nonce;
  if (Address.fromScAddress(who).toString() !== wallet) throw new Error("Unexpected approval from Stellar");
  const until = first?.until ?? used.latestLedger + 60;
  const approval = (signature: xdr.ScVal) => new xdr.SorobanAuthorizationEntry({
    credentials: xdr.SorobanCredentials.sorobanCredentialsAddressV2(new xdr.SorobanAddressCredentials({ address: who, nonce, signatureExpirationLedger: until, signature })),
    rootInvocation: new xdr.SorobanAuthorizedInvocation({
      function: xdr.SorobanAuthorizedFunction.sorobanAuthorizedFunctionTypeContractFn(new xdr.InvokeContractArgs({ contractAddress: who, functionName: f, args })),
      subInvocations: [],
    }),
  });
  const preimage = buildAuthorizationEntryPreimage(approval(xdr.ScVal.scvVoid()), until, config.passphrase);
  const payload = new Uint8Array(await crypto.subtle.digest("SHA-256", new Uint8Array(preimage.toXdr())));
  const field: ["symbol", "bytes"] = ["symbol", "bytes"];
  const type = { authenticator_data: field, client_data: field, partner: ["symbol", "bool"] as ["symbol", "bool"], signature: field };
  const one = (answer: Answer, partner: boolean) => nativeToScVal({ ...answer, partner }, { type });
  const theirs = first && xdr.ScVal.fromXdr(first.answer, "base64");
  return {
    payload,
    /** About five seconds a ledger, less some time to send it. */
    left: (until - used.latestLedger) * 5_000 - 20_000,
    sign: (answer: Answer, partner: boolean) => approval(xdr.ScVal.scvVec(theirs ? (partner ? [theirs, one(answer, partner)] : [one(answer, partner), theirs]) : [one(answer, partner)])),
    half: (answer: Answer, partner: boolean): Half => ({
      f: f as Half["f"], args: args.map((a) => a.toXdr("base64")), nonce: String(nonce), until, partner,
      answer: one(answer, partner).toXdr("base64"), data: used.transactionData.build().toXdr("base64"),
    }),
  };
}

async function sendCall(wallet: string, pass: string, f: string, args: xdr.ScVal[], data: xdr.SorobanTransactionData, entry?: xdr.SorobanAuthorizationEntry) {
  const { hash } = await payer("send", { wallet, pass, f, args: args.map((a) => a.toXdr("base64")), auth: entry?.toXdr("base64"), data: data.toXdr("base64") });
  return hash!;
}

const field = (v: xdr.ScVal, name: string) => (v.value as xdr.ScMapEntry[]).find((m) => scValToNative(m.key) === name)!.val;
const CHANGED = "Your partner's request is not what this phone finds now. Do not approve. Ask them to start again.";
const sameAs = (first: Half, args: xdr.ScVal[]) => first.args.length === args.length && args.every((a, i) => a.toXdr("base64") === first.args[i]);

/** The other owner's request, taken apart and checked from the start as if it were our own. */
export async function planTogether(wallet: string, first: Half): Promise<Plan> {
  const [steps, end] = first.args.map((a) => xdr.ScVal.fromXdr(a, "base64"));
  const [step, more] = steps!.value as xdr.ScVal[];
  if (!step || more || !end) throw new Error(CHANGED);
  const ending: Ending = {
    ...(scValToNative(end) as Ending),
    coins: (field(end, "coins").value as xdr.ScMapEntry[]).map(({ key, val }) => [scValToNative(key), scValToNative(val)]),
  };
  return plan(wallet, { to: scValToNative(field(step, "to")), f: scValToNative(field(step, "f")), args: (field(step, "args").value as xdr.ScVal[]).map((raw) => ({ raw })) }, ending, first);
}

export async function plan(wallet: string, step: Step, end: Ending, first?: Half): Promise<Plan> {
  const call = { to: step.to, f: step.f, args: step.args.map((a) => toVal(a, wallet)) };
  const args = (e: Ending, may: May[]) => spec.funcArgsToScVals("run", { steps: [{ ...call, may }], end: e });
  const owners = await ownersOf(wallet);
  // In a shared wallet the first owner decides sooner, so that time is left for the second.
  const fixed = { owners, id: end.id, until: end.until, staleAt: performance.now() + (owners.length > 1 ? 100_000 : 200_000) };

  // 1. The sentence, from the contract and from our own writer.
  const strict = args(end, []);
  const [said, book] = await Promise.all([read(wallet, "say", [strict[1]!]), namesOf([...end.coins.map((c) => c[0]), ...end.gets.flatMap((g) => [g.who, g.coin]), ...end.lines.map((l) => l.app)], wallet)]);
  const ours = sentence(end, book);
  if (said.value !== ours) throw new Error(DISAGREE);

  // 2. A practice run that allows everything, only to learn what the call needs. It is never signed or sent.
  const open: Ending = {
    ...end,
    coins: end.coins.map(([c]) => [c, { least: 0n, most_out: MOST }]), gets: [],
    lines: [{ app: config.savings, id: 0, debt: false, amount: 0n, by: MOST }, { app: config.savings, id: 0, debt: true, amount: MOST, by: MOST },
      ...end.lines.filter((l) => l.app !== config.savings).map((l) => ({ ...l, amount: l.debt ? MOST : 0n, by: MOST }))],
  };
  const look = await simulate(wallet, "run", args(open, []));
  if (!rpc.Api.isSimulationSuccess(look)) return { sentence: ours, practice: "blocked", reason: reasonIn(look.error), ...fixed };
  const may = permissions(look.result!.auth[0]!.rootInvocation.subInvocations);
  const signedArgs = args(end, may);
  if (first && !sameAs(first, signedArgs)) throw new Error(CHANGED);

  // 3. The practice run of the real thing.
  const [sized, real] = await Promise.all([simulate(wallet, "run", args(open, may)), simulate(wallet, "run", signedArgs)]);
  if (!rpc.Api.isSimulationSuccess(sized)) return { sentence: ours, practice: "blocked", reason: reasonIn(sized.error), ...fixed };
  const same = rpc.Api.isSimulationSuccess(real);
  const used = same ? real : sized;
  const { payload, sign, half, left } = await approvable(wallet, "run", signedArgs, used, first);
  if (first) fixed.staleAt = performance.now() + left;

  const finish = async (answer: Answer, partner: boolean, pass: string) => {
    const entry = sign(answer, partner);
    const checked = await simulate(wallet, "run", signedArgs, [entry]);
    let data: xdr.SorobanTransactionData;
    if (rpc.Api.isSimulationSuccess(checked)) {
      data = checked.transactionData.build();
    } else {
      // Refused in practice. Sent all the same, so that the wallet contract refuses it on the ledger.
      // Sized from the practice run that worked, plus room for the passkey check and for reading the payees.
      const reads = await Promise.all(end.gets.map((g) => read(g.coin, "balance", [address(g.who)])));
      // The first owner's numbers belong to the payment number and mark that both approved.
      const builder = new SorobanDataBuilder(first ? xdr.SorobanTransactionData.fromXdr(first.data, "base64") : used.transactionData.build());
      const have = new Set([...builder.getReadOnly(), ...builder.getReadWrite()].map((k) => k.toXdr("base64")));
      const more = reads.flatMap((r) => r.keys.getReadOnly()).filter((k) => !have.has(k.toXdr("base64")) && have.add(k.toXdr("base64")));
      builder.appendFootprint(more, []);
      const r = builder.build().resources;
      builder.setResources(r.instructions + 15_000_000 * owners.length, r.diskReadBytes + 2_000, r.writeBytes + 1_000);
      builder.setResourceFee(BigInt(used.minResourceFee) * 2n + 200_000n);
      data = builder.build();
    }
    return sendCall(wallet, pass, "run", signedArgs, data, entry);
  };
  return { sentence: ours, practice: same ? "same" : "different", reason: same ? undefined : reasonIn((real as rpc.Api.SimulateTransactionErrorResponse).error), tried: same ? undefined : triedTo(step, may, end, wallet), ...fixed, payload, finish, half: owners.length > 1 && !first ? half : undefined };
}

/** The request may or may not have reached Stellar. */
export class Unsure extends Error {}

async function payer(path: string, body: object): Promise<Record<string, string>> {
  let response: Response;
  let reply: Record<string, string>;
  try {
    response = await fetch(`/api/${path}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(75_000) });
    reply = await response.json();
  } catch {
    throw new Unsure("The fee payer did not answer. Check your connection.");
  }
  if (response.status >= 500) throw new Unsure(reply.error);
  if (!response.ok) throw new Error(reply.error);
  return reply;
}

/** `helper`: the trusted person or second device, or nobody for the SIMULATED one. */
export async function createWallet(key: Uint8Array, helper?: string, partner?: { key: string; mark: string }): Promise<{ wallet: string; pass: string; code?: string; ticket?: string }> {
  const { wallet, pass, code, ticket, made, money } = await payer("create", { key: base64(key), recovery: helper, partner: partner?.key, mark: partner?.mark });
  const ends = await Promise.all([settled(made!), settled(money!)]);
  if (!wallet || !pass || ends.some((ok) => !ok)) throw new Error("Stellar did not make the wallet. Try again.");
  return { wallet, pass, code, ticket };
}

/** The mailbox between two owners. `put` replaces what is in it. */
export const together = async (wallet: string, pass: string, put?: object): Promise<unknown> =>
  JSON.parse((await payer("together", { wallet, pass, put: put && JSON.stringify(put) })).text || "null");
export const redeem = async (wallet: string, key: string, secret: string, ticket: string) => (await payer("redeem", { wallet, key, secret, ticket })).code!;

/** Is this transaction really about these arguments? The mailbox could name any transaction. */
export const isAbout = (hash: string, args: string[]) => patiently(async () => {
  const found = await server.getTransaction(hash);
  if (found.status === "NOT_FOUND") return null;
  const hex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
  return hex(new Uint8Array(found.envelopeXdr.toXdr())).includes(hex(new Uint8Array(xdr.ScVal.fromXdr(args.at(-1)!, "base64").toXdr())));
});

/** The SIMULATED recovery person asks the wallet for this new key. */
export async function askRecovery(wallet: string, code: string, key: Uint8Array): Promise<{ pass: string; code: string }> {
  const reply = await payer("recover", { wallet, code, key: base64(key) });
  if ((await settled(reply.hash!)) === false) throw new Error("The wallet did not take the request. Try again.");
  // No answer yet: the key is kept all the same, and the next screen reads the wallet.
  return { pass: reply.pass!, code: reply.code! };
}

/** The trusted person's own key signs this, on their own device. Our server only pays the network fee. */
export async function askAsHelper(wallet: string, pass: string, lost: Uint8Array, key: Uint8Array, secret: string): Promise<string> {
  const args = spec.funcArgsToScVals("ask_recovery", { lost, new_key: key });
  const practice = await simulate(wallet, "ask_recovery", args);
  if (!rpc.Api.isSimulationSuccess(practice)) throw refusal(practice.error);
  const entry = await authorizeEntry(practice.result!.auth[0]!, Keypair.fromSecret(secret), practice.latestLedger + 60, config.passphrase);
  const checked = await simulate(wallet, "ask_recovery", args, [entry]);
  if (!rpc.Api.isSimulationSuccess(checked)) throw refusal(checked.error);
  return sendCall(wallet, pass, "ask_recovery", args, checked.transactionData.build(), entry);
}
export const newHelperKey = () => Keypair.random().secret();
export const helperAddress = (secret: string) => Keypair.fromSecret(secret).publicKey();

/** Asks for up to 30 seconds. Null means there is no answer yet. */
async function patiently<T>(look: () => Promise<T | null>): Promise<T | null> {
  const end = performance.now() + 30_000;
  while (performance.now() < end) {
    const found = await inTime(look()).catch(() => null);
    if (found !== null) return found;
    await new Promise((r) => setTimeout(r, 1000));
  }
  return null;
}

export const settled = (hash: string) => patiently(async () => {
  const { status } = await server.getTransaction(hash);
  return status === "NOT_FOUND" ? null : status === "SUCCESS";
});

/** The wallet contract remembers every payment number it has paid. */
async function wasPaid(wallet: string, id: Uint8Array): Promise<boolean> {
  const key = xdr.ScVal.scvVec([nativeToScVal("Paid", { type: "symbol" }), nativeToScVal(id, { type: "bytes" })]);
  const { entries } = await server.getLedgerEntries(xdr.LedgerKey.contractData(new xdr.LedgerKeyContractData({
    contract: new Address(wallet).toScAddress(), key, durability: xdr.ContractDataDurability.persistent,
  })));
  return entries.length > 0;
}

export type Outcome = "paid" | "stopped" | "unmade" | "unknown";

/** The wallet contract is asked too, because an answer can be lost and Stellar can drop a transaction. */
export async function outcome(wallet: string, p: Plan, hash?: string): Promise<Outcome> {
  const found = await patiently<Outcome>(async () => {
    const status = hash ? (await server.getTransaction(hash)).status : "NOT_FOUND";
    if (status !== "NOT_FOUND") return status === "SUCCESS" ? "paid" : "stopped";
    // The clock first: if the time was already over and the number is unused, it can never be paid.
    const { closeTime } = await server.getLatestLedger();
    if (await wasPaid(wallet, p.id)) return "paid";
    return BigInt(closeTime) > p.until ? "unmade" : null;
  });
  return found ?? "unknown";
}

// ----- people, apps and a lost phone -----

export interface Waiting { id: number; name?: string; sentence: string; ready: number }
export interface Book {
  /** The passkeys that own the wallet now, base64. Two in a shared wallet. */
  owners: string[];
  /** Made before the contract was last changed. */
  old: boolean;
  people: [address: string, name: string][];
  apps: [address: string, name: string][];
  waiting: Waiting[];
  /** Who may ask for a new key: chosen when the wallet was made. */
  helper: string;
  recovery?: { lost: string; key: string; ready: number };
  changeWait: number;
  recoveryWait: number;
  ledgerTime: number;
}

/** Everything the wallet contract remembers, read from its own storage and not from this browser. */
export async function readBook(wallet: string): Promise<Book> {
  const [{ code, storage }, ledger] = await Promise.all([reach(() => instance(server, wallet)), reach(() => server.getLatestLedger())]);
  const names: [string, string][] = [];
  const isApp = new Set<string>();
  const one = new Map<string, xdr.ScVal>();
  for (const [[kind, who], val] of storage) {
    if (kind === "Name") names.push([who!, String(scValToNative(val))]);
    else if (kind === "App") isApp.add(who!);
    else one.set(kind!, val);
  }
  const setup = scValToNative(one.get("Setup")!);
  const recovery = one.has("Recovery") ? scValToNative(one.get("Recovery")!) : undefined;
  const changes = one.has("Changes") ? (one.get("Changes")!.value as xdr.ScMapEntry[]) : [];
  const waiting = await Promise.all(changes.map(async ({ key, val }) => ({
    id: Number(scValToNative(key)),
    name: (scValToNative(field(val, "change")) as [string, { name?: string }])[1].name,
    ready: Number(scValToNative(field(val, "ready"))),
    sentence: await simulate(wallet, "say_change", [field(val, "change")]).then((sim) =>
      rpc.Api.isSimulationSuccess(sim) ? String(scValToNative(sim.result!.retval))
        : "The wallet cannot read this change aloud today, perhaps because an app changed its code. It could still count later. Cancel it if you are not sure."),
  })));
  names.sort((a, b) => a[1].localeCompare(b[1]));
  return {
    owners: ownersIn(storage),
    old: code !== config.walletCode,
    people: names.filter(([a]) => !isApp.has(a)),
    apps: names.filter(([a]) => isApp.has(a)),
    waiting,
    helper: String(setup.recovery),
    recovery: recovery && { lost: recovery.lost ? base64(recovery.lost) : "", key: base64(recovery.key), ready: Number(recovery.ready) },
    changeWait: Number(setup.change_wait), recoveryWait: Number(setup.recovery_wait), ledgerTime: Number(ledger.closeTime),
  };
}

/** Apps this page knows how to describe. The wallet reads their code fingerprints itself. */
export const KNOWN: NewApp[] = [
  { at: config.lumens, name: "lumens", can: ["transfer"], coin: true, decimals: 7 },
  { at: config.swap, name: "Demo Swap", can: ["swap"], coin: false, decimals: 7 },
  { at: config.blendPool, name: "Blend", can: ["submit"], coin: false, decimals: 7, reader: config.blendReader },
];

export interface Call extends Shareable {
  payload: Uint8Array<ArrayBuffer>;
  staleAt: number;
  finish: (answer: Answer, partner: boolean, pass: string) => Promise<string>;
}

const REFUSED: Record<number, string> = {
  710: "The wallet could not read this app.",
  714: "The wallet does not accept this change. It may already know that person or app.",
  715: "The wallet does not accept this name. Use letters, single spaces, hyphens and apostrophes.",
  716: "That name or that address is already taken.",
  717: "The wait is not over yet.",
  722: "Both owners must approve this.",
  718: "This is not waiting any more.",
};
const refusal = (error: string) => new Error(REFUSED[reasonIn(error) ?? 0] ?? "The wallet did not accept this in the practice run. Nothing was sent.");

/** The sentence for a change, from the contract, checked against our own writer. */
export async function sayChange(wallet: string, change: Change): Promise<string> {
  const sim = await simulate(wallet, "say_change", spec.funcArgsToScVals("say_change", { change }));
  if (!rpc.Api.isSimulationSuccess(sim)) throw refusal(sim.error);
  const v = change.values[0];
  const about = typeof v === "string" ? [v] : "who" in v ? [v.who] : [v.at, ...(v.reader ? [v.reader] : [])];
  const [name, codes] = await Promise.all([namesOf(about, wallet), Promise.all(about.map(codeOf))]);
  const said = String(scValToNative(sim.result!.retval));
  if (said !== changeSentence(change, name, (a) => codes[about.indexOf(a)]!)) throw new Error(DISAGREE);
  return said;
}

/** One of `propose`, `cancel` and `stop_recovery`, which the owner approves with the passkey. */
export async function planCall(wallet: string, f: "propose" | "cancel" | "stop_recovery", values: object, first?: Half): Promise<Call> {
  const args = spec.funcArgsToScVals(f, values);
  if (first && !sameAs(first, args)) throw new Error(CHANGED);
  const [practice, owners] = await Promise.all([simulate(wallet, f, args), ownersOf(wallet)]);
  if (!rpc.Api.isSimulationSuccess(practice)) throw refusal(practice.error);
  const { payload, sign, half, left } = await approvable(wallet, f, args, practice, first);
  const both = f === "propose" && owners.length > 1;
  return {
    payload, owners,
    // Either owner alone may cancel or stop.
    half: both && !first ? half : undefined,
    staleAt: performance.now() + (first ? left : both ? 100_000 : 200_000),
    finish: async (answer, partner, pass) => {
      const entry = sign(answer, partner);
      const checked = await simulate(wallet, f, args, [entry]);
      if (!rpc.Api.isSimulationSuccess(checked)) throw refusal(checked.error);
      return sendCall(wallet, pass, f, args, checked.transactionData.build(), entry);
    },
  };
}

/** The change that the other owner has proposed. */
export function changeIn(first: Half): Change {
  const [tag, value] = scValToNative(xdr.ScVal.fromXdr(first.args[0]!, "base64")) as [Change["tag"], unknown];
  return { tag, values: [value] } as Change;
}

/** `apply` and `finish_recovery`: anybody may send these once the wait is over. */
export async function sendOpen(wallet: string, pass: string, f: "apply" | "finish_recovery", values: object): Promise<string> {
  const args = spec.funcArgsToScVals(f, values);
  const practice = await simulate(wallet, f, args);
  if (!rpc.Api.isSimulationSuccess(practice)) throw refusal(practice.error);
  return sendCall(wallet, pass, f, args, practice.transactionData.build());
}

export const isAddress = (a: string) => StrKey.isValidContract(a) || StrKey.isValidEd25519PublicKey(a);
export const payPersonStep = (to: string, n: bigint): Step => ({ to: config.coin, f: "transfer", args: [{ address: "WALLET" }, { address: to }, { i128: String(n) }] });
