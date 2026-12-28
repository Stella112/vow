// "Read my day": fixed sentences, filled only with Stellar's own records of coins moving.
// No AI writes them. If the records do not add up to what the wallet has now, the page says so.
import { amount } from "./words.ts";

/** One coin moving in (more than 0) or out (less than 0). `other` is empty when the coin's maker made new ones or took them back. */
export interface Move { id: string; tx: string; at: number; coin: string; other: string; amount: bigint }
export interface Found { id: string; tx: string; at: number; coin: string; topics: string[]; amount: bigint }
/** What the wallet contract knows: names, coins, and the apps where savings are watched. */
export interface Known { names: Map<string, string>; coins: Map<string, number>; savings: Set<string> }
/** What Blend wrote down about a loan. More than 0 was borrowed, less than 0 was paid back. */
export interface Loan { tx: string; app: string; coin: string; amount: bigint }
export interface Records {
  moves: Move[];
  loans: Loan[];
  have: Map<string, bigint>;
  /** Everything was read, and for each coin: nothing, plus what came in, minus what went out, is what the wallet has now. */
  whole: boolean;
  /** Stellar's server knows everything from here on. */
  since: number;
}
/** From this phone's own list. Refused payments move nothing, so Stellar has no record of a coin moving. */
export interface Stop { at: number; why: string; hash?: string }

export const PARTLY = "I could not read everything, so this may not be complete.";

// ----- reading -----

/** Stellar puts the ledger's number in the first half of every record's name. */
export const ledgerOf = (id: string) => Number(BigInt(id.split("-")[0]!) >> 32n);

export interface Page { events: Found[]; cursor: string; full: boolean }
type Ask = (from: number | string, end: number) => Promise<Page>;

/** Reads every ledger from `first` up to `last`. One question covers at most 10,000 ledgers, even when it finds
 * nothing, and one answer holds a limited number of records. So this goes on until every ledger was looked at. */
export async function collect(ask: Ask, first: number, last: number, tell: (done: number, of: number) => void = () => {}, wait = 1500) {
  const [found, starts] = [new Map<string, Found>(), [] as number[]];
  for (let at = first; at <= last; at += 10_000) starts.push(at);
  const parts = starts.length;
  let all = true;
  const part = async (from: number) => {
    const end = Math.min(from + 10_000, last + 1);
    let next: number | string = from;
    for (let stuck = 0; ; ) {
      const page = await ask(next, end);
      for (const e of page.events) if (ledgerOf(e.id) < end) found.set(e.id, e);
      const reached = ledgerOf(page.cursor);
      if (reached >= end || (reached === end - 1 && !page.full)) return;
      // This server has not seen the newest ledgers yet, or gives no more.
      if (page.cursor === next) {
        if (++stuck === 4) throw new Error("Stellar returned only a part");
        await new Promise((r) => setTimeout(r, wait));
      }
      next = page.cursor;
    }
  };
  let done = 0;
  // Three at a time: Stellar's free server refuses more.
  const worker = async () => {
    for (let from; (from = starts.shift()); tell(++done, parts)) await part(from).catch(() => { all = false; });
  };
  await Promise.all([worker(), worker(), worker()]);
  return { found: [...found.values()], all };
}

/** Stellar's records as coins moving in and out of this wallet. */
export function movesOf(found: Found[], wallet: string): Move[] {
  return found.flatMap(({ topics: [what, a, b], amount, ...rest }) => {
    if (what === "transfer" && a !== b) return [a === wallet ? { ...rest, other: b!, amount: -amount } : { ...rest, other: a!, amount }];
    if (what === "mint") return [{ ...rest, other: "", amount }];
    if (what === "burn" || what === "clawback") return [{ ...rest, other: "", amount: -amount }];
    return [];
  }).sort((x, y) => (x.id < y.id ? -1 : 1));
}

export const loansOf = (found: Found[]): Loan[] => found.flatMap(({ tx, coin: app, topics: [what, coin], amount }) =>
  (what === "borrow" ? [{ tx, app, coin: coin!, amount }] : what === "repay" ? [{ tx, app, coin: coin!, amount: -amount }] : []));

