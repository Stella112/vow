// The fee payer. With throwaway testnet keys it pays network fees, makes wallets, hands out test
// dollars and plays the recovery person (SIMULATED). It cannot approve or change a payment: the
// owner's signature covers every argument. Its recovery key can ask for a new owner key, which
// the owner's phone can stop during the wait.
import {
  Account, Address, BASE_FEE, Keypair, Operation, SorobanDataBuilder, StrKey, TransactionBuilder,
  contract, nativeToScVal, rpc, scValToNative, xdr,
} from "@stellar/stellar-sdk";
import { feeAccount } from "./accounts.ts";
import { again, inTime } from "../shared/again.ts";
import { instance, ownersIn } from "../shared/instance.ts";
import config from "../shared/config.json" with { type: "json" };

export interface Env {
  DEPLOYER_SECRET: string;
  ISSUER_SECRET: string;
  RECOVERY_SECRET: string;
  /** Only for tests: waits of seconds instead of days. The page always reads the real waits from the wallet. */
  VOW_WAIT_SECONDS?: string;
}

const SIGNED = ["run", "propose", "cancel", "stop_recovery"];
/** Signed by the trusted person's own key. The wallet contract checks that it is the right person. */
const HELPED = "ask_recovery";
const UNSIGNED = ["apply", "finish_recovery"];
const MOST_FEE = 30_000_000n; // 3 test XLM
const MOST_INSTRUCTIONS = 100_000_000;
const MOST_BODY = 60_000;
const START_MONEY = 5_000_000_000n; // 500 test dollars
const DAY = 86_400n;

const spec = new contract.Spec(config.walletSpec);
const server = new rpc.Server(config.rpc);

class Refused extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

function need(ok: unknown, message: string): asserts ok {
  if (!ok) throw new Refused(message);
}

// Kept in memory, so each running copy counts for itself. Enough for a demo, not for real use.
const visitors = new Map<string, number[]>();
const everybody = new Map<string, number[]>();
export function tooMany(who: string, most: number, now = Date.now(), seen = visitors): boolean {
  if (seen.size > 5_000) {
    for (const [key, times] of seen) if (now - times.at(-1)! >= 60_000) seen.delete(key);
  }
  const recent = (seen.get(who) ?? []).filter((t) => now - t < 60_000);
  if (recent.length >= most) return true;
  recent.push(now);
  seen.set(who, recent);
  return false;
}
/** Counted only for requests that are about to cost money, so rubbish cannot lock others out. */
function needRoom(what: string, most: number) {
  if (tooMany(what, most, Date.now(), everybody)) throw new Refused("Too many people at once. Wait a minute", 429);
}

/** `pass`: proves that this server made the wallet. A stranger's copy of our contract has none.
 * `recovery`: the code in the owner's recovery link. It names the owner's key too, so the link stops
 * working as soon as the wallet belongs to another key. */
export async function passFor(wallet: string, env: Env, what: "pass" | "recovery" | "ticket" = "pass", owner = ""): Promise<string> {
  const text = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", text.encode(env.DEPLOYER_SECRET), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mark = await crypto.subtle.sign("HMAC", key, text.encode(`VOW ${what} ${wallet} ${owner}`));
  return Array.from(new Uint8Array(mark), (b) => b.toString(16).padStart(2, "0")).join("");
}

// Other running copies start somewhere else.
let turn = Math.floor(Math.random() * 1000);

/** Any fault here may come after Stellar already has the transaction, so it is always a 502: "not sure". */
async function submit(env: Env, operation: xdr.Operation, options: { data?: xdr.SorobanTransactionData; signer?: Keypair } = {}) {
  try {
    return await trySubmit(env, operation, options);
  } catch (error) {
    // For the server's own log. It holds public transaction data only.
    console.error("submit failed:", error instanceof Error ? error.message : error);
    throw error instanceof Refused ? error : new Refused("Stellar did not answer", 502);
  }
}

