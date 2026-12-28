// "See how it was stopped" and the verdicts, from Stellar's own records of real testnet payments. No network is needed.
import assert from "node:assert/strict";
import { test } from "node:test";
import { xdr } from "@stellar/stellar-sdk";
import { judged, lost, replay, verdict } from "../../web/wallet/src/replay.ts";
import pair from "../../web/wallet/src/recorded.json" with { type: "json" };
import records from "./refused.json" with { type: "json" };

const { places, refused, paid } = records;
const read = (events: string[]) => events.map((e) => xdr.DiagnosticEvent.fromXdr(e, "base64"));
const D = 10_000_000n;
const PRICE = 50n * D;
const had = { inHand: 500n * D, saved: 200n * D, owed: 0n };
const robbed = { inHand: 450n * D, saved: 0n, owed: 0n };
const ordinary = replay(read(pair.ordinary.events), pair.ordinary.address, true, places);
const vow = replay(read(pair.vow.events), pair.vow.address, false, places);
const APPROVED = ["done", "VOW checked the approval: the right key, the right website, this exact ending."];
const UNDONE = ["undone", "Stellar undid every step. All the money is back where it was."];

test("the ordinary wallet's record: paid, robbed, and nobody checked", () => {
  assert.deepEqual(ordinary.moments.map((m) => [m.what, m.text, m.where]), [
    ["done", "Lucky Shop was paid 50 dollars.", "dollars: transfer"],
    ["harm", "200 dollars of the savings went to the thief.", "Demo Savings: withdraw"],
    ["failed", "Nobody compared this with what was promised. Stellar kept it all.", undefined],
  ]);
  assert.equal(ordinary.stolen, 200n * D);
  const side = { before: had, after: robbed, ok: true, hash: "", story: ordinary };
  assert.deepEqual([verdict(side, PRICE), lost(side, PRICE)], [{ good: false, text: "Robbed. The thief has 200 dollars." }, 200n * D]);
});

test("the VOW wallet's record: the same theft, then the check that failed", () => {
  assert.deepEqual(vow.moments.map((m) => [m.what, m.text]), [
    APPROVED,
    ["done", "VOW wrote down what the wallet has: 500 dollars, 200 in Demo Savings."],
    ["done", "Lucky Shop was paid 50 dollars."],
    ["harm", "200 dollars of the savings went to the thief."],
    ["failed", "VOW compared the ending. The savings were not allowed to fall, and they fell from 200 to 0."],
    ["failed", "The wallet contract refused, with error 704. The rule: the ending must be the one that was approved."],
    UNDONE,
  ]);
  assert.deepEqual([vow.stolen, vow.refused], [0n, 704]);
  const side = { before: had, after: had, ok: false, hash: "", story: vow };
  assert.deepEqual([verdict(side, PRICE), lost(side, PRICE)], [{ good: true, text: "Safe. The wallet contract stopped it." }, 0n]);
});

test("every kind of real refusal names what happened and the rule", () => {
  const failed = Object.fromEntries(Object.entries(refused).map(([name, r]) => {
    const { moments } = replay(read(r.events), r.who, false, places);
    assert.deepEqual([moments[0]!.what, moments[0]!.text], APPROVED);
    assert.equal(moments.at(-1)!.what, "undone");
    return [name, moments.filter((m) => m.what === "failed").map((m) => m.text)];
  }));
  const no = (code: number, rule: string) => `The wallet contract refused, with error ${code}. The rule: ${rule}.`;
  const ending = no(704, "the ending must be the one that was approved");
  assert.deepEqual(failed["704 checkout1"], ["VOW compared the ending. At least 400 dollars had to be left, and 300 were left.", ending]);
  assert.deepEqual(failed["704 checkout3"], ["VOW compared the ending. The savings were not allowed to fall, and they fell from 200 to 100.", ending]);
  assert.deepEqual(failed["704 checkout4"], ["VOW compared the ending. The debts were not allowed to rise, and they rose from 0 to 100.", ending]);
  assert.deepEqual(failed["719 checkout1"], ["VOW compared the ending. At most 50 dollars were allowed to leave, and 150 left.", no(719, "no more may leave than was approved")]);
  assert.deepEqual(failed["707 checkout"], ["The code of an app is not the code that the wallet met.", no(707, "an app may not change its code")]);
  // Paid back exactly what was borrowed: the interest of a minute was still owed.
  assert.deepEqual(failed["704 loan"], ["VOW compared the ending. The debt in Blend had to end at 0 units, and 0.0000341 units were left.", ending]);
  assert.equal(replay(read(refused["704 loan"].events), refused["704 loan"].who, false, places).owes, 341n);
  for (const other of ["704 swap", "704 blend"]) {
    assert.match(failed[other]![0]!, /^VOW compared the ending\. ./);
    assert.equal(failed[other]!.at(-1), ending);
  }
  assert.deepEqual(failed["801 price"], ["The price check refused, with error 801. The rule: a swap may not be more than 2 percent worse than the market."]);
});

