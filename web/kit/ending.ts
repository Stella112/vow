// Says how a payment must end, for a VOW wallet. VOW's own page builds its endings with this file.
// It only builds the ending. The wallet contract makes the sentence, checks the result and refuses.
// Testnet only, and not audited. A shop never sends an ending: the owner's own wallet page makes it.
import { StrKey } from "@stellar/stellar-sdk";

/** The same shape as `End` in contracts/wallet. Amounts are whole numbers in the smallest unit. */
export interface Ending {
  /** A fresh random payment number. The wallet never pays the same one twice. */
  id: Uint8Array;
  /** The rules the owner approved under. */
  rules: number;
  coins: [string, { least: bigint; most_out: bigint }][];
  gets: { coin: string; who: string; amount: bigint }[];
  lines: { app: string; id: number; debt: boolean; amount: bigint; by: bigint }[];
  /** Too late after this, in seconds. The wallet accepts at most five minutes. */
  until: bigint;
}
export type Condition =
  | { coin: string; most_out: bigint }
  | { coin: string; least: bigint }
  | { gets: Ending["gets"][number] }
  | { line: Ending["lines"][number] };

/** At most this much of a coin may leave the wallet. */
export const mostOut = (coin: string, amount: bigint): Condition => ({ coin, most_out: amount });
/** At least this much of a coin is in the wallet at the end. */
export const keepAtLeast = (coin: string, amount: bigint): Condition => ({ coin, least: amount });
/** Somebody has at least this much more of a coin at the end. */
export const pays = (who: string, coin: string, amount: bigint): Condition => ({ gets: { coin, who, amount } });
/** Savings in an app end at this or more. `id` is the number that the app's reader gives them. */
export const savingsAtLeast = (app: string, amount: bigint, { id = 0, fallBy = 0n } = {}): Condition => ({ line: { app, id, debt: false, amount, by: fallBy } });
/** A debt in an app ends at this or less. */
export const debtAtMost = (app: string, amount: bigint, { id = 0, riseBy = 0n } = {}): Condition => ({ line: { app, id, debt: true, amount, by: riseBy } });
/** Nothing at all is left of a debt. */
export const closeDebt = (app: string, id = 0): Condition => debtAtMost(app, 0n, { id });

/** Puts the conditions together. `head` has the payment number, the wallet's rules now, and the time limit. */
export function ending(head: Pick<Ending, "id" | "rules" | "until">, ...conditions: Condition[]): Ending {
  const coins = new Map<string, { least?: bigint; most_out?: bigint }>();
  const [gets, lines]: [Ending["gets"], Ending["lines"]] = [[], []];
  for (const c of conditions) {
    if ("gets" in c) gets.push(c.gets);
    else if ("line" in c) {
      if (lines.some((l) => l.app === c.line.app && l.id === c.line.id && l.debt === c.line.debt)) throw new Error("The same savings or debt is there twice");
      lines.push(c.line);
    } else {
      const { coin, ...limit } = c;
      const has = coins.get(coin) ?? {};
      if (Object.keys(limit).some((k) => k in has)) throw new Error("The same limit for a coin is there twice");
      coins.set(coin, { ...has, ...limit });
    }
  }
  const all = [...coins].map(([coin, { least, most_out }]): Ending["coins"][number] => {
    // Never guessed: one missing half would let more happen than the owner thinks.
    if (least === undefined || most_out === undefined) throw new Error("Each coin needs both: mostOut and keepAtLeast");
    return [coin, { least, most_out }];
  });
  if ([...all.flatMap(([, k]) => [k.least, k.most_out]), ...gets.map((g) => g.amount), ...lines.flatMap((l) => [l.amount, l.by])].some((n) => n < 0n)) throw new Error("An amount is below zero");
  // Stellar lists the coins in the order of their addresses.
  const key = (a: string) => Array.from(StrKey.decodeContract(a), (b) => b.toString(16).padStart(2, "0")).join("");
  return { ...head, gets, lines, coins: all.sort(([a], [b]) => (key(a) < key(b) ? -1 : 1)) };
}
