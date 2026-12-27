import assert from "node:assert/strict";
import { test } from "node:test";
import { bestVoice } from "../../web/wallet/src/speech.ts";

const voice = (name: string, lang: string) => ({ name, lang, localService: true });
const george = voice("Microsoft George - English (United Kingdom)", "en-GB");
const natural = voice("Google US English 5 (Natural)", "en-US");
const kenya = voice("Microsoft Asilia Online (Natural) - English (Kenya)", "en-KE");
const nigeria = voice("Microsoft Ezinne Online (Natural) - English (Nigeria)", "en-NG");

test("the best voice: Nigerian, then African, then natural, then British, never another language", () => {
  const french = voice("Amelie Premium", "fr-FR");
  assert.equal(bestVoice([french, george, natural, kenya, nigeria]), nigeria);
  assert.equal(bestVoice([george, natural, kenya]), kenya);
  assert.equal(bestVoice([george, natural]), natural);
  assert.equal(bestVoice([voice("Samantha", "en_US"), george]), george);
  assert.equal(bestVoice([french]), null);
});
