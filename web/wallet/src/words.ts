// A second, separate writer of the sentence. The page refuses if it and the contract disagree.
export interface Ending {
  /** A fresh random payment number. The wallet never pays the same one twice. */
  id: Uint8Array;
  /** The rules the owner approved under. */
  rules: number;
  coins: [string, { least: bigint; most_out: bigint }][];
  gets: { coin: string; who: string; amount: bigint }[];
  lines: { app: string; id: number; debt: boolean; amount: bigint; by: bigint }[];
  until: bigint;
}

/** 500000000 with 7 decimals is "50". Whole numbers only, never floats. */
export function amount(n: bigint, decimals = 7): string {
  const digits = n.toString().padStart(decimals + 1, "0");
  const rest = digits.slice(-decimals).replace(/0+$/, "");
  return digits.slice(0, -decimals) + (rest && `.${rest}`);
}

/** What a person types, as base units. Null if it is not a plain amount. */
export function parseAmount(text: string, decimals = 7): bigint | null {
  const m = /^(\d{1,12})(?:\.(\d+))?$/.exec(text.trim());
  if (!m || (m[2]?.length ?? 0) > decimals) return null;
  return BigInt(m[1]! + (m[2] ?? "").padEnd(decimals, "0"));
}

export function sentence(end: Ending, name: (address: string) => string): string {
  return [
    ...end.gets.map((g) => `${name(g.who)} gets ${amount(g.amount)} ${name(g.coin)}. `),
    ...end.coins.map(([coin, k]) => `You pay at most ${amount(k.most_out)} ${name(coin)} and keep at least ${amount(k.least)}. `),
    ...end.lines.map((l) => l.debt
      ? `Your debt number ${l.id} in ${name(l.app)} ends at ${amount(l.amount)} or less, and rises by at most ${amount(l.by)}. `
      : `Your savings number ${l.id} in ${name(l.app)} end at ${amount(l.amount)} or more, and fall by at most ${amount(l.by)}. `),
    "Nothing else changes.",
  ].join("");
}
