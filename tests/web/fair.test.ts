// The price check always gets the same numbers as the ending that the owner approves.
import assert from "node:assert/strict";
import { test } from "node:test";
import { xdr } from "@stellar/stellar-sdk";
import config from "../../shared/config.json" with { type: "json" };
import { checkStep, isSwap } from "../../web/wallet/src/fair.ts";
import { replay } from "../../web/wallet/src/replay.ts";
import type { Ending } from "../../web/kit/ending.ts";
import records from "./refused.json" with { type: "json" };

const swap = (out: bigint, least: bigint): Ending => ({
  id: new Uint8Array(32), rules: 1, until: 1n, gets: [], lines: [],
  coins: [[config.lumens, { least, most_out: 0n }], [config.coin, { least: 0n, most_out: out }]],
});

test("the check gets exactly what the ending promises, for a thousand different swaps", () => {
  let seed = 7n;
  const next = (most: bigint) => (seed = (seed * 6_364_136_223_846_793_005n + 1_442_695_040_888_963_407n) % 2n ** 64n) % most;
  for (let i = 0; i < 1000; i++) {
    const [out, had, gain] = [next(10n ** 12n) + 1n, next(10n ** 12n), next(10n ** 12n) + 1n];
    const ending = swap(out, had + gain);
    const { to, f, args } = checkStep(ending, had);
    assert.deepEqual([to, f, args], [config.fairPrice, "check", [{ i128: String(out) }, { i128: String(gain) }]]);
    // Another promise gives another check. There is no second place where the number could be set.
    assert.notDeepEqual(checkStep(swap(out, had + gain + 1n), had).args, args);
    assert.notDeepEqual(checkStep(swap(out + 1n, had + gain), had).args, args);
  }
});

test("only a swap has a price check, and an ending without both coins is refused", () => {
  assert.ok(isSwap({ to: config.swap, f: "swap" }) && isSwap({ to: config.badSwap, f: "swap" }));
  assert.ok(!isSwap({ to: config.coin, f: "swap" }) && !isSwap({ to: config.swap, f: "transfer" }));
  const one = swap(1n, 1n);
  assert.throws(() => checkStep({ ...one, coins: one.coins.slice(0, 1) }, 0n), /not the ending of a swap/);
  assert.throws(() => checkStep({ ...one, coins: one.coins.slice(1) }, 0n), /not the ending of a swap/);
});

test("the refusal counts only if it comes from our price check", () => {
  const why = ({ who, events }: { who: string; events: string[] }, fairPrice = records.places.fairPrice) =>
    replay(events.map((e) => xdr.DiagnosticEvent.fromXdr(e, "base64")), who, false, { ...records.places, fairPrice }).refused;
  assert.equal(why(records.refused["801 price"]), 801);
  assert.equal(why(records.refused["801 price"], config.savings), undefined);
  assert.equal(why(records.refused["704 swap"]), 704);
  assert.equal(why({ ...records.refused["801 price"], events: [] }), undefined);
});