const sum = (moves: { coin: string; amount: bigint }[], coin: string) => moves.reduce((n, m) => (m.coin === coin ? n + m.amount : n), 0n);
export const addsUp = (moves: Move[], have: Map<string, bigint>) => [...have].every(([coin, n]) => sum(moves, coin) === n);

// ----- days, on this phone's clock -----

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** Midnight at the start of the day, `more` days later. The clock may change, so a day is not always 24 hours. */
export const midnight = (t: number, more = 0) => {
  const d = new Date(t);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + more).getTime();
};
/** Only days that Stellar's server knows from their first minute, newest first. */
export function wholeDays(now: number, since: number): number[] {
  const days = [];
  for (let day = midnight(now); day >= since; day = midnight(day, -1)) days.push(day);
  return days;
}
export function dayName(day: number, now: number): string {
  const d = new Date(day);
  const near = day === midnight(now) ? "Today, " : day === midnight(now, -1) ? "Yesterday, " : "";
  return `${near}${DAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}`;
}
export function clock(at: number): string {
  const [h, m] = [new Date(at).getHours(), new Date(at).getMinutes()];
  const part = h < 5 ? "at night" : h < 12 ? "in the morning" : h < 17 ? "in the afternoon" : h < 21 ? "in the evening" : "at night";
  return `${h % 12 || 12}${m ? `:${String(m).padStart(2, "0")}` : ""} ${part}`;
}

// ----- the words -----

const and = (all: string[]) => (all.length < 2 ? all.join("") : `${all.slice(0, -1).join(", ")} and ${all.at(-1)}`);
const times = (n: number) => (n === 1 ? "once" : `${n} times`);

export interface Item { at: number; text: string; tx?: string }
export interface Day { short: string; items: Item[] }

