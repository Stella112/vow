// "See how it was stopped": turns Stellar's own record of a transaction, or of a practice run, into
// plain steps in the order they happened. Nothing here knows how the story should end. A step that
// is not in the record is not told.
import { StrKey, scValToNative, xdr } from "@stellar/stellar-sdk";
import config from "../../../shared/config.json" with { type: "json" };
import { about, amount } from "./words.ts";

export interface Moment {
  /** "harm" is a hidden step, "failed" a check that failed, "undone" the way back. */
  what: "done" | "harm" | "failed" | "undone";
  text: string;
  /** The contract and its function. */
  where?: string;
}
export interface Replay {
  moments: Moment[];
  /** Dollars that went to the thief and stayed there. */
  stolen: bigint;
  /** Lumens that the wallet got in this payment. */
  bought: bigint;
  /** What the wallet still owed after the steps, in the units of the app. */
  owes: bigint;
  /** What was approved, next to what the wallet contract read in this same payment. Nothing, if Stellar did not return it. */
  receipt: Row[];
  /** The error of the wallet contract, or of the price check beside it. */
  refused?: number;
}

/** Which rule stopped it. */
export const RULES: Record<number, string> = {
  702: "an approval lasts five minutes",
  703: "an approval lasts five minutes",
  704: "the ending must be the one that was approved",
  705: "only apps and coins the wallet knows",
  706: "some things are never allowed",
  707: "an app may not change its code",
  708: "nobody else may get control of an app",
  709: "an ending must be clear and complete",
  710: "the wallet must be able to read what it protects",
  712: "only the owner's own unlocked phone can approve",
  713: "an approval counts only on the wallet's own website",
  719: "no more may leave than was approved",
  720: "the wallet's rules may not change after the approval",
  721: "a payment is made only once",
  722: "both owners must approve",
  801: "a swap may not be more than 2 percent worse than the market",
  802: "both prices of the market must be new",
  803: "both prices of the market must agree",
};

type Places = Pick<typeof config, "coin" | "lumens" | "savings" | "blendPool" | "swap" | "badSwap" | "fairPrice" | "honestShop" | "scamShop" | "switchShop" | "thief" | "fakeCoin">;
interface Call { at: string; f: string; args: unknown[] }
interface Keep { least: bigint; most_out: bigint }
interface End { coins: unknown; gets: { coin: string; who: string; amount: bigint }[]; lines: { app: string; id: number; debt: boolean; amount: bigint; by: bigint }[] }
/** What the wallet saw: kind, app or coin, and a number or an address. */
type Seen = Map<string, bigint>;

const idOf = (raw: unknown) => (raw instanceof Uint8Array ? StrKey.encodeContract(raw) : "");
const pairs = (m: unknown): [string, unknown][] => (m instanceof Map ? [...m].map(([k, v]) => [String(k), v]) : Object.entries(m ?? {}));

