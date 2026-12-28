// The fee payer. With throwaway testnet keys it pays network fees, makes wallets, hands out test
// dollars and plays the recovery person (SIMULATED). It cannot approve or change a payment of a wallet that a person made: the
// owner's signature covers every argument. Its recovery key can ask for a new owner key, which
// the owner's phone can stop during the wait.
import { Address, Keypair, Operation, SorobanDataBuilder, StrKey, nativeToScVal, xdr } from "@stellar/stellar-sdk";
import { Refused, bytes, makeWallet, need, server, submit, type Env } from "./ledger.ts";
import { loanProgress, payBack, takeLoan } from "./loans.ts";
import { progress, robPair, takePair } from "./pairs.ts";
import { again } from "../shared/again.ts";
import { instance, ownersIn } from "../shared/instance.ts";
import config from "../shared/config.json" with { type: "json" };

export type { Env };

const SIGNED = ["run", "propose", "cancel", "stop_recovery"];
/** Signed by the trusted person's own key. The wallet contract checks that it is the right person. */
const HELPED = "ask_recovery";
const UNSIGNED = ["apply", "finish_recovery"];
const MOST_FEE = 30_000_000n; // 3 test XLM
const MOST_INSTRUCTIONS = 100_000_000;
const MOST_BODY = 60_000;
const START_MONEY = 5_000_000_000n; // 500 test dollars

// Kept in memory, so each running copy counts for itself. Enough for a demo, not for real use.
const visitors = new Map<string, number[]>();
const everybody = new Map<string, number[]>();
/** One home or office has a whole block of IPv6 addresses, the first four of eight groups, so the block counts as one
 * visitor. "::" stands for groups of zeros. */
export function visitorOf(ip: string): string {
  if (!ip.includes(":") || ip.includes(".")) return ip;
  const [head, tail] = ip.split("::").map((half) => half.split(":").filter(Boolean)) as [string[], string[]?];
  const groups = tail ? [...head, ...Array<string>(Math.max(0, 8 - head.length - tail.length)).fill("0"), ...tail] : head;
  return groups.slice(0, 4).map((g) => g.toLowerCase().replace(/^0+(?=.)/, "")).join(":");
}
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
  const { wallet, made, money } = await makeWallet(env, origin, { owner, partner, recovery: helper, dollars: START_MONEY });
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
    // Several people can share one address. "progress" is asked every three seconds and costs nothing.
    const most: Record<string, number> = { "/api/create": 6, "/api/recover": 6, "/api/send": 20, "/api/redeem": 6, "/api/together": 120, "/api/pair": 10, "/api/rob": 30, "/api/loan": 10, "/api/repay": 30, "/api/progress": 600 };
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
    if (url.pathname === "/api/pair") {
      const pair = await takePair();
      return reply({ ...pair, pass: await passFor(pair.vow, env) });
    }
    if (url.pathname === "/api/loan") {
      const loan = await takeLoan();
      return reply({ ...loan, pass: await passFor(loan.vow, env) });
    }
    if (url.pathname === "/api/repay") return reply(await payBack(body));
    if (url.pathname === "/api/progress") return reply(body.what === "loan" ? loanProgress() : progress());
    if (url.pathname === "/api/rob") return reply(await robPair(body));
    return reply(url.pathname === "/api/recover" ? await recover(body, env) : await send(body, env));
  } catch (error) {
    if (error instanceof Refused) return reply({ error: error.message }, error.status);
    // Bad XDR and network faults end here. Never echo details: they could hold a secret.
    return reply({ error: "The fee payer could not do that" }, 400);
  }
}
