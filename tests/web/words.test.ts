import assert from "node:assert/strict";
import { test } from "node:test";
import { amount, owing, parseAmount, sentence } from "../../web/wallet/src/words.ts";

test("amounts are exact, from 0 to the largest i128", () => {
  const largest = 2n ** 127n - 1n;
  const cases: [bigint, string][] = [[0n, "0"], [1n, "0.0000001"], [500_000_000n, "50"], [500_000_001n, "50.0000001"], [5_000_000n, "0.5"], [largest, "17014118346046923173168730371588.4105727"]];
  for (const [n, text] of cases) assert.equal(amount(n), text);
  assert.equal(amount(1234n, 2), "12.34");
});

test("a debt is never said smaller than it is", () => {
  assert.deepEqual([3484n, 100_000n, 1000002787n, 200_000_000n].map(owing), ["0.0003484", "0.01", "100.01", "20"]);
});

test("typed amounts: plain numbers only", () => {
  assert.equal(parseAmount(" 50 "), 500_000_000n);
  assert.equal(parseAmount("0.0000001"), 1n);
  assert.equal(parseAmount("0"), 0n);
  for (const bad of ["", "-5", "1e3", "1,000", "0.00000001", "50 dollars", "0x10", ".5", "5.", "٥٠"]) assert.equal(parseAmount(bad), null, bad);
});

test("the sentence from the plan", () => {
  const end = {
    id: new Uint8Array(32), rules: 1, until: 0n, lines: [],
    coins: [["USD", { least: 4_500_000_000n, most_out: 500_000_000n }]] as [string, { least: bigint; most_out: bigint }][],
    gets: [{ coin: "USD", who: "ADA", amount: 500_000_000n }],
  };
  const names: Record<string, string> = { USD: "dollars", ADA: "Ada" };
  assert.equal(sentence(end, (a) => names[a]!), "Ada gets 50 dollars. You pay at most 50 dollars and keep at least 450. Nothing else changes.");
});