async function trySubmit(env: Env, operation: xdr.Operation, { data, signer }: { data?: xdr.SorobanTransactionData; signer?: Keypair }) {
  for (let attempt = 1; ; attempt++) {
    const payer = await feeAccount(env.DEPLOYER_SECRET, turn++);
    const account = await again(() => server.getAccount(payer.publicKey()));
    const builder = new TransactionBuilder(account, {
      fee: String(Number(BASE_FEE) * 100),
      networkPassphrase: config.passphrase,
    }).addOperation(operation).setTimeout(90);
    if (data) builder.setSorobanData(data);
    const draft = builder.build();
    const tx = data ? draft : await again(() => server.prepareTransaction(draft));
    tx.sign(payer, ...(signer ? [signer] : []));
    let lost = false;
    const sent = await again(() => inTime(server.sendTransaction(tx), 10_000).catch((error) => { lost = true; throw error; })).catch(() => null);
    // After a lost answer Stellar may already have it, whatever it says now. Never make a second one:
    // the page looks up this one.
    if (lost) return Array.from(tx.hash(), (b) => b.toString(16).padStart(2, "0")).join("");
    if (!sent) throw new Refused("Stellar is too busy", 502);
    if (sent.status === "PENDING" || sent.status === "DUPLICATE") return sent.hash;
    // That account is busy with somebody else's transaction. This one was not taken, so try the next.
    const busy = sent.status === "TRY_AGAIN_LATER" || JSON.stringify(sent).includes("tx_bad_seq");
    if (!busy || attempt === 4) throw new Refused(`Stellar did not accept it: ${sent.status} ${sent.errorResult?.result.type ?? ""}`, 502);
  }
}

const bytes = (base64: string) => Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
const hexBytes = (hex: string) => Uint8Array.from(hex.match(/../g)!, (h) => parseInt(h, 16));

function passkey(key: unknown): Uint8Array {
  need(typeof key === "string" && key.length < 100, "Bad passkey");
  const raw = bytes(key);
  need(raw.length === 65 && raw[0] === 4, "Bad passkey");
  return raw;
}

/** Makes a wallet that belongs to this passkey and this site, with test money in it. */
async function create(body: Record<string, unknown>, origin: string, env: Env) {
  const owner = passkey(body.key);
  const partner = body.partner === undefined ? undefined : passkey(body.partner);
  need(!partner || (body.partner !== body.key && isMark(body.mark)), "Bad partner");
  const helper = body.recovery;
  need(helper === undefined || (typeof helper === "string" && StrKey.isValidEd25519PublicKey(helper) && helper !== config.payer), "Not a helper's address");
  needRoom("create", 20);
  // Stellar only checks signatures of accounts that exist. The test network gives new ones free test money.
  if (helper) await again(() => server.getAccount(helper).catch(() => server.fundAddress(helper))).catch(() => { throw new Refused("The helper's account could not be made. Try again", 502); });
  const seconds = Number(env.VOW_WAIT_SECONDS);
  const [change_wait, recovery_wait] = seconds > 0 ? [BigInt(seconds), BigInt(seconds)] : [DAY, 3n * DAY];
  const text = new TextEncoder();
  const site = new Uint8Array(await crypto.subtle.digest("SHA-256", text.encode(new URL(origin).hostname)));
  const app = (at: string, name: string, can: string[], coin: boolean, reader?: string) => ({ at, name, can, coin, decimals: 7, reader });
  const constructorArgs = spec.funcArgsToScVals("__constructor", {
    owner, partner,
    setup: { site, origin: text.encode(origin), recovery: helper ?? config.recovery, change_wait, recovery_wait },
    apps: [
      app(config.coin, "dollars", ["transfer"], true),
      app(config.savings, "Demo Savings", ["deposit", "withdraw", "borrow"], false, config.savings),
      app(config.lumens, "lumens", ["transfer"], true),
      app(config.swap, "Demo Swap", ["swap"], false),
      app(config.blendPool, "Blend", ["submit"], false, config.blendReader),
      app(config.honestShop, "Corner Shop", ["checkout"], false),
      app(config.scamShop, "Lucky Shop", ["checkout"], false),
      app(config.switchShop, "Changing Shop", ["checkout"], false),
    ],
    names: [],
  });
  // The demo switcher makes the wallet while the "Changing Shop" is honest, then changes that shop's code.
  const bytesVal = (b: Uint8Array) => nativeToScVal(b, { type: "bytes" });
  const operation = Operation.invokeContractFunction({
    contract: config.switcher,
    function: "open_wallet",
    args: [bytesVal(hexBytes(config.walletCode)), bytesVal(crypto.getRandomValues(new Uint8Array(32))), xdr.ScVal.scvVec(constructorArgs)],
  });
  const draft = new TransactionBuilder(new Account(config.payer, "0"), { fee: BASE_FEE, networkPassphrase: config.passphrase })
    .addOperation(operation).setTimeout(90).build();
  const practice = await again(() => server.simulateTransaction(draft));
  if (!rpc.Api.isSimulationSuccess(practice) || !practice.result) throw new Refused("The wallet could not be made", 502);
  const wallet: string = scValToNative(practice.result.retval);
  const issuer = Keypair.fromSecret(env.ISSUER_SECRET);
  const mint = Operation.invokeContractFunction({
    contract: config.coin,
    source: issuer.publicKey(),
    function: "mint",
    args: [new Address(wallet).toScVal(), nativeToScVal(START_MONEY, { type: "i128" })],
  });
  // The page waits for Stellar's answer to both.
  const [made, money] = await Promise.all([submit(env, operation), submit(env, mint, { signer: issuer })]);
  // The partner swaps this for a recovery link of their own. See `redeem`.
  const ticket = partner && await passFor(wallet, env, "ticket", `${body.partner} ${body.mark}`);
  return { wallet, ticket, pass: await passFor(wallet, env), code: helper ? undefined : await passFor(wallet, env, "recovery", String(body.key)), made, money };
}

