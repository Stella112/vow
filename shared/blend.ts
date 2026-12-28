// How to ask Blend for something. The page and our server build the same call.
import { Address, nativeToScVal, xdr } from "@stellar/stellar-sdk";
import config from "./config.json" with { type: "json" };

/** Blend's own numbers for these: supply and withdraw collateral, borrow, repay. */
export const ASK = { save: 2, take: 3, borrow: 4, repay: 5 };
export type Ask = keyof typeof ASK;
/** How our reader numbers lumens in Blend: the loan, and the savings behind it. Blend's rates have 12 decimals. */
export const [LOAN, COLLATERAL] = [0, 1000];
export const RATE = 10n ** 12n;
export const up = (a: bigint, b: bigint) => (a + b - 1n) / b;

/** What `submit` of the pool is called with. All of it is in lumens. */
export function blendArgs(wallet: string, ...asks: [what: Ask, amount: bigint][]): xdr.ScVal[] {
  const who = new Address(wallet).toScVal();
  const requests = asks.map(([what, amount]) => ({ request_type: ASK[what], address: new Address(config.lumens).toScVal(), amount: nativeToScVal(amount, { type: "i128" }) }));
  return [who, who, who, nativeToScVal(requests, { type: { request_type: ["symbol", "u32"], address: ["symbol", null], amount: ["symbol", null] } })];
}

/** The loan of "The payment worked. The loan is still there." */
export const BORROWED = 100n * 10_000_000n;