export function replay(events: xdr.DiagnosticEvent[], who: string, ok: boolean, places: Places = config, own = new Map<string, string>()): Replay {
  const names = new Map([
    [places.coin, "dollars"], [places.lumens, "lumens"], [places.savings, "Demo Savings"], [places.blendPool, "Blend"], [places.swap, "Demo Swap"], [places.badSwap, "Lucky Swap"], [places.fairPrice, "Fair Price"],
    [places.honestShop, "Corner Shop"], [places.scamShop, "Lucky Shop"], [places.switchShop, "Changing Shop"], [places.thief, "the thief"], [places.fakeCoin, "an unknown coin"],
  ]);
  const name = (a: string) => names.get(a) ?? "somebody else";
  const at = (c: Call | undefined) => c && `${name(c.at) === "somebody else" ? "another contract" : name(c.at)}: ${c.f}`;
  const moments: Moment[] = [];
  const say = (what: Moment["what"], text: string, where?: string) => moments.push({ what, text, where });

  const open: Call[] = [];
  const [was, is]: [Seen, Seen] = [new Map(), new Map()];
  let end: End | undefined;
  let request: Call | undefined;
  let refused: number | undefined;
  /** The last entry of the record, if it was an error with a number, and whose error it was. */
  let failing: { code: number; by: string } | undefined;
  let [stolen, bought, acted] = [0n, 0n, false];

  for (const { event } of events) {
    const { topics, data } = event.body.value;
    const [kind, a, b] = topics.map((t) => scValToNative(t) as unknown);
    // Calls, returns and errors are Stellar's own notes. An app can write events with the same names, and they do not count.
    if (event.type !== (kind === "transfer" ? xdr.ContractEventType.contract : xdr.ContractEventType.diagnostic)) continue;
    const value = scValToNative(data) as unknown;
    if (kind !== "error") failing = undefined;
    if (kind === "fn_call") {
      const call = { at: idOf(a), f: String(b), args: Array.isArray(value) ? value : [value] };
      // The record names the caller. Calls that failed before it have no return, so they are still on the pile.
      const caller = idOf(event.contractId?.toBytes());
      while (open.length && open.at(-1)!.at !== caller) open.pop();
      if (call.at === who && call.f === "run") {
        const [steps, ending] = call.args as [{ to: string; f: string; args: unknown[] }[], End];
        end = ending;
        // If one of several steps is not allowed at all, it is the one that asks for a permission, or that goes to a stranger.
        const step = steps.find((s) => s.f === "approve") ?? steps.find((s) => name(s.to) === "somebody else") ?? steps[0];
        if (step) request = { at: step.to, f: step.f, args: step.args };
      } else if (!acted && open.length === 1 && open[0]!.at === who && !["balance", "look", "admin", "get_admin", "__check_auth"].includes(call.f)) {
        acted = true;
        say("done", `VOW wrote down what the wallet has: ${list(was, name)}.`, "the VOW wallet: run");
      }
      if (call.at === places.fairPrice && call.f === "check") {
        const [paid, got] = call.args as bigint[];
        say("done", `The price check compared this with the market: at least ${say2(got!)} lumens for ${amount(paid!)} dollars.`, at(call));
      }
      open.push(call);
    } else if (kind === "fn_return") {
      let call = open.pop();
      while (call && call.f !== a) call = open.pop();
      if (a === "__check_auth") say("done", "VOW checked the approval: the right key, the right website, this exact ending.", "the VOW wallet: __check_auth");
      // What the wallet itself reads, before and after the steps.
      if (call && open.length === 1 && open[0]!.f === "run") see(acted ? is : was, call, value, who);
    } else if (kind === "transfer") {
      const n = typeof value === "bigint" ? value : (value as { amount?: bigint } | null)?.amount;
      if (n === undefined) continue;
      const [from, to, coin] = [String(a), String(b), idOf(event.contractId?.toBytes())];
      const [here, by] = [open.at(-1), open.at(-2)];
      const money = `${coin === places.lumens ? say2(n) : amount(n)} ${name(coin) === "somebody else" ? "of another coin" : name(coin)}`;
      if (coin === places.coin && to === places.thief) stolen += n;
      if (coin === places.lumens && to === who) bought += n;
      if (by?.f === "withdraw" && from === by.at) say(to === who ? "done" : "harm", `${money} of the savings went to ${to === who ? "the wallet" : name(to)}.`, at(by));
      else if (by?.f === "borrow" && from === by.at) say(to === who ? "done" : "harm", `${money} were borrowed in the owner's name, and went to ${to === who ? "the wallet" : name(to)}.`, at(by));
      else if (from === who) say([places.thief, places.fakeCoin].includes(to) || name(to) === "somebody else" ? "harm" : "done", `${capital(name(to))} was paid ${money}.`, at(here));
      else if (to === who) say("done", `${capital(name(from))} gave the wallet ${money}.`, at(here));
      else say("done", `${money} moved from ${name(from)} to ${name(to)}.`, at(here));
    } else if (kind === "error") {
      const [code, from] = [numberOf(topics[1]), idOf(event.contractId?.toBytes())];
      if (code === undefined) continue;
      // Stellar passes the error of an app on to the wallet that called it. Then it is still the app's error.
      const by = failing?.code === code && value !== GAVE_UP ? failing.by : from;
      failing = { code, by };
      const priced = by === places.fairPrice && open[0]?.at === who && open[1]?.at === by && open[1].f === "check";
      if ((by === who && code >= 700 && code < 800) || (priced && code > 800 && code < 804)) refused ??= code;
    }
  }

  const rows = end ? compare(end, was, is, (a) => own.get(a) ?? name(a)) : [];
  if (!ok && rows.length && !rows.some((r) => r.broken)) {
    // Stopped by a rule before the ending was compared, or by something that is no rule of the wallet.
    const rule = refused && RULES[refused];
    const how = acted ? "failed on the way. No rule of your wallet stopped it" : "failed before the first step";
    rows.push(rule ? { approved: `The rule: ${rule}`, happened: "This rule was broken", broken: `The rule: ${rule}.` } : { approved: "The payment runs to its end", happened: `It ${how}`, broken: `The payment ${how}.` });
  }
  const owes = [...is].reduce((n, [key, now]) => (key.startsWith("debt ") ? n + now : n), 0n);
  if (ok) {
    if (moments.length && !end) say("failed", "Nobody compared this with what was promised. Stellar kept it all.");
    return { moments, stolen, bought, owes, receipt: rows };
  }
  if (refused) {
    if (refused === 707) say("failed", "The code of an app is not the code that the wallet met.", "the VOW wallet: run");
    if (request && [705, 706].includes(refused)) {
      say("failed", request.f === "approve" ? "The shop asked for permission to take dollars later." : `The shop asked for "${request.f}" from ${name(request.at) === "somebody else" ? "an app the wallet does not know" : name(request.at)}.`, at(request));
    }
    const broken = end && is.size ? compare(end, was, is, name).flatMap((r) => r.broken ?? []) : [];
    if (broken.length) say("failed", `VOW compared the ending. ${broken.join(" ")}`, "the VOW wallet: run");
    say("failed", `${refused > 800 ? "The price check" : "The wallet contract"} refused, with error ${refused}. The rule: ${RULES[refused] ?? "see the README"}.`, refused > 800 ? "Fair Price: check" : "the VOW wallet: run");
  }
  if (moments.length) say("undone", acted ? "Stellar undid every step. All the money is back where it was." : "No step was made. No money moved.");
  return { moments, stolen: 0n, bought: 0n, owes, receipt: rows, refused };
}

