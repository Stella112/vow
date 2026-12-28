// Talks to Stellar testnet. A dry run ("practice run") is only a guess: the contract is the proof.
import {
  Account, Address, Keypair, Operation, SorobanDataBuilder, StrKey, TransactionBuilder,
  authorizeEntry, contract, nativeToScVal, rpc, scValToNative, xdr,
} from "@stellar/stellar-sdk";
import { again, inTime } from "../../../shared/again.ts";
import { COLLATERAL, LOAN, RATE, blendArgs, up, type Ask } from "../../../shared/blend.ts";
import { base64, instance, ownersIn } from "../../../shared/instance.ts";
import { approvable, type Answer, type Half } from "../../../shared/approval.ts";
import config from "../../../shared/config.json";
import type { Hidden } from "../../../shared/scam.ts";
import { addsUp, collect, ledgerOf, loansOf, movesOf, type Known, type Records } from "./day.ts";
import { replay } from "./replay.ts";
import { checkStep, isSwap } from "./fair.ts";
import { about, amount, changeSentence, sentence, type Change, type NewApp } from "./words.ts";
import { closeDebt, debtAtMost, ending, keepAtLeast, mostOut, pays, savingsAtLeast, type Ending } from "../../kit/ending.ts";

export { config, type Half };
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
  /** In Blend: shares of savings and what they are worth in lumens now, shares of a loan and what is owed now. Null if Blend could not be read. */
  blend: { shares: bigint; worth: bigint; loan: bigint; owed: bigint } | null;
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
  return { value: scValToNative(sim.result.retval), keys: sim.transactionData, ledger: sim.latestLedger };
}

const address = (a: string) => new Address(a).toScVal();

const at = (m: Map<number, bigint> | Record<number, bigint>, id: number) => BigInt((m instanceof Map ? m.get(id) : m[id]) ?? 0);

