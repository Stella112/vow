// "The payment worked. The loan is still there." Keeps demo wallets ready that owe 100 lumens to Blend's
// real test pool, so that their loans grow like any other. The key of each is a throwaway key in this
// server's memory, so the approvals are SIMULATED. The loans and the payments are real testnet ones.
import { Keypair, Operation } from "@stellar/stellar-sdk";
import { Refused, hex, makeWallet, need, server, type Env } from "./ledger.ts";
import { HOLD, address, firstGood, i128, isCall, landed, look, newFinger, pause, readRun, runAs, sendAs, sent, touch, type Demo } from "./pairs.ts";
import { again } from "../shared/again.ts";
import { BORROWED, COLLATERAL, LOAN, RATE, blendArgs, up } from "../shared/blend.ts";
import config from "../shared/config.json" with { type: "json" };
import { debtAtMost, keepAtLeast, mostOut, savingsAtLeast } from "../web/kit/ending.ts";

const [GIFT, SAVED] = [2_000_000_000n, 1_500_000_000n]; // 200 lumens, 150 of them into Blend behind the loan
const READY = 2;
const STEPS = 3;

const ready: Demo[] = [];
export const given = new Map<string, { demo: Demo; at: number; /** How often its finger has approved. */ used: number }>();
let [filling, done, failed] = [false, 0, 0];
let more = () => {};

async function withLoan(env: Env, origin: string): Promise<Demo> {
  const [{ owner, finger }, giver] = [await newFinger(), Keypair.random()];
  const [{ wallet: vow, made }] = await Promise.all([
    makeWallet(env, origin, { owner, dollars: 0n }),
    // If only the answer was lost, the account is there, and asking a second time is refused.
    again(() => server.fundAddress(giver.publicKey()).catch(() => server.getAccount(giver.publicKey()))),
  ]);
  await landed(made);
  done++;
  await landed(await sendAs(giver, [Operation.invokeContractFunction({ contract: config.lumens, function: "transfer", args: [address(giver.publicKey()), address(vow), i128(GIFT)] })]));
  done++;
  const { b_rate, d_rate } = (await look(config.blendPool, "get_reserve", address(config.lumens))).data;
  const [debt, demo] = [up(BORROWED * RATE, BigInt(d_rate)), { vow, finger, origin }];
  await landed(await runAs(env, demo, { to: config.blendPool, f: "submit", args: blendArgs(vow, ["save", SAVED], ["borrow", BORROWED]) }, { coin: config.lumens, amount: SAVED },
    mostOut(config.lumens, SAVED - BORROWED), keepAtLeast(config.lumens, GIFT - SAVED + BORROWED),
    savingsAtLeast(config.blendPool, ((SAVED * RATE) / BigInt(b_rate)) * 99n / 100n, { id: COLLATERAL }), debtAtMost(config.blendPool, debt, { id: LOAN, riseBy: debt })));
  done++;
  return demo;
}

/** Starts filling, and fills up again after every use, one at a time. */
export function keepLoans(env: Env, origin: string) {
  const want = env.VOW_LOANS === undefined ? READY : Number(env.VOW_LOANS);
  more = async () => {
    if (filling) return;
    filling = true;
    while (ready.length < want) {
      try {
        done = 0;
        ready.push(await withLoan(env, origin));
        failed = 0;
      } catch (error) {
        // For the server's own log. It holds public transaction data only.
        console.error("a demo loan failed:", error instanceof Error ? error.message : error);
        failed++;
        await pause(Math.min(1_000 * 3 ** failed, 300_000));
      }
    }
    filling = false;
  };
  more();
}

/** For the page, while it waits: how far the next one really is. */
export const loanProgress = () => ({ ready: ready.length, making: filling && failed < 3, done, of: STEPS });

/** Anybody can send lumens to a demo wallet, and a wallet without its loan shows nothing. */
async function asNew({ vow }: Demo): Promise<boolean> {
  const [inHand, { debt }] = await Promise.all([look(config.lumens, "balance", address(vow)), look(config.blendReader, "look", address(config.blendPool), address(vow))]);
  return inHand === GIFT - SAVED + BORROWED && debt[LOAN] > 0n;
}

/** One wallet with a loan for one visitor. */
export async function takeLoan(now = Date.now()) {
  for (const [id, { demo, at, used }] of given) if (now - at > HOLD && given.delete(id) && !used) ready.push(demo);
  const demo = await firstGood(ready, asNew);
  if (!demo) {
    throw new Refused(failed >= 3 ? "Stellar's test network does not answer well right now, so no loan is ready. Nothing was sent. Try again later."
      : "All prepared loans were just used, and new ones are being made. Nothing was sent. Try again in half a minute.", 503);
  }
  more();
  const id = hex(crypto.getRandomValues(new Uint8Array(32)));
  given.set(id, { demo, at: now, used: 0 });
  return { id, vow: demo.vow };
}

/** What the simulated finger signs here: paying back exactly what was borrowed, with an ending that lets
 * no more leave than that. It may say that the loan ends at 0, or say nothing about the loan. */
export async function payingBack(approval: unknown, vow: string): Promise<Uint8Array> {
  const { asked, coins, gets, lines, payload } = await readRun(approval, vow);
  need(isCall(asked, [{ to: config.blendPool, f: "submit", args: blendArgs(vow, ["repay", BORROWED]) }]), "Not the payment of this page");
  const closes = lines.every((l) => l.app === config.blendPool && l.id === LOAN && l.debt && l.amount === 0n && l.by === 0n);
  need(coins.length === 1 && coins[0]!.coin === config.lumens && coins[0]!.most_out === BORROWED && gets.length === 0 && lines.length < 2 && closes, "Not an ending of this page");
  return payload;
}

export async function payBack({ id, approval }: Record<string, unknown>) {
  const held = typeof id === "string" ? given.get(id) : undefined;
  need(held && held.used < 2, "This loan was already used, or waited too long. Start again");
  const payload = await payingBack(approval, held.demo.vow);
  // While this was being read, others may have asked too, or the time may have been over.
  need(given.get(id as string) === held && held.used < 2, "This loan was already used, or waited too long. Start again");
  held.used++;
  return sent(await touch(held.demo, payload));
}