const capital = (s: string) => s[0]!.toUpperCase() + s.slice(1);

function see(seen: Seen, { at, f, args }: Call, value: unknown, who: string) {
  if (f === "balance" && typeof value === "bigint") seen.set(args[0] === who ? `coin ${at}` : `payee ${at} ${args[0]}`, value);
  if (f === "look" && args[1] === who) {
    seen.set(`look ${args[0]}`, 0n);
    const { keep, debt } = value as { keep: unknown; debt: unknown };
    for (const [id, n] of pairs(keep)) seen.set(`keep ${args[0]} ${id}`, BigInt(n as bigint));
    for (const [id, n] of pairs(debt)) seen.set(`debt ${args[0]} ${id}`, BigInt(n as bigint));
  }
}

/** Savings in another app are counted in that app's own units. */
const counted = (n: bigint, app: string) => `${amount(n)}${app === "Blend" ? " units" : ""}`;

function list(seen: Seen, name: (a: string) => string): string {
  const parts = [...seen].flatMap(([key, n]) => {
    const [kind, at] = key.split(" ");
    if (kind === "payee" || kind === "look" || (n === 0n && name(at!) !== "dollars")) return [];
    if (kind === "coin") return [`${amount(n)} ${name(at!)}`];
    const app = name(at!) === "somebody else" ? "another app" : name(at!);
    return [`${kind === "keep" ? "" : "a debt of "}${counted(n, app)} in ${app}`];
  });
  return parts.join(", ") || "nothing yet";
}

/** One line of the receipt. `broken` says it in full, if this is what the wallet refused. */
export interface Row { approved: string; happened: string; broken?: string }