/** `left` is what the wallet has now, in the same words as the home screen. */
export function tellDay(day: number, now: number, records: Records, known: Known, stops: Stop[], left: string): Day {
  const until = midnight(day, 1);
  const today = (at: number) => at >= day && at < until;
  const name = (a: string) => known.names.get(a) ?? "somebody new";
  /** More than two decimals are hard to listen to. The check that everything adds up uses the exact numbers. */
  const say = (coin: string, n: bigint) => {
    const decimals = known.coins.get(coin)!;
    const cent = 10n ** BigInt(Math.max(decimals - 2, 0));
    return `${n % cent ? "about " : ""}${amount(n % cent && n > cent ? n - (n % cent) : n, decimals)} ${name(coin)}`;
  };
  const total: Record<"paid" | "got" | "gave" | "swapped" | "saved" | "taken" | "borrowed" | "repaid", Map<string, bigint>> =
    { paid: new Map(), got: new Map(), gave: new Map(), swapped: new Map(), saved: new Map(), taken: new Map(), borrowed: new Map(), repaid: new Map() };
  const add = (to: keyof typeof total, coin: string, n: bigint) => {
    total[to].set(coin, (total[to].get(coin) ?? 0n) + n);
    return say(coin, n);
  };
  const all = (from: keyof typeof total) => and([...total[from]].map(([coin, n]) => say(coin, n)));
  const count = { paid: 0, got: 0, swaps: 0 };

  // Everything in one transaction belongs together: a swap is one thing.
  const byTx = new Map<string, Move[]>();
  for (const m of records.moves) if (today(m.at)) byTx.set(m.tx, [...(byTx.get(m.tx) ?? []), m]);
  const items: Item[] = [];
  for (const [tx, moves] of byTx) {
    const at = moves[0]!.at;
    const put = (text: string) => items.push({ at, tx, text: `At ${clock(at)} ${text}.` });
    const net = new Map<string, { coin: string; other: string; n: bigint }>();
    for (const { coin, other, amount: n } of moves) {
      const key = `${coin} ${other}`;
      net.set(key, { coin, other, n: (net.get(key)?.n ?? 0n) + n });
    }
    for (const { coin, other, n: moved } of [...net.values()].filter((f) => known.savings.has(f.other))) {
      const loans = records.loans.filter((l) => l.tx === tx && l.app === other);
      const [borrowed, repaid] = [sum(loans.filter((l) => l.amount > 0n), coin), -sum(loans.filter((l) => l.amount < 0n), coin)];
      if (borrowed) put(`you borrowed ${add("borrowed", coin, borrowed)} from ${name(other)}`);
      if (repaid) put(`you paid back ${add("repaid", coin, repaid)} to ${name(other)}`);
      const n = moved - borrowed + repaid;
      if (n === 0n) continue;
      if (n < 0n) put(`you put ${add("saved", coin, -n)} in ${name(other)}`);
      else put(`you took ${add("taken", coin, n)} out of ${name(other)}`);
    }
    const rest = [...net.values()].filter((f) => f.n !== 0n && !known.savings.has(f.other));
    const [out, back] = [rest.filter((f) => f.n < 0n), rest.filter((f) => f.n > 0n)];
    if (out.length && back.length && out.every((o) => back.every((b) => b.coin !== o.coin))) {
      count.swaps++;
      put(`you swapped ${and(out.map((f) => add("gave", f.coin, -f.n)))} for ${and(back.map((f) => add("swapped", f.coin, f.n)))}`);
      continue;
    }
    for (const { coin, other, n } of out) {
      count.paid++;
      put(other ? `you paid ${name(other)} ${add("paid", coin, -n)}` : `${add("paid", coin, -n)} were taken back by the maker of the coin`);
    }
    for (const { coin, other, n } of back) {
      count.got++;
      put(other ? `you received ${add("got", coin, n)} from ${name(other)}` : `you received ${add("got", coin, n)}, newly made`);
    }
  }
  const stopped = stops.filter((s) => today(s.at));
  for (const s of stopped) items.push({ at: s.at, tx: s.hash, text: `At ${clock(s.at)} a payment was stopped, on this phone. ${s.why}` });
  items.sort((a, b) => a.at - b.at);

  const short = [];
  if (!records.whole) short.push(PARTLY);
  if (byTx.size === 0) short.push("No money moved.");
  if (count.paid) short.push(`You made ${count.paid} payment${count.paid === 1 ? "" : "s"}.`);
  if (count.got) short.push(`Money came in ${times(count.got)}.`);
  const sums = [...(count.paid ? [`${all("paid")} went out`] : []), ...(count.got ? [`${all("got")} came in`] : [])];
  if (sums.length) short.push(`In total, ${sums.join(", and ")}.`);
  if (count.swaps) short.push(`You swapped ${count.swaps > 1 ? `${times(count.swaps)}: ` : ""}${all("gave")} for ${all("swapped")}.`);
  if (total.saved.size) short.push(`You put ${all("saved")} in savings.`);
  if (total.taken.size) short.push(`You took ${all("taken")} out of savings.`);
  if (total.borrowed.size) short.push(`You borrowed ${all("borrowed")}.`);
  if (total.repaid.size) short.push(`You paid back ${all("repaid")} of a loan.`);
  if (stopped.length) short.push(`${stopped.length} payment${stopped.length === 1 ? " was" : "s were"} stopped on this phone, and you lost nothing.`);
  if (day === midnight(now)) short.push(left);
  else if (records.whole) {
    const later = records.moves.filter((m) => m.at >= until);
    const had = [...records.have].map(([coin, n]) => [coin, n - sum(later, coin)] as const).filter(([, n]) => n > 0n);
    short.push(had.length ? `At the end of that day you had ${and(had.map(([coin, n]) => say(coin, n)))} in your wallet.` : "At the end of that day your wallet was empty.");
  }
  return { short: short.join(" "), items };
}

/** How much savings in one app have grown, from real records. Null if the records are not whole. */
export function growth(records: Records, app: string, coin: string, worth: bigint): bigint | null {
  if (!records.whole) return null;
  const loans = records.loans.filter((l) => l.app === app);
  const putIn = sum(loans, coin) - sum(records.moves.filter((m) => m.other === app), coin);
  return worth - putIn;
}