test("a swap at a terrible price: bought, compared with the market, and undone", () => {
  const r = refused["801 price"];
  const { moments, refused: code } = replay(read(r.events), r.who, false, places);
  assert.equal(code, 801);
  const texts = moments.map((m) => m.text);
  assert.deepEqual(texts[0], APPROVED[1]);
  assert.match(texts[1]!, /^VOW wrote down what the wallet has: 480 dollars/);
  assert.equal(texts[2], "Lucky Swap was paid 20 dollars.");
  assert.match(texts[3]!, /^Lucky Swap gave the wallet (about )?18\.\d+ lumens\.$/);
  assert.match(texts[4]!, /^The price check compared this with the market: at least (about )?18\.\d+ lumens for 20 dollars\.$/);
  assert.equal(moments.at(-2)!.where, "Fair Price: check");
  assert.equal(moments.at(-1)!.text, UNDONE[1]);
  // The same number from any other contract is not our price check.
  assert.equal(replay(read(r.events), r.who, false, { ...places, fairPrice: places.savings }).refused, undefined);
  const side = { before: had, after: had, ok: false, hash: "", rate: 90n * D, story: replay(read(r.events), r.who, false, places) };
  assert.deepEqual(verdict(side, PRICE), { good: true, text: "Safe. The price check stopped it." });
  // An ordinary wallet that got a tenth of the lumens.
  const paid = { ...side, ok: true, after: { ...had, inHand: 450n * D }, rate: 10n * D, story: { moments: [], stolen: 0n, bought: 50n * D, owes: 0n, receipt: [] } };
  assert.deepEqual([lost(paid, PRICE), verdict(paid, PRICE).text], [45n * D, "Robbed. It paid 50 dollars for lumens worth about 5."]);
});

test("be the thief: the verdict comes from the money, and a broken ending is never hidden", () => {
  const say = (more: object, hidden = 1) => judged({ before: had, after: had, ok: false, story: vow, ...more }, PRICE, hidden);
  assert.deepEqual([say({}).title, say({}).text], ["Stopped", "You stole nothing. The rule that stopped you: the ending must be the one that was approved."]);
  const paid = { ...had, inHand: 450n * D };
  assert.equal(say({ ok: true, after: paid }, 0).text, "You hid nothing, so the payment went through. 50 dollars left the wallet, as approved.");
  assert.equal(say({ ok: true, after: paid }).text, "Your steps kept the promise, so the payment went through. 50 dollars left the wallet, as approved.");
  assert.equal(say({ story: { moments: [], stolen: 0n, bought: 0n, owes: 0n } }).title, "Your attack failed by itself");
  const broken = [{ ok: true, after: { ...paid, inHand: paid.inHand - 1n } }, { ok: true, after: { ...paid, saved: had.saved - 1n } }, { ok: true, after: { ...paid, owed: 1n } }];
  for (const more of broken) assert.deepEqual([say(more).good, say(more).title], [false, "Your attack worked"]);
  // Stellar undoes everything in a failed payment. If the money changed all the same, another payment did it, and the page blames nobody.
  for (const after of [paid, { ...had, saved: had.saved - 1n }, { ...had, owed: 1n }]) assert.deepEqual([say({ after }).good, say({ after }).title], [false, "No clear result"]);
});

