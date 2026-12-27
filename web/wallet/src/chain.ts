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
export interface Money { inHand: bigint; saved: bigint; owed: bigint; rules: number }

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
  const [coin, position, rules] = await Promise.all([
    read(config.coin, "balance", [address(wallet)]),
    read(config.savings, "look", [address(config.savings), address(wallet)]),
    read(wallet, "rules", []),
  ]);
  const first = (m: Map<number, bigint> | Record<string, bigint>) => BigInt((m instanceof Map ? m.get(0) : m[0]) ?? 0);
  return { inHand: BigInt(coin.value), saved: first(position.value.keep), owed: first(position.value.debt), rules: Number(rules.value) };
}

/** The payee, worked out from the call itself: the person in a transfer, else the app that is called. */
function payee(step: Step): string {
  const to = step.args[1];
  return step.to === config.coin && step.f === "transfer" && to && "address" in to ? to.address : step.to;
}

/** What every ending has: a new payment number, today's rules and a time limit under five minutes. */
const fresh = (now: Money) => ({
  id: crypto.getRandomValues(new Uint8Array(32)),
  rules: now.rules,
  until: BigInt(Math.floor(Date.now() / 1000) + 280),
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
  /** What the practice run showed. "blocked": the wallet refuses this whatever the ending says. */
  practice: "same" | "different" | "blocked";
  reason?: number;
  /** After this the wallet would say it is too late. */
  staleAt: number;
  payload?: Uint8Array<ArrayBuffer>;
  finish?: (answer: Answer) => Promise<string>;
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
    const code = (hash.slice(0, 8).reduce((n, b) => n * 256n + BigInt(b), 0n) % 10n ** 12n).toString().padStart(12, "0");
    return [a, `SOMEBODY NEW, code ${code.match(/.{4}/g)!.join(" ")}`];
  }));
  return new Map(found);
}

export async function plan(wallet: string, step: Step, end: Ending): Promise<Plan> {
  const call = { to: step.to, f: step.f, args: step.args.map((a) => toVal(a, wallet)) };
  const args = (e: Ending, may: May[]) => spec.funcArgsToScVals("run", { steps: [{ ...call, may }], end: e });
  const staleAt = Number(end.until) * 1000 - 60_000;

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
  if (!rpc.Api.isSimulationSuccess(look)) return { sentence: ours, practice: "blocked", reason: reasonIn(look.error), staleAt };
  const may = permissions(look.result!.auth[0]!.rootInvocation.subInvocations);
  const signedArgs = args(end, may);

  // 3. The practice run of the real thing.
  const [sized, real] = await Promise.all([simulate(wallet, "run", args(open, may)), simulate(wallet, "run", signedArgs)]);
  if (!rpc.Api.isSimulationSuccess(sized)) return { sentence: ours, practice: "blocked", reason: reasonIn(sized.error), staleAt };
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

  const finish = async (answer: Answer) => {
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
      wallet, f: "run", args: signedArgs.map((a) => a.toXdr("base64")), auth: entry.toXdr("base64"), data: data.toXdr("base64"),
    });
    return hash;
  };
  return { sentence: ours, practice: same ? "same" : "different", reason: same ? undefined : reasonIn((real as rpc.Api.SimulateTransactionErrorResponse).error), staleAt, payload, finish };
}

async function payer(path: string, body: object): Promise<Record<string, string> & { hash: string }> {
  const response = await fetch(`/api/${path}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const reply = await response.json().catch(() => ({ error: "The fee payer did not answer" }));
  if (!response.ok) throw new Error(reply.error);
  return reply;
}

export const createWallet = (key: Uint8Array) => payer("create", { key: btoa(String.fromCharCode(...key)) });

export async function outcome(hash: string): Promise<"paid" | "stopped" | "unknown"> {
  for (let i = 0; i < 40; i++) {
    const found = await server.getTransaction(hash).catch(() => null);
    if (found?.status === "SUCCESS") return "paid";
    if (found?.status === "FAILED") return "stopped";
    await new Promise((r) => setTimeout(r, 1000));
  }
  return "unknown";
}
