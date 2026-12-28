import assert from "node:assert/strict";
import test from "node:test";
import { soundsLike } from "../../web/wallet/src/names.ts";

test("names that sound alike are noticed", () => {
  for (const [a, b] of [["Ada", "Adah"], ["Chidi", "Chidy"], ["Stephen", "Stefen"], ["Kemi", "Cemi"], ["Ngozi", "Ngosi"], ["Bisi", "Bisii"], ["Oluwaseun", "Oluwasuen"], ["Ada Obi", "Ada-Obi"], ["Corner Shop", "Corner Shopp"], ["Zainab", "Zaynab"]] as const) {
    assert.equal(soundsLike(a, ["Emeka", b]), b, `${a} and ${b}`);
  }
});

test("clearly different names give no warning", () => {
  for (const [a, b] of [["Ada", "Bola"], ["Chidi", "Emeka"], ["Tunde", "Kemi"], ["Ngozi", "Funmi"], ["Al", "Bo"], ["Ada", "Demo Savings"]] as const) {
    assert.equal(soundsLike(a, [b]), undefined, `${a} and ${b}`);
  }
});
