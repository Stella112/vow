// The fee payer. It pays network fees with a throwaway testnet key and can do nothing else for
// anybody: the owner's signature covers every argument, so nothing signed can be changed here.
import {
  Address, BASE_FEE, Contract, Keypair, Operation, SorobanDataBuilder, StrKey, TransactionBuilder,
  contract, nativeToScVal, rpc, scValToNative, xdr,
} from "@stellar/stellar-sdk";
import config from "../shared/config.json" with { type: "json" };

export interface Env {
  DEPLOYER_SECRET: string;
  ISSUER_SECRET: string;
}

const SIGNED = ["run", "propose", "cancel", "stop_recovery"];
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
const seen = new Map<string, number[]>();
export function tooMany(who: string, most: number, now = Date.now()): boolean {
  const recent = (seen.get(who) ?? []).filter((t) => now - t < 60_000);
  if (recent.length >= most) return true;
  recent.push(now);
  if (seen.size > 5_000) seen.clear();
  seen.set(who, recent);
  return false;
}

async function submit(payer: Keypair, operation: xdr.Operation, data?: xdr.SorobanTransactionData) {
  for (let attempt = 1; ; attempt++) {
    const account = await server.getAccount(payer.publicKey());
    const builder = new TransactionBuilder(account, {
      fee: String(Number(BASE_FEE) * 100),
      networkPassphrase: config.passphrase,
    }).addOperation(operation).setTimeout(90);
    if (data) builder.setSorobanData(data);
    const draft = builder.build();
    const tx = data ? draft : await server.prepareTransaction(draft);
    tx.sign(payer);
    const sent = await server.sendTransaction(tx);
    if (sent.status === "PENDING") return sent.hash;
    // Two people at once can use the same sequence number.
    const busy = sent.status === "TRY_AGAIN_LATER" || JSON.stringify(sent).includes("tx_bad_seq");
    if (!busy || attempt === 4) throw new Refused(`Stellar did not accept it: ${sent.status}`, 502);
    await new Promise((r) => setTimeout(r, 1500 * attempt));
  }
}

async function finished(hash: string) {
  const done = await server.pollTransaction(hash, { attempts: 25, sleepStrategy: () => 1000 });
  if (done.status !== "SUCCESS") throw new Refused(`Transaction ${hash} did not succeed`, 502);
}

const bytes = (base64: string) => Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
const hexBytes = (hex: string) => Uint8Array.from(hex.match(/../g)!, (h) => parseInt(h, 16));

/** Makes a wallet that belongs to this passkey and this site, with test money in it. */
async function create(body: Record<string, unknown>, origin: string, env: Env) {
  need(typeof body.key === "string" && body.key.length < 100, "Bad passkey");
  const owner = bytes(body.key);
  need(owner.length === 65 && owner[0] === 4, "Bad passkey");
  const payer = Keypair.fromSecret(env.DEPLOYER_SECRET);
  const text = new TextEncoder();
  const site = new Uint8Array(await crypto.subtle.digest("SHA-256", text.encode(new URL(origin).hostname)));
  const app = (at: string, name: string, can: string[], coin: boolean, reader?: string) => ({ at, name, can, coin, decimals: 7, reader });
  const constructorArgs = spec.funcArgsToScVals("__constructor", {
    owner,
    setup: { site, origin: text.encode(origin), recovery: config.recovery, change_wait: DAY, recovery_wait: 3n * DAY },
    apps: [
      app(config.coin, "dollars", ["transfer"], true),
      app(config.savings, "Demo Savings", ["deposit", "withdraw", "borrow"], false, config.savings),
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
  const draft = new TransactionBuilder(await server.getAccount(payer.publicKey()), { fee: BASE_FEE, networkPassphrase: config.passphrase })
    .addOperation(operation).setTimeout(90).build();
  const practice = await server.simulateTransaction(draft);
  if (!rpc.Api.isSimulationSuccess(practice) || !practice.result) throw new Refused("The wallet could not be made", 502);
  const wallet: string = scValToNative(practice.result.retval);
  const mint = Operation.invokeContractFunction({
    contract: config.coin,
    function: "mint",
    args: [new Address(wallet).toScVal(), nativeToScVal(START_MONEY, { type: "i128" })],
  });
  const [made, money] = await Promise.all([submit(payer, operation), submit(Keypair.fromSecret(env.ISSUER_SECRET), mint)]);
  await Promise.all([finished(made), finished(money)]);
  return { wallet, hash: made };
}

async function isOurWallet(id: string): Promise<boolean> {
  const { entries } = await server.getLedgerEntries(new Contract(id).getFootprint());
  const instance = entries[0]?.val.value as { val?: xdr.ScVal } | undefined;
  if (instance?.val?.type !== "scvContractInstance") return false;
  const code = instance.val.value.executable;
  return code.type === "contractExecutableWasm" && toHex(code.value) === config.walletCode;
}

function toHex(value: unknown): string {
  const raw = value instanceof Uint8Array ? value : (value as { value: Uint8Array }).value;
  return Array.from(raw, (b) => b.toString(16).padStart(2, "0")).join("");
}

/** Sends one call to one of our wallets. The approval must be the wallet's own, for exactly this call. */
async function send(body: Record<string, unknown>, env: Env) {
  const { wallet, f, args, auth, data } = body;
  need(typeof wallet === "string" && StrKey.isValidContract(wallet), "Not a wallet");
  need(typeof f === "string" && (SIGNED.includes(f) || UNSIGNED.includes(f)), "Not an allowed call");
  need(Array.isArray(args) && args.length <= 2 && args.every((a) => typeof a === "string"), "Bad arguments");
  need(typeof data === "string", "Missing resources");
  const values = args.map((a: string) => xdr.ScVal.fromXdr(a, "base64"));

  const entries: xdr.SorobanAuthorizationEntry[] = [];
  if (SIGNED.includes(f)) {
    need(typeof auth === "string", "Missing approval");
    const entry = xdr.SorobanAuthorizationEntry.fromXdr(auth, "base64");
    // Anything else, above all "source account", could borrow the fee payer's own authority.
    need(entry.credentials.type === "sorobanCredentialsAddressV2", "Wrong kind of approval");
    need(Address.fromScAddress(entry.credentials.addressV2.address).toString() === wallet, "Somebody else's approval");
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
  need(await isOurWallet(wallet), "Not one of our wallets");

  const operation = Operation.invokeContractFunction({ contract: wallet, function: f, args: values, auth: entries });
  return { hash: await submit(Keypair.fromSecret(env.DEPLOYER_SECRET), operation, resources) };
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
    const making = url.pathname === "/api/create";
    if (!making && url.pathname !== "/api/send") throw new Refused("Not found", 404);
    if (tooMany(`${url.pathname} ${who}`, making ? 4 : 15) || tooMany(url.pathname, making ? 20 : 60)) {
      throw new Refused("Too many requests. Wait a minute", 429);
    }
    let body: Record<string, unknown>;
    try {
      body = JSON.parse(text);
    } catch {
      throw new Refused("Not JSON");
    }
    need(body && typeof body === "object", "Not JSON");
    return reply(making ? await create(body, url.origin, env) : await send(body, env));
  } catch (error) {
    if (error instanceof Refused) return reply({ error: error.message }, error.status);
    // Bad XDR and network faults end here. Never echo details: they could hold a secret.
    return reply({ error: "The fee payer could not do that" }, 400);
  }
}
