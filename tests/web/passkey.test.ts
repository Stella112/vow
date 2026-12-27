import assert from "node:assert/strict";
import { generateKeyPairSync, sign, verify } from "node:crypto";
import { test } from "node:test";
import { derToRaw, rawKey } from "../../web/wallet/src/passkey.ts";

const N = 0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551n;
const big = (b: Uint8Array) => BigInt(`0x${Buffer.from(b).toString("hex")}`);

test("DER becomes 64 bytes with a low S, high-S and short values included", () => {
  const { privateKey, publicKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
  let high = 0, short = 0;
  for (let i = 0; i < 3000; i++) {
    const message = Buffer.from(`message ${i}`);
    const der = sign("sha256", message, privateKey);
    if (der.length < 70) short++;
    const raw = derToRaw(new Uint8Array(der));
    if (big(der.subarray(-der[der[3]! + 5]!)) > N / 2n) high++;
    const s = big(raw.subarray(32));
    assert.equal(raw.length, 64);
    assert.ok(s <= N / 2n);
    assert.ok(verify("sha256", message, { key: publicKey, dsaEncoding: "ieee-p1363" }, raw));
  }
  assert.ok(high > 1000 && short > 0, `high-S ${high}, short ${short}`);
});

test("broken DER is refused", () => {
  const good = [0x30, 6, 2, 1, 5, 2, 1, 7];
  assert.equal(derToRaw(Uint8Array.from(good)).length, 64);
  const bad = [[], [0x30], [0x31, ...good.slice(1)], [...good, 0], good.slice(0, 7), [0x30, 6, 2, 1, 0, 2, 1, 7], [0x30, 6, 2, 9, 5, 2, 1, 7], [0x30, 3, 2, 1, 5]];
  for (const b of bad) assert.throws(() => derToRaw(Uint8Array.from(b)), JSON.stringify(b));
});

test("the raw key is 65 bytes starting with 04", () => {
  const spki = generateKeyPairSync("ec", { namedCurve: "P-256" }).publicKey.export({ type: "spki", format: "der" });
  const key = rawKey(new Uint8Array(spki));
  assert.equal(key.length, 65);
  assert.equal(key[0], 4);
  assert.throws(() => rawKey(new Uint8Array(65)));
});
