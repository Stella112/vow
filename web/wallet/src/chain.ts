// Talks to Stellar testnet. A dry run ("practice run") is only a guess: the contract is the proof.
import {
  Account, Address, Operation, SorobanDataBuilder, StrKey, TransactionBuilder,
  buildAuthorizationEntryPreimage, contract, nativeToScVal, rpc, scValToNative, xdr,
} from "@stellar/stellar-sdk";
import config from "../../../shared/config.json";
import type { Answer } from "./passkey.ts";
import { sentence, type Ending } from "./words.ts";

export { config };
const server = new rpc.Server(config.rpc);
const spec = new contract.Spec(config.walletSpec);
const MOST = 2n ** 127n - 1n;

type Arg = { address: string } | { i128: string } | { u32: number };
/** What a shop may send: one call, nothing else. No sentence, no ending, no permissions. */
export interface Step { to: string; f: string; args: Arg[] }
type May = { tag: "Contract"; values: [{ context: { contract: string; fn_name: string; args: xdr.ScVal[] }; sub_invocations: May[] }] };
export interface Money { inHand: bigint; saved: bigint; owed: bigint; rules: number; ledgerTime: number }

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
  "address" in a ? new Address(a.address === "WALLET" ? wallet : a.address).toScVal()
  : "i128" in a ? nativeToScVal(BigInt(a.i128), { type: "i128" })
  : nativeToScVal(a.u32, { type: "u32" });

function simulate(at: string, f: string, args: xdr.ScVal[], auth?: xdr.SorobanAuthorizationEntry[]) {
  const tx = new TransactionBuilder(new Account(config.payer, "0"), { fee: "100", networkPassphrase: config.passphrase })
    .addOperation(Operation.invokeContractFunction({ contract: at, function: f, args, auth }))
    .setTimeout(300).build();
  return server.simulateTransaction(tx);
}

async function read(at: string, f: string, args: xdr.ScVal[]) {
  const sim = await simulate(at, f, args);
  if (!rpc.Api.isSimulationSuccess(sim) || !sim.result) throw new Error("Stellar could not be read");
  return { value: scValToNative(sim.result.retval), keys: sim.transactionData };
}

const address = (a: string) => new Address(a).toScVal();

