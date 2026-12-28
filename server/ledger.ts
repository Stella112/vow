// What the fee payer and the demo pairs share: sending a transaction, and making a wallet.
import {
  Account, Address, BASE_FEE, Keypair, Operation, TransactionBuilder,
  contract, nativeToScVal, rpc, scValToNative, xdr, type Transaction,
} from "@stellar/stellar-sdk";
import { feeAccount, turns } from "./accounts.ts";
import { again, inTime } from "../shared/again.ts";
import config from "../shared/config.json" with { type: "json" };

export interface Env {
  DEPLOYER_SECRET: string;
  ISSUER_SECRET: string;
  RECOVERY_SECRET: string;
  /** Only for tests: waits of seconds instead of days. The page always reads the real waits from the wallet. */
  VOW_WAIT_SECONDS?: string;
  /** Which fee accounts this server uses. Only for tests, where several servers run at once. */
  VOW_FEE_SET?: string;
  /** How many pairs of demo wallets are kept ready. The tests that do not need them use 0. */
  VOW_PAIRS?: string;
  /** The same for demo wallets with a loan. */
  VOW_LOANS?: string;
}

const DAY = 86_400n;
export const spec = new contract.Spec(config.walletSpec);
export const server = new rpc.Server(config.rpc);

export class Refused extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

export function need(ok: unknown, message: string): asserts ok {
  if (!ok) throw new Refused(message);
}

const accounts = turns();
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Holds the account until its transaction is in, or can never get in any more. Stellar sometimes loses
 * one that it has accepted. Sending the very same transaction again is safe: it counts once. */
async function follow(n: number, tx: Transaction) {
  const hash = hex(tx.hash());
  for (let second = 2; second <= 92; second += 2) {
    await pause(2_000);
    const now = await server.getTransaction(hash).catch(() => null);
    if (now && now.status !== "NOT_FOUND") break;
    if (second % 10 === 0) await server.sendTransaction(tx).catch(() => null);
  }
  accounts.free(n);
}

/** Any fault here may come after Stellar already has the transaction, so it is always a 502: "not sure". */
export async function submit(env: Env, operation: xdr.Operation, options: { data?: xdr.SorobanTransactionData; signer?: Keypair } = {}) {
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
    const n = await accounts.take();
    if (n === undefined) throw new Refused("Too many people at once. Nothing was sent. Wait a minute", 429);
    let kept = false;
    try {
      const payer = await feeAccount(env.DEPLOYER_SECRET, n, env.VOW_FEE_SET);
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
      if (lost || sent?.status === "PENDING" || sent?.status === "DUPLICATE") {
        kept = true;
        void follow(n, tx);
        return hex(tx.hash());
      }
      if (!sent) throw new Refused("Stellar is too busy", 502);
      // That account is busy with somebody else's transaction. This one was not taken, so try the next.
      const busy = sent.status === "TRY_AGAIN_LATER" || JSON.stringify(sent).includes("tx_bad_seq");
      if (!busy || attempt === 4) throw new Refused(`Stellar did not accept it: ${sent.status} ${sent.errorResult?.result.type ?? ""}`, 502);
    } finally {
      if (!kept) accounts.free(n);
    }
  }
}

export const hex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
export const bytes = (base64: string) => Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
const hexBytes = (hex: string) => Uint8Array.from(hex.match(/../g)!, (h) => parseInt(h, 16));

/** One transaction makes a wallet for this site, another puts test dollars in it. */
export async function makeWallet(env: Env, origin: string, { owner, partner, recovery, dollars }: { owner: Uint8Array; partner?: Uint8Array; recovery?: string; dollars: bigint }) {
  const seconds = Number(env.VOW_WAIT_SECONDS);
  const [change_wait, recovery_wait] = seconds > 0 ? [BigInt(seconds), BigInt(seconds)] : [DAY, 3n * DAY];
  const text = new TextEncoder();
  const site = new Uint8Array(await crypto.subtle.digest("SHA-256", text.encode(new URL(origin).hostname)));
  const app = (at: string, name: string, can: string[], coin: boolean, reader?: string) => ({ at, name, can, coin, decimals: 7, reader });
  const constructorArgs = spec.funcArgsToScVals("__constructor", {
    owner, partner,
    setup: { site, origin: text.encode(origin), recovery: recovery ?? config.recovery, change_wait, recovery_wait },
    apps: [
      app(config.coin, "dollars", ["transfer"], true),
      app(config.savings, "Demo Savings", ["deposit", "withdraw", "borrow"], false, config.savings),
      app(config.lumens, "lumens", ["transfer"], true),
      app(config.swap, "Demo Swap", ["swap"], false),
      app(config.badSwap, "Lucky Swap", ["swap"], false),
      app(config.fairPrice, "Fair Price", ["check"], false),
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
    args: [new Address(wallet).toScVal(), nativeToScVal(dollars, { type: "i128" })],
  });
  // Whoever asked waits for Stellar's answer to both.
  const [made, money] = await Promise.all([submit(env, operation), submit(env, mint, { signer: issuer })]);
  return { wallet, made, money };
}