/** What one share of savings and one share of a loan are worth in lumens right now. */
async function blendRates() {
  const { b_rate, d_rate } = (await read(config.blendPool, "get_reserve", [address(config.lumens)])).value.data;
  return { save: BigInt(b_rate), owe: BigInt(d_rate) };
}
async function inBlend(wallet: string) {
  const { value: { keep, debt }, ledger } = await read(config.blendReader, "look", [address(config.blendPool), address(wallet)]);
  const [shares, loan] = [at(keep, COLLATERAL), at(debt, LOAN)];
  if (!shares && !loan) return { shares, worth: 0n, loan, owed: 0n, ledger };
  const rates = await blendRates();
  // Blend rounds a debt up, so we do too.
  return { shares, worth: (shares * rates.save) / RATE, loan, owed: up(loan * rates.owe, RATE), ledger };
}
/** What a wallet has and owes in Blend, from a Stellar server that has already seen this ledger. */
export async function blendSince(wallet: string, ledger: number) {
  const found = await patiently(async () => { const b = await inBlend(wallet); return b.ledger < ledger ? null : b; });
  if (!found) throw new Error("Stellar did not say what is owed now.");
  return found;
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
/** `n` of a coin may leave, or at least `n` must come in. */
const out = (coin: string, had: bigint, n: bigint) => [mostOut(coin, n), keepAtLeast(coin, had - n)];
const into = (coin: string, had: bigint, n: bigint) => [mostOut(coin, 0n), keepAtLeast(coin, had + n)];

export const paymentEnding = (step: Step, expected: bigint, now: Money) =>
  ending(fresh(now), ...out(config.coin, now.inHand, expected), pays(payee(step), config.coin, expected));

export const savingEnding = (n: bigint, now: Money) =>
  ending(fresh(now), ...out(config.coin, now.inHand, n), savingsAtLeast(config.savings, now.saved + n));

export const swapStep = (n: bigint): Step => ({ to: config.swap, f: "swap", args: [{ address: "WALLET" }, { i128: String(n) }] });
/** Lumens for one dollar, as this shop says it. */
export const marketPrice = async (at: string = config.swap) => BigInt((await read(at, "price", [])).value);
/** Prices move. The owner is promised 99 percent of what the price gives right now. */
export async function swapEnding(n: bigint, now: Money, at: string = config.swap): Promise<Ending> {
  const [price, left] = await Promise.all([marketPrice(at), read(config.lumens, "balance", [address(at)])]);
  const least = ((n * price) / 10_000_000n) * 99n / 100n;
  if (BigInt(left.value) < least) throw new Error(`This demo swap has only ${about(BigInt(left.value))} lumens left. Try a smaller amount.`);
  // Seven decimals are hard to listen to. In a bigger swap the owner hears two, rounded down.
  const total = now.lumens + least;
  const said = least < 100_000_000n ? total : total - (total % 100_000n);
  return ending(fresh(now), ...out(config.coin, now.inHand, n), mostOut(config.lumens, 0n), keepAtLeast(config.lumens, said));
}

export const blendStep = (wallet: string, what: Ask, n: bigint): Step => ({ to: config.blendPool, f: "submit", args: blendArgs(wallet, [what, n]).map((raw) => ({ raw })) });
const NO_BLEND = "Blend could not be read. Nothing was sent. Try again in a moment.";
/** Blend counts shares. Both ways the owner is promised at least 99 percent of today's rate. */
export async function blendEnding(what: "save" | "take", n: bigint, now: Money): Promise<Ending> {
  if (!now.blend) throw new Error(NO_BLEND);
  const [shares, had] = [(n * RATE) / (await blendRates()).save, now.blend.shares];
  if (what === "save") return ending(fresh(now), ...out(config.lumens, now.lumens, n), savingsAtLeast(config.blendPool, had + shares * 99n / 100n, { id: COLLATERAL }));
  const gone = shares * 101n / 100n + 1n < had ? shares * 101n / 100n + 1n : had;
  return ending(fresh(now), ...into(config.lumens, now.lumens, n * 99n / 100n), savingsAtLeast(config.blendPool, had - gone, { id: COLLATERAL, fallBy: gone }));
}

/** What closes the whole loan. It grows every moment, so VOW sends a thousandth and up to a cent more, and Blend gives the rest back. */
export function toClose({ blend }: Money): bigint {
  if (!blend) throw new Error(NO_BLEND);
  if (!blend.owed) throw new Error("You owe nothing to Blend.");
  return ((blend.owed * 1001n / 1000n) / 100_000n + 1n) * 100_000n;
}
/** `closes`: nothing at all may be left of the loan. Without it, this is only a spending limit. */
export const repayEnding = (n: bigint, now: Money, closes: boolean) =>
  ending(fresh(now), ...out(config.lumens, now.lumens, n), ...(closes ? [closeDebt(config.blendPool, LOAN)] : []));
export const closeEnding = (now: Money) => repayEnding(toClose(now), now, true);
/** Borrowing, or paying back a part. */
export async function loanEnding(what: "borrow" | "repay", n: bigint, now: Money): Promise<Ending> {
  if (!now.blend) throw new Error(NO_BLEND);
  const [{ owe }, had] = [await blendRates(), now.blend.loan];
  const more = up(n * RATE, owe);
  if (what === "borrow") return ending(fresh(now), ...into(config.lumens, now.lumens, n), debtAtMost(config.blendPool, had + more, { id: LOAN, riseBy: more }));
  return ending(fresh(now), ...out(config.lumens, now.lumens, n), debtAtMost(config.blendPool, had - ((n * RATE) / owe) * 999n / 1000n, { id: LOAN }));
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
  /** The names in it, from the wallet contract. */
  names: Map<string, string>;
  /** What the practice run showed. "blocked": it fails whatever the ending says. Without a `reason`, the other app failed and not the wallet. */
  practice: "same" | "different" | "blocked";
  reason?: number;
  /** What it did in the practice run that the ending does not allow, in plain words. */
  tried?: string;
  /** The price check beside a swap is part of what is approved. */
  priced: boolean;
  /** The ending says that a loan is gone completely. */
  closes: boolean;
  /** If the practice run was refused at once: Stellar's own list of what happened in it. */
  events?: xdr.DiagnosticEvent[];
  /** The approved payment number and time limit. */
  id: Uint8Array;
  until: bigint;
  /** On this page's own clock. After this the wallet would say it is too late. */
  staleAt: number;
  payload?: Uint8Array<ArrayBuffer>;
  /** The same approval, still without a signature. Our server reads it before a demo wallet signs. */
  unsigned?: string;
  finish?: (answer: Answer, partner: boolean, pass: string) => Promise<string>;
}

/** The ending says that nothing at all may be left of a loan. */
const closing = (end: Ending) => end.lines.some((l) => l.debt && l.amount === 0n);

/** Read from the call itself and the permissions that the practice run needed, never from the shop's own words. */
function triedTo(steps: Step[], may: May[], end: Ending, wallet: string, owes: bigint): string {
  const own = steps.map((step) => ({ contract: step.to, fn_name: step.f, args: step.args.map((a) => toVal(a, wallet)) }));
  const calls = [...own, ...may.map((m) => m.values[0]!.context)].map(({ contract, fn_name, args }) => ({ contract, fn_name, args: args.map((a) => scValToNative(a) as unknown) }));
  const sum = (f: string, at: string) => calls.filter((c) => c.contract === at && c.fn_name === f && c.args[0] === wallet).reduce((n, c) => n + (c.args[2] as bigint), 0n);
  const [taken, most] = [sum("transfer", config.coin), end.coins.find(([c]) => c === config.coin)?.[1].most_out ?? 0n];
  const [saved, borrowed] = [sum("withdraw", config.savings), sum("borrow", config.savings)];
  const stranger = calls.some((c) => c.contract === config.coin && c.fn_name === "transfer" && !steps.some((s) => s.to === c.args[1]) && !end.gets.some((g) => g.who === c.args[1]));
  return [
    ...(taken > most ? [`take ${amount(taken)} dollars, not ${amount(most)}`] : []),
    ...(taken <= most && stranger ? ["send your money to somebody else"] : []),
    ...(saved ? [`take ${amount(saved)} dollars out of your savings`] : []),
    ...(borrowed ? [`borrow ${amount(borrowed)} dollars in your name`] : []),
    ...(owes && closing(end) ? ["leave a part of your loan open"] : []),
  ].join(" and ") || (steps.some(isSwap) ? "give you less than the ending promises" : "do something the ending does not allow");
}

/** The rule that stopped a practice run. An app can fail with the same number, and that is not a rule of the wallet. */
const reasonIn = ({ events }: rpc.Api.SimulateTransactionErrorResponse, wallet: string) => replay(events, wallet, false).refused;
const codeIn = (error: string) => Number(/Error\(Contract, #(7\d\d)\)/.exec(error)?.[1]) || undefined;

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
  return new Map(found);
}

const DISAGREE = "The page and the wallet contract disagree about the sentence. Do not approve.";

async function sendCall(wallet: string, pass: string, f: string, args: xdr.ScVal[], data: xdr.SorobanTransactionData, entry?: xdr.SorobanAuthorizationEntry) {
  const { hash } = await payer("send", { wallet, pass, f, args: args.map((a) => a.toXdr("base64")), auth: entry?.toXdr("base64"), data: data.toXdr("base64") });
  return hash!;
}

const field = (v: xdr.ScVal, name: string) => (v.value as xdr.ScMapEntry[]).find((m) => scValToNative(m.key) === name)!.val;
const CHANGED = "Your partner's request is not what this phone finds now. Do not approve. Ask them to start again.";
const sameAs = (first: Half, args: xdr.ScVal[]) => first.args.length === args.length && args.every((a, i) => a.toXdr("base64") === first.args[i]);

/** Sized from the practice run that worked, plus room for the passkey check and for reading the payees. */
async function roomToRefuse(end: Ending, used: rpc.Api.SimulateTransactionSuccessResponse, own: SorobanDataBuilder[], owners: number, first?: Half) {
  const reads = await Promise.all(end.gets.map((g) => read(g.coin, "balance", [address(g.who)])));
  const builder = new SorobanDataBuilder(first ? xdr.SorobanTransactionData.fromXdr(first.data, "base64") : used.transactionData.build());
  const seen = new Set<string>();
  const once = (keys: xdr.LedgerKey[]) => keys.filter((k) => !seen.has(k.toXdr("base64")) && seen.add(k.toXdr("base64")));
  // What one step writes must stay writable, or Stellar stops the payment before the wallet can refuse it.
  const write = once([builder, ...own].flatMap((d) => d.getReadWrite()));
  builder.setFootprint(once([builder, ...own, ...reads.map((r) => r.keys)].flatMap((d) => d.getReadOnly())), write);
  const r = builder.build().resources;
  builder.setResources(r.instructions + 15_000_000 * owners, r.diskReadBytes + 2_000, r.writeBytes + 1_000);
  builder.setResourceFee(BigInt(used.minResourceFee) * 2n + 200_000n);
  return builder.build();
}

/** The other owner's request, taken apart and checked from the start as if it were our own. */
export async function planTogether(wallet: string, first: Half): Promise<Plan> {
  const [steps, end] = first.args.map((a) => xdr.ScVal.fromXdr(a, "base64"));
  const [step, check, more] = steps!.value as xdr.ScVal[];
  if (!step || more || !end) throw new Error(CHANGED);
  const ending: Ending = {
    ...(scValToNative(end) as Ending),
    coins: (field(end, "coins").value as xdr.ScMapEntry[]).map(({ key, val }) => [scValToNative(key), scValToNative(val)]),
  };
  const asked: Step = { to: scValToNative(field(step, "to")), f: scValToNative(field(step, "f")), args: (field(step, "args").value as xdr.ScVal[]).map((raw) => ({ raw })) };
  // This phone works out the price check by itself. If the first phone left it out or changed it, the two do not match.
  if (Boolean(check) !== isSwap(asked)) throw new Error(CHANGED);
  return plan(wallet, asked, ending, { first });
}

interface More {
  /** In a shared wallet: what the other owner approved. */
  first?: Half;
  /** Only for the demo wallets: an honest payment of the same kind. If the practice run is refused at
   * once, Stellar does not say how big the transaction is. This payment says it, so that the refusal
   * can happen on the ledger too. */
  like?: Step;
  /** Only for "Be the thief": what the visitor hides behind the honest step. */
  hidden?: Step[];
}

export async function plan(wallet: string, step: Step, end: Ending, { first, like, hidden = [] }: More = {}): Promise<Plan> {
  const priced = isSwap(step);
  const [owners, had] = await Promise.all([ownersOf(wallet), priced ? read(config.lumens, "balance", [address(wallet)]) : null]);
  const steps = had ? [step, checkStep(end, BigInt(had.value))] : [step, ...hidden];
  const call = (s: Step, may: May[] = []) => ({ to: s.to, f: s.f, args: s.args.map((a) => toVal(a, wallet)), may });
  // `may`: the permissions of each step. The price check needs none.
  const args = (e: Ending, may: May[][]) => spec.funcArgsToScVals("run", { steps: steps.map((s, i) => call(s, may[i])), end: e });
  /** Each step by itself, to learn what it needs. Nothing, if one of them does not even work alone. */
  const alone = async (these: Step[]) => {
    const sims = await Promise.all(these.map((s) => simulate(s.to, s.f, call(s).args)));
    return sims.every((s) => rpc.Api.isSimulationSuccess(s)) ? sims.map((s) => ({ needs: permissions(s.result!.auth[0]!.rootInvocation.subInvocations), data: s.transactionData })) : undefined;
  };
  // In a shared wallet the first owner decides sooner, so that time is left for the second.
  const fixed = { owners, priced, closes: closing(end), id: end.id, until: end.until, staleAt: performance.now() + (owners.length > 1 ? 100_000 : 200_000), names: new Map<string, string>() };

  // 1. The sentence, from the contract and from our own writer.
  const strict = args(end, []);
  const [said, book] = await Promise.all([read(wallet, "say", [strict[1]!]), namesOf([...end.coins.map((c) => c[0]), ...end.gets.flatMap((g) => [g.who, g.coin]), ...end.lines.map((l) => l.app)], wallet)]);
  const ours = sentence(end, (a) => book.get(a)!);
  if (said.value !== ours) throw new Error(DISAGREE);
  fixed.names = book;

  // 2. A practice run that allows everything, only to learn what the call needs. It is never signed or sent.
  const open: Ending = {
    ...end,
    coins: end.coins.map(([c]) => [c, { least: 0n, most_out: MOST }]), gets: [],
    lines: [{ app: config.savings, id: 0, debt: false, amount: 0n, by: MOST }, { app: config.savings, id: 0, debt: true, amount: MOST, by: MOST },
      ...end.lines.filter((l) => l.app !== config.savings).map((l) => ({ ...l, amount: l.debt ? MOST : 0n, by: MOST }))],
  };
  const apart = hidden.length ? await alone(steps) : undefined;
  const look = await simulate(wallet, "run", args(open, apart?.map((s) => s.needs) ?? []));
  if (!rpc.Api.isSimulationSuccess(look)) {
    const blocked: Plan = { sentence: ours, practice: "blocked", reason: reasonIn(look, wallet), events: look.events, ...fixed };
    if (!like) return blocked;
    // A hidden step that does not even work alone is not worth sending.
    const [own, twin] = await Promise.all([hidden.length ? apart : alone([step]), alone([like])]);
    if (!own || !twin) return blocked;
    const honest = await simulate(wallet, "run", spec.funcArgsToScVals("run", { steps: [call(like, twin[0]!.needs), ...(priced ? [call({ to: config.fairPrice, f: "check", args: [{ i128: "1" }, { i128: "1000000000" }] })] : [])], end: open }));
    if (!rpc.Api.isSimulationSuccess(honest)) return blocked;
    const signedArgs = args(end, own.map((s) => s.needs));
    const { payload, unsigned, sign } = await approvable(wallet, "run", signedArgs, honest);
    return { ...blocked, payload, unsigned, finish: async (answer, partner, pass) => sendCall(wallet, pass, "run", signedArgs, await roomToRefuse(end, honest, own.map((s) => s.data), owners.length), sign(answer, partner)) };
  }
  const may = apart?.map((s) => s.needs) ?? [permissions(look.result!.auth[0]!.rootInvocation.subInvocations)];
  const signedArgs = args(end, may);
  if (first && !sameAs(first, signedArgs)) throw new Error(CHANGED);

  // 3. The practice run of the real thing.
  const [sized, real] = await Promise.all([simulate(wallet, "run", args(open, may)), simulate(wallet, "run", signedArgs)]);
  if (!rpc.Api.isSimulationSuccess(sized)) return { sentence: ours, practice: "blocked", reason: reasonIn(sized, wallet), ...fixed };
  const same = rpc.Api.isSimulationSuccess(real);
  const used = same ? real : sized;
  const { payload, unsigned, sign, half, left } = await approvable(wallet, "run", signedArgs, used, first);
  if (first) fixed.staleAt = performance.now() + left;

  const finish = async (answer: Answer, partner: boolean, pass: string) => {
    const entry = sign(answer, partner);
    const checked = await simulate(wallet, "run", signedArgs, [entry]);
    let data: xdr.SorobanTransactionData;
    if (rpc.Api.isSimulationSuccess(checked)) {
      data = checked.transactionData.build();
    } else {
      // Refused in practice. Sent all the same, so that the wallet contract refuses it on the ledger.
      // The first owner's numbers belong to the payment number and mark that both approved.
      data = await roomToRefuse(end, used, [], owners.length, first);
    }
    return sendCall(wallet, pass, "run", signedArgs, data, entry);
  };
  const no = same ? undefined : (real as rpc.Api.SimulateTransactionErrorResponse);
  return { sentence: ours, practice: same ? "same" : "different", reason: no && reasonIn(no, wallet), tried: no && triedTo(steps, may.flat(), end, wallet, replay(no.events, wallet, false).owes), ...fixed, payload, unsigned, finish, half: owners.length > 1 && !first ? half : undefined };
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

// ----- "Same scam. Two wallets." -----

export interface Pair { id: string; ordinary: string; vow: string; pass: string }
/** Waits if none is ready. `tell` hears how far our server really is. */
async function take<T>(what: "pair" | "loan", tell: (done: number, of: number) => void, wanted: () => boolean): Promise<T> {
  let lost = 0;
  for (const end = performance.now() + 120_000; wanted(); await new Promise((r) => setTimeout(r, 3_000))) {
    let quick = true;
    try {
      const { ready, making, done, of } = (await payer("progress", { what })) as unknown as { ready: number; making: boolean; done: number; of: number };
      quick = ready > 0;
      if (ready || !making || performance.now() > end) return (await payer(what, {})) as T;
      lost = 0;
      tell(done, of);
    } catch (error) {
      // One lost answer is no reason to give up, and neither is somebody who was quicker.
      if (++lost === 3 || !quick) throw error;
    }
  }
  throw new Error("You stopped watching. Nothing was sent.");
}
export const takePair = (tell: (done: number, of: number) => void, wanted: () => boolean) => take<Pair>("pair", tell, wanted);
/** A demo wallet of ours that owes 100 lumens to Blend. */
export const takeLoan = (tell: (done: number, of: number) => void, wanted: () => boolean) => take<Omit<Pair, "ordinary">>("loan", tell, wanted);

/** The VOW wallet's SIMULATED finger answers for this approval, if our server finds it on its list.
 * With a `scam`, the ordinary wallet sends its payment too. */
export async function robPair(id: string, what: { scam: string } | { hidden: Hidden[] }, approval: string): Promise<{ hash: string; answer: Answer }> {
  const reply = await payer("rob", { id, ...what, approval });
  return { hash: reply.hash!, answer: answerIn(reply) };
}
/** The same for a wallet with a loan: our server's SIMULATED finger only pays back what was borrowed. */
export const payBack = async (id: string, approval: string) => answerIn(await payer("repay", { id, approval }));
function answerIn(reply: Record<string, string>): Answer {
  const field = (name: keyof Answer) => Uint8Array.from(atob(reply[name]!), (c) => c.charCodeAt(0));
  return { authenticator_data: field("authenticator_data"), client_data: field("client_data"), signature: field("signature") };
}

/** What Stellar recorded about one transaction. Null: no answer within 30 seconds. */
export const record = (hash: string) => patiently(async () => {
  const found = await server.getTransaction(hash);
  if (found.status === "NOT_FOUND") return null;
  return { ok: found.status === "SUCCESS", ledger: found.ledger, events: found.diagnosticEventsXdr ?? [] };
});

/** Dollars in hand, in Demo Savings and owed there, from a Stellar server that has already seen this ledger.
 * One that is behind would show the money from before, as if nothing had happened. */
export async function dollars(who: string, ledger = 0): Promise<{ inHand: bigint; saved: bigint; owed: bigint }> {
  const found = await patiently(async () => {
    const [coin, position] = await Promise.all([
      read(config.coin, "balance", [address(who)]),
      read(config.savings, "look", [address(config.savings), address(who)]),
    ]);
    return Math.min(coin.ledger, position.ledger) < ledger ? null : { inHand: BigInt(coin.value), saved: at(position.value.keep, 0), owed: at(position.value.debt, 0) };
  });
  if (!found) throw new Error("Stellar could not be reached to read the balances.");
  return found;
}

const PAGE = 1000;
/** Every known coin that moved in or out of this wallet, as far back as Stellar's free server remembers: about 7 days. */
export async function readRecords(wallet: string, coins: string[], tell: (done: number, of: number) => void): Promise<Records> {
  const [health, ...balances] = await Promise.all([reach(() => server.getHealth()), ...coins.map((c) => read(c, "balance", [address(wallet)]))]);
  // What the wallet has, and how far Stellar was when it said so. Newer records do not count.
  const last = Math.max(...balances.map((b) => b.ledger));
  const word = (w: string) => nativeToScVal(w, { type: "symbol" }).toXdr("base64");
  const me = address(wallet).toXdr("base64");
  const topics = [[word("transfer"), me, "**"], [word("transfer"), "*", me, "**"], ...["mint", "burn", "clawback"].map((w) => [word(w), me, "**"])];
  const filters: rpc.Api.EventFilter[] = [];
  for (let i = 0; i < coins.length; i += 5) filters.push({ type: "contract", contractIds: coins.slice(i, i + 5), topics });
  // Blend writes loans down by itself. The coins alone look the same as savings.
  filters.push({ type: "contract", contractIds: [config.blendPool], topics: ["borrow", "repay"].map((w) => [word(w), "*", me]) });
  let oldest = 0;
  const { found, all } = await collect(async (from, end) => {
    const page = await again(() => server.getEvents(typeof from === "string" ? { filters, cursor: from, limit: PAGE } : { filters, startLedger: from, endLedger: end, limit: PAGE }));
    oldest = Math.max(oldest, Number(page.oldestLedgerCloseTime));
    return {
      cursor: page.cursor, full: page.events.length === PAGE,
      events: page.events.map((e) => {
        const value = scValToNative(e.value);
        // A coin that knows about sub-accounts puts the amount in a small table, and Blend in a list.
        return { id: e.id, tx: e.txHash, at: Date.parse(e.ledgerClosedAt), coin: e.contractId!.contractId(), topics: e.topic.map((t) => String(scValToNative(t))), amount: BigInt(typeof value === "bigint" ? value : value.amount ?? value[0]) };
      }),
    };
  // The oldest ledgers are being forgotten while this reads.
  }, health.oldestLedger + 20, last, tell);
  const moves = movesOf(found, wallet);
  const have = new Map(coins.map((c, i) => [c, BigInt(balances[i]!.value)]));
  // Each balance was read at its own moment, so it is compared with the records up to that moment.
  const whole = all && coins.every((c, i) => addsUp(moves.filter((m) => ledgerOf(m.id) <= balances[i]!.ledger), new Map([[c, have.get(c)!]])));
  // An hour is far more than those 20 ledgers take.
  return { moves, loans: loansOf(found), have, whole, since: oldest * 1000 + 3_600_000 };
}
export const knownIn = (book: Book): Known => ({ names: new Map([...book.people, ...book.apps]), coins: book.coins, savings: book.savings });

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
  /** Coins the wallet knows, with their decimals, and the apps where it watches savings. */
  coins: Map<string, number>;
  savings: Set<string>;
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
  const [coins, savings] = [new Map<string, number>(), new Set<string>()];
  const one = new Map<string, xdr.ScVal>();
  for (const [[kind, who], val] of storage) {
    if (kind === "Name") names.push([who!, String(scValToNative(val))]);
    else if (kind === "App") {
      isApp.add(who!);
      const app = scValToNative(val);
      if (app.coin) coins.set(who!, Number(app.decimals));
      else if (app.reader.length) savings.add(who!);
    }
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
    coins, savings, waiting,
    helper: String(setup.recovery),
    recovery: recovery && { lost: recovery.lost ? base64(recovery.lost) : "", key: base64(recovery.key), ready: Number(recovery.ready) },
    changeWait: Number(setup.change_wait), recoveryWait: Number(setup.recovery_wait), ledgerTime: Number(ledger.closeTime),
  };
}

/** Apps this page knows how to describe. The wallet reads their code fingerprints itself. */
export const KNOWN: NewApp[] = [
  { at: config.lumens, name: "lumens", can: ["transfer"], coin: true, decimals: 7 },
  { at: config.swap, name: "Demo Swap", can: ["swap"], coin: false, decimals: 7 },
  { at: config.fairPrice, name: "Fair Price", can: ["check"], coin: false, decimals: 7 },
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
const refusal = (error: string) => new Error(REFUSED[codeIn(error) ?? 0] ?? "The wallet did not accept this in the practice run. Nothing was sent.");

/** The sentence for a change, from the contract, checked against our own writer. */
export async function sayChange(wallet: string, change: Change): Promise<string> {
  const sim = await simulate(wallet, "say_change", spec.funcArgsToScVals("say_change", { change }));
  if (!rpc.Api.isSimulationSuccess(sim)) throw refusal(sim.error);
  const v = change.values[0];
  const about = typeof v === "string" ? [v] : "who" in v ? [v.who] : [v.at, ...(v.reader ? [v.reader] : [])];
  const [book, codes] = await Promise.all([namesOf(about, wallet), Promise.all(about.map(codeOf))]);
  const said = String(scValToNative(sim.result!.retval));
  if (said !== changeSentence(change, (a) => book.get(a)!, (a) => codes[about.indexOf(a)]!)) throw new Error(DISAGREE);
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