/** SIMULATED recovery person: our own throwaway key asks for the new passkey for whoever has the
 * owner's recovery link. The wallet still waits, and the old phone can stop it. */
const isMark = (x: unknown): x is string => typeof x === "string" && /^[0-9a-f]{64}$/.test(x);

/** The second owner's recovery code. The first owner sees the ticket, but not the secret behind its mark. */
async function redeem(body: Record<string, unknown>, env: Env) {
  const { wallet, key, secret, ticket } = body;
  need(typeof wallet === "string" && StrKey.isValidContract(wallet) && isMark(secret) && isMark(ticket), "Bad ticket");
  passkey(key);
  const mark = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(secret))), (b) => b.toString(16).padStart(2, "0")).join("");
  need(ticket === (await passFor(wallet, env, "ticket", `${key} ${mark}`)), "Bad ticket");
  return { code: await passFor(wallet, env, "recovery", String(key)) };
}

/** Where one owner leaves a half-approved request for the other, for five minutes and in memory only.
 * It proves nothing: the other phone checks everything again, and so does the wallet contract. */
const mailbox = new Map<string, { text: string; at: number }>();
async function together(body: Record<string, unknown>, env: Env, now = Date.now()) {
  const { wallet, pass, put } = body;
  need(typeof wallet === "string" && pass === (await passFor(wallet, env)), "Not one of our wallets");
  for (const [who, { at }] of mailbox) if (now - at > 290_000) mailbox.delete(who);
  if (put !== undefined) {
    need(typeof put === "string" && put.length < 50_000, "Bad message");
    if (!mailbox.has(wallet) && mailbox.size >= 500) throw new Refused("Too many people at once. Wait a minute", 429);
    mailbox.set(wallet, { text: put, at: now });
  }
  return { text: mailbox.get(wallet)?.text ?? "" };
}

async function recover(body: Record<string, unknown>, env: Env) {
  const { wallet, code } = body;
  need(typeof wallet === "string" && StrKey.isValidContract(wallet), "Not a wallet");
  const key = passkey(body.key);
  need(typeof code === "string" && /^[0-9a-f]{64}$/.test(code), "This recovery link is not right");
  const owners = ownersIn((await again(() => instance(server, wallet))).storage);
  const codes = await Promise.all(owners.map((o) => passFor(wallet, env, "recovery", o)));
  const lost = owners[codes.indexOf(code)];
  need(lost, "This recovery link is not right");
  needRoom("recover", 20);
  const operation = Operation.invokeContractFunction({
    contract: wallet,
    source: config.recovery,
    function: "ask_recovery",
    args: [nativeToScVal(bytes(lost), { type: "bytes" }), nativeToScVal(key, { type: "bytes" })],
  });
  return { hash: await submit(env, operation, { signer: Keypair.fromSecret(env.RECOVERY_SECRET) }), pass: await passFor(wallet, env), code: await passFor(wallet, env, "recovery", String(body.key)) };
}

