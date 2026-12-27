import assert from "node:assert/strict";
import { test } from "node:test";
import { again } from "../../shared/again.ts";

test("a busy or lost answer is asked for again, a real answer is not", async () => {
  let n = 0;
  assert.equal(await again(async () => { if (++n < 3) throw new Error("connection lost"); return 7; }, 1), 7);
  assert.equal(n, 3);
  n = 0;
  assert.deepEqual(await again(async () => (++n === 1 ? { error: "preflight queue full; retry later" } : { error: "Error(Contract, #704)" }), 1), { error: "Error(Contract, #704)" });
  assert.equal(n, 2);
  n = 0;
  await assert.rejects(again(async () => { n++; throw new Error("down"); }, 1), /down/);
  assert.equal(n, 4);
});
