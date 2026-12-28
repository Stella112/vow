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

/** Rounded down to cents, for numbers that change with a price. */
export const about = (n: bigint) => amount(n - (n % 100_000n));

/** Rounded up to cents, so that a debt never sounds smaller than it is. Less than a cent is said exactly. */
export const owing = (n: bigint) => amount(n < 100_000n ? n : ((n + 99_999n) / 100_000n) * 100_000n);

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
      ? `Your debt number ${l.id} in ${name(l.app)} ends at ${amount(l.amount)} units or less, and rises by at most ${amount(l.by)} units. `
      : `Your savings number ${l.id} in ${name(l.app)} end at ${amount(l.amount)} units or more, and fall by at most ${amount(l.by)} units. `),
    "Nothing else changes.",
  ].join("");
}

export interface NewApp { at: string; name: string; can: string[]; coin: boolean; decimals: number; reader?: string }
export type Change =
  | { tag: "AddName"; values: [{ who: string; name: string }] }
  | { tag: "RemoveName"; values: [string] }
  | { tag: "AddApp"; values: [NewApp] }
  | { tag: "RemoveApp"; values: [string] };

/** The second writer for changes. `code` is the 20 digits of an address. */
export function changeSentence(change: Change, name: (address: string) => string, code: (address: string) => string): string {
  const [v] = change.values;
  switch (change.tag) {
    case "AddName": return `Give the name ${change.values[0].name} to ${name(change.values[0].who)}.`;
    case "RemoveName": return `Forget the name ${name(v as string)}.`;
    case "RemoveApp": return `Remove the app ${name(v as string)}.`;
    case "AddApp": {
      const app = change.values[0];
      const reader = app.reader ? `Your savings there are read by ${name(app.reader)}.`
        : app.coin ? "No savings are read there."
        : "Warning: nothing reads your savings there, so this wallet cannot protect them.";
      return `Add the app ${app.name}, code ${code(app.at)}. The wallet may ask it to: ${app.can.join(", ")}. ${app.coin ? "It is a coin with" : "It is not a coin. Its numbers have"} ${app.decimals} decimal places. ${reader}`;
    }
  }
}
