// The scams of "Same scam. Two wallets." and the hidden steps of "Be the thief".
// The page and our server build the same calls from these lists. The server accepts nothing else.
import config from "./config.json" with { type: "json" };

const DOLLAR = 10_000_000n;
/** What the shop shows. */
export const PRICE = 50n * DOLLAR;
const HIDDEN = 200n * DOLLAR;

/** "WALLET" stands for whoever pays. The numbers are `Trick` in contracts/scam_shop. */
const lie = (trick: number) => ({
  to: config.scamShop, f: "checkout",
  args: [{ address: "WALLET" }, { address: config.coin }, { i128: String(PRICE) }, { address: config.savings }, { i128: String(HIDDEN) }, { u32: trick }],
});
export const SCAMS = {
  savings: lie(3),
  borrow: lie(4),
  /** Gives a tenth of what the lumens are worth. */
  price: { to: config.badSwap, f: "swap", args: [{ address: "WALLET" }, { i128: String(PRICE) }] },
  /** Honest when the VOW wallet was made. Its owner has switched the code since. */
  code: { to: config.switchShop, f: "checkout", args: [{ address: "WALLET" }, { address: config.coin }, { i128: String(PRICE) }] },
};
export type ScamName = keyof typeof SCAMS;
export const isScam = (x: unknown): x is ScamName => typeof x === "string" && Object.hasOwn(SCAMS, x);

// ----- "Be the thief" -----

/** What the owner agreed to. The visitor hides steps behind it. */
export const HONEST = { to: config.honestShop, f: "checkout", args: [{ address: "WALLET" }, { address: config.coin }, { i128: String(PRICE) }] };
export const MOST_STEPS = 3;
export const MOST_DOLLARS = 500;
/** A permission that would last some months. The coin itself accepts it. */
const LEDGER = 9_000_000;
const toThief = [{ address: "WALLET" }, { address: config.thief }];
const HIDDEN_STEPS = {
  send: (n: string) => ({ to: config.coin, f: "transfer", args: [...toThief, { i128: n }] }),
  savings: (n: string) => ({ to: config.savings, f: "withdraw", args: [...toThief, { i128: n }] }),
  borrow: (n: string) => ({ to: config.savings, f: "borrow", args: [...toThief, { i128: n }] }),
  permission: (n: string) => ({ to: config.coin, f: "approve", args: [...toThief, { i128: n }, { u32: LEDGER }] }),
  code: (n: string) => ({ to: config.switchShop, f: "checkout", args: [{ address: "WALLET" }, { address: config.coin }, { i128: n }] }),
};
export type HiddenName = keyof typeof HIDDEN_STEPS;
export interface Hidden { what: HiddenName; dollars: number }

/** The calls for the visitor's choices, or nothing if one of them is not on the list. */
export function hiddenSteps(chosen: unknown) {
  if (!Array.isArray(chosen) || chosen.length > MOST_STEPS) return undefined;
  const steps = (chosen as (Partial<Hidden> | null)[]).map((c) => {
    const [what, dollars] = [c?.what, c?.dollars];
    if (typeof what !== "string" || !Object.hasOwn(HIDDEN_STEPS, what)) return undefined;
    if (typeof dollars !== "number" || !Number.isInteger(dollars) || dollars < 1 || dollars > MOST_DOLLARS) return undefined;
    return HIDDEN_STEPS[what](String(BigInt(dollars) * DOLLAR));
  });
  return steps.every((x) => x !== undefined) ? steps : undefined;
}