export async function money(wallet: string): Promise<Money> {
  const [coin, position, rules, ledger] = await Promise.all([
    read(config.coin, "balance", [address(wallet)]),
    read(config.savings, "look", [address(config.savings), address(wallet)]),
    read(wallet, "rules", []),
    server.getLatestLedger(),
  ]);
  const first = (m: Map<number, bigint> | Record<string, bigint>) => BigInt((m instanceof Map ? m.get(0) : m[0]) ?? 0);
  return { inHand: BigInt(coin.value), saved: first(position.value.keep), owed: first(position.value.debt), rules: Number(rules.value), ledgerTime: Number(ledger.closeTime) };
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

export interface Plan {
  sentence: string;
  /** What the practice run showed. "blocked": it fails whatever the ending says. Without a `reason`, the other app failed and not the wallet. */
  practice: "same" | "different" | "blocked";
  reason?: number;
  /** The approved payment number and time limit. */
  id: Uint8Array;
  until: bigint;
  /** On this page's own clock. After this the wallet would say it is too late. */
  staleAt: number;
  payload?: Uint8Array<ArrayBuffer>;
  finish?: (answer: Answer, pass: string) => Promise<string>;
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

async function names(end: Ending, wallet: string) {
  const all = [...new Set([...end.coins.map((c) => c[0]), ...end.gets.flatMap((g) => [g.who, g.coin]), ...end.lines.map((l) => l.app)])];
  const found = await Promise.all(all.map(async (a): Promise<[string, string]> => {
    const known = (await read(wallet, "name", [address(a)])).value as string | null | undefined;
    if (known) return [a, known];
    const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", new Uint8Array(address(a).toXdr())));
    const code = (hash.slice(0, 16).reduce((n, b) => n * 256n + BigInt(b), 0n) % 10n ** 20n).toString().padStart(20, "0");
    return [a, `SOMEBODY NEW, code ${code.match(/.{4}/g)!.join(" ")}`];
  }));
  return new Map(found);
}

export async function plan(wallet: string, step: Step, end: Ending): Promise<Plan> {
  const call = { to: step.to, f: step.f, args: step.args.map((a) => toVal(a, wallet)) };
  const args = (e: Ending, may: May[]) => spec.funcArgsToScVals("run", { steps: [{ ...call, may }], end: e });
  const fixed = { id: end.id, until: end.until, staleAt: performance.now() + 200_000 };

  // 1. The sentence, from the contract and from our own writer.
  const strict = args(end, []);
  const [said, book] = await Promise.all([read(wallet, "say", [strict[1]!]), names(end, wallet)]);
  const ours = sentence(end, (a) => book.get(a)!);
  if (said.value !== ours) throw new Error("The page and the wallet contract disagree about the sentence. Do not pay.");

  // 2. A practice run that allows everything, only to learn what the call needs. It is never signed or sent.
  const open: Ending = {
    ...end,
    coins: [[config.coin, { least: 0n, most_out: MOST }]], gets: [],
    lines: [{ app: config.savings, id: 0, debt: false, amount: 0n, by: MOST }, { app: config.savings, id: 0, debt: true, amount: MOST, by: MOST }],
  };
  const look = await simulate(wallet, "run", args(open, []));
  if (!rpc.Api.isSimulationSuccess(look)) return { sentence: ours, practice: "blocked", reason: reasonIn(look.error), ...fixed };
  const may = permissions(look.result!.auth[0]!.rootInvocation.subInvocations);
  const signedArgs = args(end, may);

  // 3. The practice run of the real thing.
  const [sized, real] = await Promise.all([simulate(wallet, "run", args(open, may)), simulate(wallet, "run", signedArgs)]);
  if (!rpc.Api.isSimulationSuccess(sized)) return { sentence: ours, practice: "blocked", reason: reasonIn(sized.error), ...fixed };
  const same = rpc.Api.isSimulationSuccess(real);
  const used = same ? real : sized;
  const draft = used.result!.auth[0]!;
  if (draft.credentials.type !== "sorobanCredentialsAddressV2" || draft.rootInvocation.subInvocations.length) throw new Error("Unexpected approval from Stellar");
  const { address: who, nonce } = draft.credentials.addressV2;
  const until = used.latestLedger + 60;
  const approval = (signature: xdr.ScVal) => new xdr.SorobanAuthorizationEntry({
    credentials: xdr.SorobanCredentials.sorobanCredentialsAddressV2(new xdr.SorobanAddressCredentials({ address: who, nonce, signatureExpirationLedger: until, signature })),
    rootInvocation: new xdr.SorobanAuthorizedInvocation({
      function: xdr.SorobanAuthorizedFunction.sorobanAuthorizedFunctionTypeContractFn(new xdr.InvokeContractArgs({ contractAddress: who, functionName: "run", args: signedArgs })),
      subInvocations: [],
    }),
  });
  const preimage = buildAuthorizationEntryPreimage(approval(xdr.ScVal.scvVoid()), until, config.passphrase);
  const payload = new Uint8Array(await crypto.subtle.digest("SHA-256", new Uint8Array(preimage.toXdr())));

  const finish = async (answer: Answer, pass: string) => {
    const field: ["symbol", "bytes"] = ["symbol", "bytes"];
    const type = { authenticator_data: field, client_data: field, signature: field };
    const entry = approval(nativeToScVal(answer, { type }));
    const checked = await simulate(wallet, "run", signedArgs, [entry]);
    let data: xdr.SorobanTransactionData;
    if (rpc.Api.isSimulationSuccess(checked)) {
      data = checked.transactionData.build();
    } else {
      // Refused in practice. Sent all the same, so that the wallet contract refuses it on the ledger.
      // Sized from the practice run that worked, plus room for the passkey check and for reading the payees.
      const reads = await Promise.all(end.gets.map((g) => read(g.coin, "balance", [address(g.who)])));
      const builder = new SorobanDataBuilder(used.transactionData.build());
      const have = new Set([...builder.getReadOnly(), ...builder.getReadWrite()].map((k) => k.toXdr("base64")));
      const more = reads.flatMap((r) => r.keys.getReadOnly()).filter((k) => !have.has(k.toXdr("base64")) && have.add(k.toXdr("base64")));
      builder.appendFootprint(more, []);
      const r = builder.build().resources;
      builder.setResources(r.instructions + 15_000_000, r.diskReadBytes + 2_000, r.writeBytes + 1_000);
      builder.setResourceFee(BigInt(used.minResourceFee) * 2n + 200_000n);
      data = builder.build();
    }
    const { hash } = await payer("send", {
      wallet, pass, f: "run", args: signedArgs.map((a) => a.toXdr("base64")), auth: entry.toXdr("base64"), data: data.toXdr("base64"),
    });
    return hash!;
  };
  return { sentence: ours, practice: same ? "same" : "different", reason: same ? undefined : reasonIn((real as rpc.Api.SimulateTransactionErrorResponse).error), ...fixed, payload, finish };
}

/** The request may or may not have reached Stellar. */
export class Unsure extends Error {}

async function payer(path: string, body: object): Promise<Record<string, string>> {
  let response: Response;
  let reply: Record<string, string>;
  try {
    response = await fetch(`/api/${path}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    reply = await response.json();
  } catch {
    throw new Unsure("The fee payer did not answer. Check your connection.");
  }
  if (response.status >= 500) throw new Unsure(reply.error);
  if (!response.ok) throw new Error(reply.error);
  return reply;
}

export async function createWallet(key: Uint8Array): Promise<{ wallet: string; pass: string }> {
  const { wallet, pass, made, money } = await payer("create", { key: btoa(String.fromCharCode(...key)) });
  const ends = await Promise.all([settled(made!), settled(money!)]);
  if (!wallet || !pass || ends.some((ok) => !ok)) throw new Error("Stellar did not make the wallet. Try again.");
  return { wallet, pass };
}

/** Asks for up to 30 seconds. Null means there is no answer yet. */
async function patiently<T>(look: () => Promise<T | null>): Promise<T | null> {
  const end = performance.now() + 30_000;
  while (performance.now() < end) {
    const found = await look().catch(() => null);
    if (found !== null) return found;
    await new Promise((r) => setTimeout(r, 1000));
  }
  return null;
}

const settled = (hash: string) => patiently(async () => {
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
