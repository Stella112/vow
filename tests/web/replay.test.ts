// "See how" and the verdicts, from Stellar's own record of two real testnet payments. No network is needed.
import assert from "node:assert/strict";
import { test } from "node:test";
import { xdr } from "@stellar/stellar-sdk";
import { replay, verdict } from "../../web/wallet/src/replay.ts";
import real from "./robbery.json" with { type: "json" };

const read = (events: string[]) => events.map((e) => xdr.DiagnosticEvent.fromXdr(e, "base64"));
const told = ({ events, who, ok }: { events: string[]; who: string; ok: boolean }) => replay(read(events), who, ok, real.places);
const D = 10_000_000n;
const had = { inHand: 500n * D, saved: 200n * D };
const robbed = { inHand: 450n * D, saved: 0n };

test("the ordinary wallet's record: paid, robbed, and nobody checked", () => {
  const story = told(real.ordinary);
  assert.deepEqual(story.moments.map((m) => [m.what, m.text]), [
    ["done", "The shop took its price: 50 dollars."],
    ["done", "Hidden step: the shop sent 200 dollars of the savings to the thief."],
    ["failed", "Nobody compared this with what was promised. Stellar kept it all."],
  ]);
  assert.equal(story.stolen, 200n * D);
  assert.deepEqual(verdict({ before: had, after: robbed, ok: true, hash: "", story }), { good: false, text: "Robbed. The thief has your 200 dollars." });
});

test("the VOW wallet's record: the same theft, then the check that failed", () => {
  const story = told(real.vow);
  assert.deepEqual(story.moments.map((m) => [m.what, m.text]), [
    ["done", "VOW checked the approval: the right key, the right website, this exact ending."],
    ["done", "VOW wrote down the savings before the payment: 200 dollars."],
    ["done", "The shop took its price: 50 dollars."],
    ["done", "Hidden step: the shop sent 200 dollars of the savings to the thief."],
    ["failed", "VOW looked at the savings again: 0 dollars."],
    ["failed", "The ending is not the one that was approved. The wallet contract stopped with error 704."],
    ["undone", "Stellar undid every step. All the money is back where it was."],
  ]);
  assert.deepEqual([story.stolen, story.refused], [0n, 704]);
  assert.deepEqual(verdict({ before: had, after: had, ok: false, hash: "", story }), { good: true, text: "Stopped. Your money is safe." });
});

test("no kind word without proof", () => {
  const story = told(real.vow);
  const say = (more: object) => verdict({ before: had, after: had, ok: false, hash: "", story, ...more });
  // Failed, but the record shows no refusal by the wallet: that is an accident, not protection.
  assert.deepEqual(say({ story: told({ ...real.vow, events: [] }) }), { good: false, text: "The payment failed for another reason. The money is still there." });
  // VOW itself robbed, or money gone although the payment failed.
  assert.equal(say({ ok: true, after: robbed }).good, false);
  assert.match(say({ ok: true, after: robbed }).text, /^Robbed/);
  assert.equal(say({ after: robbed }).good, false);
  // The scam did nothing.
  assert.deepEqual(say({ ok: true }), { good: false, text: "The payment went through." });
});

test("steps that are not in the record are not told", () => {
  for (const side of [real.ordinary, real.vow]) {
    assert.deepEqual(told({ ...side, events: [] }).moments, []);
    // Somebody else's coin with the same name, or somebody else's savings.
    const other = replay(read(side.events), side.who, side.ok, { ...real.places, coin: real.places.savings });
    assert.ok(!other.moments.some((m) => m.text.includes("thief") || m.text.includes("price")));
    assert.equal(other.stolen, 0n);
  }
});
