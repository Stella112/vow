// "Read my day". Every number must come from the records, and a gap must be said.
process.env.TZ = "Africa/Lagos"; // one hour ahead of Stellar's clock
import assert from "node:assert/strict";
import { test } from "node:test";
import { PARTLY, addsUp, clock, collect, dayName, growth, ledgerOf, loansOf, midnight, movesOf, tellDay, wholeDays, type Found, type Known, type Records, type Stop } from "../../web/wallet/src/day.ts";

const ME = "ME", D = "DOLLARS", L = "LUMENS";
const known: Known = {
  names: new Map([[D, "dollars"], [L, "lumens"], ["SHOP", "Corner Shop"], ["ADA", "Ada"], ["SWAP", "Demo Swap"], ["SAVE", "Demo Savings"]]),
  coins: new Map([[D, 7], [L, 7]]), savings: new Set(["SAVE"]),
};
const NOW = Date.parse("2026-12-28T17:00:00Z"); // six in the evening in Lagos
const LEFT = "You have 460 dollars.";
const id = (ledger: number, n = 0) => `${String(BigInt(ledger) << 32n).padStart(19, "0")}-${String(n).padStart(10, "0")}`;

let ledger = 1000;
const one = (time: string, topics: string[], units: number, coin = D, tx = `tx${ledger + 1}`): Found =>
  ({ id: id(++ledger), tx, at: Date.parse(time), coin, topics, amount: BigInt(Math.round(units * 1e7)) });
const start = (units = 500) => one("2026-12-27T08:00:00Z", ["mint", ME, "VUSD"], units);
const pay = (time: string, who: string, units: number, coin = D, tx?: string) => one(time, ["transfer", ME, who, "VUSD"], units, coin, tx);
const get = (time: string, who: string, units: number, coin = D, tx?: string) => one(time, ["transfer", who, ME, "VUSD"], units, coin, tx);

function records(found: Found[], all = true): Records {
  const moves = movesOf(found, ME);
  const have = new Map([D, L].map((c) => [c, moves.reduce((n, m) => (m.coin === c ? n + m.amount : n), 0n)]));
  return { moves, loans: loansOf(found), have, whole: all && addsUp(moves, have), since: 0 };
}
const tell = (found: Found[], stops: Stop[] = [], day = midnight(NOW), all = true) => tellDay(day, NOW, records(found, all), known, stops, LEFT);

test("a day with nothing", () => {
  assert.deepEqual(tell([start()]), { short: `No money moved. ${LEFT}`, items: [] });
});

test("one payment", () => {
  const day = tell([start(), pay("2026-12-28T09:00:00Z", "SHOP", 50)]);
  assert.equal(day.short, `You made 1 payment. In total, 50 dollars went out. ${LEFT}`);
  assert.deepEqual(day.items.map((i) => i.text), ["At 10 in the morning you paid Corner Shop 50 dollars."]);
});

test("the owner's own example: two payments, money received, one stopped", () => {
  const day = tell([start(), pay("2026-12-28T09:00:00Z", "SHOP", 50), pay("2026-12-28T13:00:00Z", "ADA", 20), get("2026-12-28T14:05:00Z", "STRANGER", 30)],
    [{ at: Date.parse("2026-12-28T12:00:00Z"), why: "It tried to empty the savings." }]);
  assert.equal(day.short, `You made 2 payments. Money came in once. In total, 70 dollars went out, and 30 dollars came in. 1 payment was stopped on this phone, and you lost nothing. ${LEFT}`);
  assert.deepEqual(day.items.map((i) => i.text), [
    "At 10 in the morning you paid Corner Shop 50 dollars.",
    "At 1 in the afternoon a payment was stopped, on this phone. It tried to empty the savings.",
    "At 2 in the afternoon you paid Ada 20 dollars.",
    "At 3:05 in the afternoon you received 30 dollars from somebody new.",
  ]);
});

test("a swap is one thing, and not a payment", () => {
  const day = tell([start(), pay("2026-12-28T09:00:00Z", "SWAP", 50, D, "swap"), get("2026-12-28T09:00:00Z", "SWAP", 420.1234567, L, "swap")]);
  assert.equal(day.short, `You swapped 50 dollars for about 420.12 lumens. ${LEFT}`);
  assert.deepEqual(day.items.map((i) => i.text), ["At 10 in the morning you swapped 50 dollars for about 420.12 lumens."]);
});