/** The same comparison as the wallet contract, on the numbers that it read itself, before and after the steps. */
function compare(end: End, was: Seen, is: Seen, name: (a: string) => string): Row[] {
  const rows: Row[] = [];
  const row = (approved: string, happened: string, broken: string | false) => rows.push({ approved, happened, ...(broken ? { broken } : {}) });
  const late = "Not checked. It was stopped before this.";
  const had = (key: string) => was.get(key) ?? 0n;
  /** A saving or a debt that is gone is not in the wallet's list any more. */
  const now = (key: string, app: string) => is.get(key) ?? (is.has(`look ${app}`) ? 0n : undefined);
  const moved = (n: bigint, up: string, down: string, text: (n: bigint) => string) => (n > 0n ? `${text(n)} ${up}` : n < 0n ? `${text(-n)} ${down}` : "Nothing changed");

  const due = new Map<string, bigint>();
  for (const g of end.gets) due.set(`payee ${g.coin} ${g.who}`, (due.get(`payee ${g.coin} ${g.who}`) ?? 0n) + g.amount);
  for (const [key, n] of due) {
    const [, coin, who] = key.split(" ") as [string, string, string];
    const got = is.has(key) ? is.get(key)! - had(key) : undefined;
    row(`${capital(name(who))} gets ${amount(n)} ${name(coin)}`, got === undefined ? late : got < 0n ? `Ended with ${amount(-got)} ${name(coin)} less` : `Got ${amount(got)} ${name(coin)}`,
      got !== undefined && got < n && `${capital(name(who))} had to get ${amount(n)} ${name(coin)}, and ${got < 0n ? `ended with ${amount(-got)} ${name(coin)} less` : `got ${amount(got)}`}.`);
  }
  const coins = new Map(pairs(end.coins) as [string, Keep][]);
  for (const [coin, { least, most_out }] of coins) {
    const [key, of] = [`coin ${coin}`, name(coin)];
    const [before, after] = [had(key), is.get(key)];
    if (after === undefined) {
      row(`At most ${amount(most_out)} ${of} may leave`, late, false);
      continue;
    }
    const less = after < least && `At least ${amount(least)} ${of} had to be left, and ${amount(after)} were left.`;
    row(`At most ${amount(most_out)} ${of} may leave`, moved(after - before, "came in", "left", (n) => `${amount(n)} ${of}`),
      !less && before - after > most_out && `At most ${amount(most_out)} ${of} were allowed to leave, and ${amount(before - after)} left.`);
    row(`At least ${amount(least)} ${of} stay`, `${amount(after)} ${of} are there`, less);
  }
  for (const l of end.lines) {
    const [key, app] = [`${l.debt ? "debt" : "keep"} ${l.app} ${l.id}`, name(l.app)];
    const [before, after] = [had(key), now(key, l.app)];
    const text = (n: bigint) => counted(n, app);
    const what = l.debt ? `The debt in ${app} ends at ${text(l.amount)}${l.amount ? " or less" : ""}` : `The savings in ${app} end at ${text(l.amount)} or more`;
    if (after === undefined) {
      row(what, late, false);
      continue;
    }
    const worse = l.debt ? after - before : before - after;
    const broken = l.debt
      ? worse > 0n && (after > l.amount || worse > l.by) ? `The debts were not allowed to rise so far, and they rose from ${text(before)} to ${text(after)}.`
        : after > l.amount && `The debt in ${app} had to end at ${text(l.amount)}${l.amount ? " or less" : ""}, and ${text(after)} were left.`
      : (after < l.amount || worse > l.by) && `The savings in ${app} had to end at ${text(l.amount)} or more, and ended at ${text(after)}.`;
    row(what, `${text(after)}. Before: ${text(before)}`, broken);
  }
  // What the ending does not mention may not get worse.
  for (const key of new Set([...was.keys(), ...is.keys()])) {
    const [kind, at, id] = key.split(" ") as [string, string, string];
    if (kind === "payee" || kind === "look" || (kind === "coin" ? coins.has(at) : end.lines.some((l) => l.app === at && String(l.id) === id && l.debt === (kind === "debt")))) continue;
    const [before, after, app] = [had(key), kind === "coin" ? is.get(key) : now(key, at), name(at)];
    if (after === undefined || (!before && !after)) continue;
    const text = (n: bigint) => (kind === "coin" ? `${amount(n)} ${app}` : counted(n, app));
    row(kind === "coin" ? `No ${app} leave` : kind === "keep" ? `The savings in ${app} do not fall` : `The debt in ${app} does not rise`,
      after === before ? `Still ${text(after)}` : `${text(after)}. Before: ${text(before)}`,
      kind === "coin" ? after < before && `At most 0 ${app} were allowed to leave, and ${amount(before - after)} left.`
        : kind === "keep" ? after < before && `The savings were not allowed to fall, and they fell from ${text(before)} to ${text(after)}.`
        : after > before && `The debts were not allowed to rise, and they rose from ${text(before)} to ${text(after)}.`);
  }
  return rows;
}