/** Sends one call to one of our wallets. The approval must be the wallet's own, for exactly this call. */
async function send(body: Record<string, unknown>, env: Env) {
  const { wallet, pass, f, args, auth, data } = body;
  need(typeof wallet === "string" && StrKey.isValidContract(wallet), "Not a wallet");
  need(pass === (await passFor(wallet, env)), "Not one of our wallets");
  need(typeof f === "string" && (f === HELPED || SIGNED.includes(f) || UNSIGNED.includes(f)), "Not an allowed call");
  need(Array.isArray(args) && args.length <= 2 && args.every((a) => typeof a === "string"), "Bad arguments");
  need(typeof data === "string", "Missing resources");
  const values = args.map((a: string) => xdr.ScVal.fromXdr(a, "base64"));

  const entries: xdr.SorobanAuthorizationEntry[] = [];
  if (f === HELPED || SIGNED.includes(f)) {
    need(typeof auth === "string", "Missing approval");
    const entry = xdr.SorobanAuthorizationEntry.fromXdr(auth, "base64");
    // Anything else, above all "source account", could borrow the fee payer's own authority.
    need(entry.credentials.type === "sorobanCredentialsAddressV2", "Wrong kind of approval");
    const signer = Address.fromScAddress(entry.credentials.addressV2.address).toString();
    need(f === HELPED ? StrKey.isValidEd25519PublicKey(signer) && signer !== config.recovery : signer === wallet, "Somebody else's approval");
    const root = entry.rootInvocation;
    need(root.subInvocations.length === 0 && root.function.type === "sorobanAuthorizedFunctionTypeContractFn", "Approval for more than one call");
    const wanted = new xdr.InvokeContractArgs({ contractAddress: new Address(wallet).toScAddress(), functionName: f, args: values });
    need((root.function.value as xdr.InvokeContractArgs).toXdr("base64") === wanted.toXdr("base64"), "Approval for a different call");
    entries.push(entry);
  } else {
    need(auth === undefined, "This call takes no approval");
  }

  const resources = new SorobanDataBuilder(data).build();
  need(resources.resourceFee >= 0n && resources.resourceFee <= MOST_FEE, "Fee too high");
  need(resources.resources.instructions <= MOST_INSTRUCTIONS, "Too much work");
  needRoom("send", 60);

  const operation = Operation.invokeContractFunction({ contract: wallet, function: f, args: values, auth: entries });
  return { hash: await submit(env, operation, { data: resources }) };
}

export async function handle(request: Request, env: Env, who: string): Promise<Response> {
  const reply = (body: object, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });
  try {
    const url = new URL(request.url);
    if (request.method !== "POST") throw new Refused("Only POST", 405);
    if (request.headers.get("origin") !== url.origin) throw new Refused("Only for the wallet page", 403);
    const text = await request.text();
    if (text.length > MOST_BODY) throw new Refused("Too big", 413);
    const most: Record<string, number> = { "/api/create": 6, "/api/recover": 6, "/api/send": 15, "/api/redeem": 6, "/api/together": 120 };
    const limit = most[url.pathname];
    if (!limit) throw new Refused("Not found", 404);
    if (tooMany(`${url.pathname} ${who}`, limit)) {
      throw new Refused("Too many requests. Wait a minute", 429);
    }
    let body: Record<string, unknown>;
    try {
      body = JSON.parse(text);
    } catch {
      throw new Refused("Not JSON");
    }
    need(body && typeof body === "object", "Not JSON");
    if (url.pathname === "/api/create") return reply(await create(body, url.origin, env));
    if (url.pathname === "/api/redeem") return reply(await redeem(body, env));
    if (url.pathname === "/api/together") return reply(await together(body, env));
    return reply(url.pathname === "/api/recover" ? await recover(body, env) : await send(body, env));
  } catch (error) {
    if (error instanceof Refused) return reply({ error: error.message }, error.status);
    // Bad XDR and network faults end here. Never echo details: they could hold a secret.
    return reply({ error: "The fee payer could not do that" }, 400);
  }
}
