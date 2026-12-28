// web/kit/ending.ts gives the very bytes that real wallets approved on Stellar testnet. No network is needed.
import assert from "node:assert/strict";
import { test } from "node:test";
import { contract, scValToNative, xdr } from "@stellar/stellar-sdk";
import config from "../../shared/config.json" with { type: "json" };
import { closeDebt, debtAtMost, ending, keepAtLeast, mostOut, pays, savingsAtLeast, type Condition } from "../../web/kit/ending.ts";
import { sentence } from "../../web/wallet/src/words.ts";
import records from "./refused.json" with { type: "json" };

const U = 10_000_000n;
const { places, refused, paid } = records;
const spec = new contract.Spec(config.walletSpec);
const bytes = (end: object) => spec.funcArgsToScVals("run", { steps: [], end })[1]!.toXdr("base64");

/** The ending inside a payment that is on Stellar, as bytes. */
function onStellar(events: string[]) {
  for (const e of events) {
    const { topics, data } = xdr.DiagnosticEvent.fromXdr(e, "base64").event.body.value;
    if (scValToNative(topics[0]!) === "fn_call" && scValToNative(topics[2]!) === "run") return (data.value as xdr.ScVal[])[1]!;
  }
  throw new Error("No ending in this record");
}
const field = (v: xdr.ScVal, name: string) => scValToNative((v.value as xdr.ScMapEntry[]).find((m) => scValToNative(m.key) === name)!.val);

const { coin, lumens, savings, blendPool } = places;
/** What each of these payments promised, said with the kit. */
const PROMISED: [string, { events: string[] }, ...Condition[]][] = [
  ["a shop", refused["704 checkout1"], pays(places.scamShop, coin, 50n * U), mostOut(coin, 50n * U), keepAtLeast(coin, 400n * U)],
  // The coins are written here in the other order. The kit puts them right.
  ["a swap", refused["704 swap"], keepAtLeast(lumens, 2985n * U / 10n), mostOut(lumens, 0n), mostOut(coin, 50n * U), keepAtLeast(coin, 350n * U)],
  ["a loan that must end at 0", refused["704 loan"], mostOut(lumens, 100n * U), keepAtLeast(lumens, 50n * U), closeDebt(blendPool)],
  ["a loan that did", paid["loan closed"], mostOut(lumens, U / 100n), keepAtLeast(lumens, 50n * U - U / 100n), closeDebt(blendPool)],
];

test("the kit gives the same bytes as the payments on Stellar", () => {
  for (const [name, { events }, ...conditions] of PROMISED) {
    const real = onStellar(events);
    const mine = ending({ id: field(real, "id"), rules: field(real, "rules"), until: field(real, "until") }, ...conditions);
    assert.equal(bytes(mine), real.toXdr("base64"), name);
  }
});

const head = { id: new Uint8Array(32), rules: 1, until: 9n };
test("savings and debts: each part lands where the contract reads it", () => {
  const end = ending(head, mostOut(coin, 0n), keepAtLeast(coin, 5n), savingsAtLeast(savings, 200n * U), debtAtMost(blendPool, 3n * U, { id: 2, riseBy: U }));
  assert.deepEqual(end.lines, [{ app: savings, id: 0, debt: false, amount: 200n * U, by: 0n }, { app: blendPool, id: 2, debt: true, amount: 3n * U, by: U }]);
  assert.equal(sentence(end, (a) => (a === coin ? "dollars" : a === savings ? "Demo Savings" : "Blend")),
    "You pay at most 0 dollars and keep at least 0.0000005. Your savings number 0 in Demo Savings end at 200 units or more, and fall by at most 0 units. Your debt number 2 in Blend ends at 3 units or less, and rises by at most 1 units. Nothing else changes.");
});

test("an ending with a gap is refused, never filled in", () => {
  assert.throws(() => ending(head, mostOut(coin, U)), /needs both/);
  assert.throws(() => ending(head, keepAtLeast(coin, U)), /needs both/);
  assert.throws(() => ending(head, mostOut(coin, U), mostOut(coin, 2n * U), keepAtLeast(coin, 0n)), /twice/);
  assert.throws(() => ending(head, closeDebt(blendPool), debtAtMost(blendPool, U)), /twice/);
  assert.throws(() => ending(head, pays(places.thief, coin, -1n)), /below zero/);
});