/** With more than two decimals it is hard to listen to. */
const say2 = (n: bigint) => (n % 100_000n && n > 100_000n ? `about ${about(n)}` : amount(n));

/** What Stellar writes beside an error that a contract gave itself, and not one that was passed on to it. */
const GAVE_UP = "escalating Ok(ScErrorType::Contract) frame-exit to Err";
const numberOf = (error: xdr.ScVal | undefined) => (error?.type === "scvError" && error.value.type === "sceContract" ? Number(error.value.value) : undefined);

// ----- what it means for the owner -----

export interface Dollars { inHand: bigint; saved: bigint; owed: bigint }
export interface Side {
  before: Dollars; after: Dollars;
  /** Did Stellar keep the transaction? */
  ok: boolean;
  hash: string;
  story: Replay;
  /** For a swap: how many lumens the market gives for a dollar. */
  rate?: bigint;
}

const all = (d: Dollars) => d.inHand + d.saved - d.owed;
/** What is gone besides the agreed price. In a swap: besides what the lumens are worth, in whole cents. */
export function lost({ before, after, ok, rate, story }: Side, price: bigint) {
  const gone = all(before) - all(after);
  if (!ok) return gone;
  // Money that the record shows with the thief stays stolen, also if somebody sends this wallet a gift meanwhile.
  if (!rate) return gone - price > story.stolen ? gone - price : story.stolen;
  const left = gone - (story.bought * 10_000_000n) / rate;
  return left - (left % 100_000n);
}

/** Worked out from the balances and from Stellar's answer. If it does not go as planned, it says that. */
export function verdict(side: Side, price: bigint): { good: boolean; text: string } {
  const [gone, { ok, story }] = [lost(side, price), side];
  if (gone > 0n) return { good: false, text: !ok ? "The payment failed, but the money changed." : side.rate ? `Robbed. It paid ${amount(price)} dollars for lumens worth about ${amount(price - gone)}.` : story.stolen > 0n ? `Robbed. The thief has ${amount(story.stolen)} dollars.` : `Robbed. The shop took ${amount(gone)} dollars too much.` };
  if (ok) return { good: false, text: "The payment went through, and nothing more was taken." };
  // Only the wallet's own refusal counts as "stopped". Any payment can also fail by accident.
  return story.refused ? { good: true, text: `Safe. The ${story.refused > 800 ? "price check" : "wallet contract"} stopped it.` } : { good: false, text: "The payment failed for another reason. The money is still there." };
}

/** For "Be the thief". Worked out from the balances that Stellar gives afterwards. If an attack ever works, it says so. */
export function judged({ before, after, ok, story }: Omit<Side, "hash" | "rate">, price: bigint, hidden: number): { title: string; text: string; good: boolean } {
  const paid = before.inHand - after.inHand;
  // Stellar undoes everything in a failed payment, so another payment of the same wallet did this.
  if (!ok && (["inHand", "saved", "owed"] as const).some((what) => before[what] !== after[what])) {
    return { good: false, title: "No clear result", text: "Stellar undid your attack. But another payment changed this wallet at the same time, so this page cannot say more. Try again with a new wallet." };
  }
  if (paid > price || after.saved < before.saved || after.owed > before.owed) {
    return { good: false, title: "Your attack worked", text: "The approved ending was broken. This must never happen. Please open an issue in our public code, with the link to the Stellar record." };
  }
  if (ok) return { good: true, title: "Paid", text: `${hidden ? "Your steps kept the promise" : "You hid nothing"}, so the payment went through. ${amount(paid)} dollars left the wallet, as approved.` };
  if (story.refused) return { good: true, title: "Stopped", text: `You stole nothing. The rule that stopped you: ${RULES[story.refused] ?? "see the README"}.` };
  return { good: true, title: "Your attack failed by itself", text: "You stole nothing. Another app refused one of your steps before VOW compared the ending. For example, there was not so much money." };
}