test("savings are not spending", () => {
  const day = tell([start(), pay("2026-12-28T09:00:00Z", "SAVE", 200), get("2026-12-28T10:30:00Z", "SAVE", 20)]);
  assert.equal(day.short, `You put 200 dollars in savings. You took 20 dollars out of savings. ${LEFT}`);
  assert.deepEqual(day.items.map((i) => i.text), ["At 10 in the morning you put 200 dollars in Demo Savings.", "At 11:30 in the morning you took 20 dollars out of Demo Savings."]);
});

test("the same payee twice, in two transactions and in one", () => {
  const twice = [start(), pay("2026-12-28T09:00:00Z", "SHOP", 50), pay("2026-12-28T09:00:05Z", "SHOP", 50)];
  assert.equal(tell(twice).short, `You made 2 payments. In total, 100 dollars went out. ${LEFT}`);
  assert.equal(tell(twice).items.length, 2);
  const once = [start(), pay("2026-12-28T09:00:00Z", "SHOP", 50, D, "same"), pay("2026-12-28T09:00:00Z", "SHOP", 5, D, "same")];
  assert.deepEqual(tell(once).items.map((i) => i.text), ["At 10 in the morning you paid Corner Shop 55 dollars."]);
});

test("one minute before and after midnight, on this phone's clock", () => {
  // Midnight in Lagos is 23:00 on Stellar's clock.
  const found = [start(), pay("2026-12-27T22:59:00Z", "SHOP", 1), pay("2026-12-27T23:01:00Z", "ADA", 2)];
  assert.deepEqual(tell(found).items.map((i) => i.text), ["At 12:01 at night you paid Ada 2 dollars."]);
  const before = tell(found, [], midnight(NOW, -1));
  assert.deepEqual(before.items.map((i) => i.text), ["At 9 in the morning you received 500 dollars, newly made.", "At 11:59 at night you paid Corner Shop 1 dollars."]);
  assert.equal(before.short, "You made 1 payment. Money came in once. In total, 1 dollars went out, and 500 dollars came in. At the end of that day you had 499 dollars in your wallet.");
});

test("names of days, and only days that Stellar still knows from their start", () => {
  assert.equal(dayName(midnight(NOW), NOW), "Today, Monday 28 December");
  assert.equal(dayName(midnight(NOW, -1), NOW), "Yesterday, Sunday 27 December");
  assert.equal(dayName(midnight(NOW, -2), NOW), "Saturday 26 December");
  const days = wholeDays(NOW, Date.parse("2026-12-21T16:37:00Z"));
  assert.equal(days.length, 7);
  assert.equal(dayName(days.at(-1)!, NOW), "Tuesday 22 December");
  assert.equal(wholeDays(NOW, midnight(NOW) + 1).length, 0);
  assert.deepEqual([0, 4, 5, 11, 12, 16, 17, 20, 21].map((h) => clock(new Date(2026, 11, 28, h).getTime())), [
    "12 at night", "4 at night", "5 in the morning", "11 in the morning", "12 in the afternoon", "4 in the afternoon", "5 in the evening", "8 in the evening", "9 at night"]);
});

/** A pretend server that behaves like Stellar's: 10,000 ledgers for each question, and `limit` records for each answer. */
function server(found: Found[], newest: number, limit: number) {
  let asked = 0;
  const ask = async (from: number | string, end: number) => {
    asked++;
    const after = typeof from === "string" ? from : id(from - 1, 4294967295);
    const stop = typeof from === "string" ? ledgerOf(from) + 10_000 : end;
    const some = found.filter((e) => e.id > after && ledgerOf(e.id) < Math.min(stop, newest + 1)).slice(0, limit);
    const full = some.length === limit;
    return { events: some, full, cursor: full ? some.at(-1)!.id : id(Math.min(stop - 1, newest), 4294967295) };
  };
  return { ask, asked: () => asked };
}
const many = (n: number, from: number, step: number): Found[] =>
  Array.from({ length: n }, (_, i) => ({ id: id(from + i * step), tx: `t${i}`, at: 0, coin: D, topics: ["mint", ME], amount: 1n }));

test("more records than one page, and more ledgers than one question", async () => {
  const found = many(250, 5, 140); // 35,000 ledgers
  const s = server(found, 40_000, 30);
  const got = await collect(s.ask, 1, 40_000, undefined, 1);
  assert.equal(got.all, true);
  assert.deepEqual(new Set(got.found.map((e) => e.id)), new Set(found.map((e) => e.id)));
  assert.ok(s.asked() > 250 / 30);
  // Many records in the very last ledger, exactly filling a page.
  const last = Array.from({ length: 60 }, (_, i): Found => ({ ...found[0]!, id: id(40_000, i) }));
  assert.equal((await collect(server(last, 40_000, 30).ask, 1, 40_000, undefined, 1)).found.length, 60);
});