test("no kind word without proof", () => {
  const say = (more: object) => verdict({ before: had, after: had, ok: false, hash: "", story: vow, ...more }, PRICE);
  // Failed, but the record shows no refusal by the wallet: that is an accident, not protection.
  assert.deepEqual(say({ story: replay([], pair.vow.address, false, places) }), { good: false, text: "The payment failed for another reason. The money is still there." });
  // VOW itself robbed, or money gone although the payment failed, or a new debt.
  for (const more of [{ ok: true, after: robbed }, { after: robbed }, { after: { ...had, owed: 1n } }]) assert.equal(say(more).good, false);
  assert.match(say({ ok: true, after: robbed }).text, /^Robbed/);
  assert.match(say({ ok: true, after: { ...had, inHand: 350n * D } }).text, /^Robbed. The shop took 100 dollars too much/);
  // A gift of 300 dollars at the same moment does not hide what the thief got.
  assert.equal(say({ ok: true, after: { ...robbed, inHand: 750n * D }, story: ordinary }).text, "Robbed. The thief has 200 dollars.");
  // The scam did nothing.
  assert.deepEqual(say({ ok: true, after: { ...had, inHand: 450n * D } }), { good: false, text: "The payment went through, and nothing more was taken." });
});

test("steps that are not in the record are not told", () => {
  for (const side of [pair.ordinary, pair.vow]) {
    assert.deepEqual(replay([], side.address, side.ok, places).moments, []);
    // Somebody else's coin with the same name.
    const other = replay(read(side.events), side.address, side.ok, { ...places, coin: places.lumens, lumens: places.coin });
    assert.equal(other.stolen, 0n);
    assert.ok(!other.moments.some((m) => m.text.includes("dollars")));
  }
});

test("the receipt of a paid loan: every line of the ending, and what the wallet contract read", () => {
  const { who, events } = paid["loan closed"];
  assert.deepEqual(replay(read(events), who, true, places).receipt, [
    { approved: "At most 0.01 lumens may leave", happened: "0.0003484 lumens left" },
    { approved: "At least 49.99 lumens stay", happened: "49.9996516 lumens are there" },
    { approved: "The debt in Blend ends at 0 units", happened: "0 units. Before: 0.0000681 units" },
    { approved: "The savings in Blend do not fall", happened: "Still 41.7342839 units" },
  ]);
});

test("the receipt of a refused payment names the line that failed, and does not guess the rest", () => {
  const rows = (name: keyof typeof refused, own?: Map<string, string>) => replay(read(refused[name].events), refused[name].who, false, places, own).receipt;
  for (const name of Object.keys(refused) as (keyof typeof refused)[]) assert.equal(rows(name).filter((r) => r.broken).length, 1, name);
  assert.deepEqual(rows("704 loan")[2], { approved: "The debt in Blend ends at 0 units", happened: "0.0000341 units. Before: 19.5494868 units", broken: "The debt in Blend had to end at 0 units, and 0.0000341 units were left." });
  assert.deepEqual(rows("704 checkout3").map((r) => r.happened), ["Not checked. It was stopped before this.", "50 dollars left", "400 dollars are there", "100. Before: 200"]);
  // Stopped before anything was compared: then only the rule is known.
  assert.deepEqual(rows("707 checkout").at(-1), { approved: "The rule: an app may not change its code", happened: "This rule was broken", broken: "The rule: an app may not change its code." });
  // The owner's own names, as in the sentence that was approved.
  assert.equal(rows("704 checkout1", new Map([[places.scamShop, "Aunty's shop"]]))[0]!.approved, "Aunty's shop gets 50 dollars");
  // Without Stellar's record there is no receipt.
  assert.deepEqual(replay([], "", true, places).receipt, []);
});