test("a server that returns only part, or is behind, or fails, is not believed", async () => {
  const found = many(100, 5, 350);
  assert.equal((await collect(server(found, 33_000, 30).ask, 1, 40_000, undefined, 1)).all, false);
  const whole = server(found, 40_000, 30);
  const broken = await collect(async (from, end) => { if (end === 20_001) throw new Error("no answer"); return whole.ask(from, end); }, 1, 40_000, undefined, 1);
  assert.equal(broken.all, false);
  assert.ok(broken.found.length < 100);
});

test("a missing record is found by adding up, and said first", () => {
  const found = [start(), pay("2026-12-28T09:00:00Z", "SHOP", 50), pay("2026-12-28T13:00:00Z", "ADA", 20)];
  const { have } = records(found);
  const moves = movesOf([found[0]!, found[1]!], ME);
  assert.equal(addsUp(moves, have), false);
  const day = tellDay(midnight(NOW), NOW, { moves, loans: [], have, whole: false, since: 0 }, known, [], LEFT);
  assert.ok(day.short.startsWith(PARTLY));
  // And no end-of-day balance is worked out from records that are not whole.
  assert.doesNotMatch(tell([start()], [], midnight(NOW, -1), false).short, /At the end of that day/);
});

test("other kinds of records: to myself, burned, taken back, and an unknown kind", () => {
  const moves = movesOf([one("2026-12-28T09:00:00Z", ["transfer", ME, ME], 5), one("2026-12-28T09:00:00Z", ["burn", ME], 1), one("2026-12-28T09:00:00Z", ["clawback", ME], 2), one("2026-12-28T09:00:00Z", ["approve", ME, "X"], 9)], ME);
  assert.deepEqual(moves.map((m) => m.amount), [-10_000_000n, -20_000_000n]);
});

test("growth of savings needs whole records", () => {
  const found = [get("2026-12-28T09:00:00Z", "X", 100, L), pay("2026-12-28T10:00:00Z", "SAVE", 50, L), get("2026-12-28T11:00:00Z", "SAVE", 20, L)];
  assert.equal(growth(records(found), "SAVE", L, 300_000_123n), 123n);
  assert.equal(growth(records(found, false), "SAVE", L, 300_000_123n), null);
});

test("a loan is not savings: borrowed, paid back, closed with a little back, and saving in the same transaction", () => {
  // The shapes are those of real transactions with Blend, in deployments/loan.json.
  const loan = (time: string, what: "borrow" | "repay", units: number, tx: string): Found => one(time, [what, L, ME], units, "SAVE", tx);
  const found = [
    get("2026-12-28T08:00:00Z", "X", 100, L), pay("2026-12-28T09:00:00Z", "SAVE", 60, L),
    loan("2026-12-28T10:00:00Z", "borrow", 20, "b"), get("2026-12-28T10:00:00Z", "SAVE", 20, L, "b"),
    loan("2026-12-28T11:00:00Z", "repay", 5, "r"), pay("2026-12-28T11:00:00Z", "SAVE", 5, L, "r"),
    loan("2026-12-28T12:00:00Z", "repay", 15.01, "c"), pay("2026-12-28T12:00:00Z", "SAVE", 15.03, L, "c"), get("2026-12-28T12:00:00Z", "SAVE", 0.02, L, "c"),
    loan("2026-12-28T13:00:00Z", "borrow", 7, "m"), get("2026-12-28T13:00:00Z", "SAVE", 7, L, "m"), pay("2026-12-28T13:00:00Z", "SAVE", 3, L, "m"),
  ];
  const day = tell(found);
  assert.ok(day.short.includes("You put 63 lumens in savings. You borrowed 27 lumens. You paid back 20.01 lumens of a loan."), day.short);
  assert.deepEqual(day.items.slice(2).map((i) => i.text), [
    "At 11 in the morning you borrowed 20 lumens from Demo Savings.", "At 12 in the afternoon you paid back 5 lumens to Demo Savings.",
    "At 1 in the afternoon you paid back 15.01 lumens to Demo Savings.", "At 2 in the afternoon you borrowed 7 lumens from Demo Savings.", "At 2 in the afternoon you put 3 lumens in Demo Savings.",
  ]);
  // Savings grow by what they are worth more than was put in. The loan does not count as putting in or taking out.
  assert.equal(growth(records(found), "SAVE", L, 630_000_400n), 400n);
});
