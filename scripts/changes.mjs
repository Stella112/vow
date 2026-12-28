// Names and a lost phone on Stellar TESTNET, on a wallet whose waits are 20 seconds instead of
// days, so that the whole story can be shown. Passkeys and the recovery person are SIMULATED.
import { generateKeyPairSync, randomBytes } from "node:crypto";
import { writeFileSync } from "node:fs";
import { Asset, scValToNative } from "@stellar/stellar-sdk";
import {
  LINK, NETWORK, ORIGIN, SITE, U, addr, app, approved, call, create, i128, loadKeys, pay, publicKey, read, say, send, sha256, spec,
} from "./lib.mjs";

const WAIT = 20n;
const k = loadKeys();
const usd = new Asset("VUSD", k.issuer.publicKey()).contractId(NETWORK);
const ada = k.thief.publicKey(); // any account that can hold the test coin
const walletSpec = spec("wallet");
const wallet = await create(k.deployer, "wallet", walletSpec.funcArgsToScVals("__constructor", {
  owner: publicKey(k.owner), partner: undefined, names: [], apps: [app(usd, "dollars", ["transfer"], true)],
  setup: { site: sha256(SITE), origin: Buffer.from(ORIGIN), recovery: k.recovery.publicKey(), change_wait: WAIT, recovery_wait: WAIT },
}));
await send(k.issuer, call(usd, "mint", [addr(wallet), i128(100n * U)]));

const w = { id: wallet, spec: walletSpec, owner: k.owner, payer: k.deployer };
const steps = [];
const record = (name, done) => { steps.push({ name, link: LINK + done.hash }); say(`   ${name}\n     ${LINK}${done.hash}`); };
const worked = (name, done) => {
  if (done.status !== "SUCCESS") throw new Error(`${name} failed ${LINK}${done.hash}`);
  record(name, done);
  return done;
};
/** A call that must fail in the dry run for this reason. Nothing is sent. */
async function refused(name, why, run) {
  const error = await run().then(() => "it went through", (e) => e.message);
  if (!error.includes(`Error(Contract, #${why})`)) throw new Error(`${name}: expected ${why}, got ${error}`);
  steps.push({ name, result: `refused in the dry run, error ${why}, nothing sent` });
  say(`   ${name}: refused, error ${why}`);
}
const waitOver = () => new Promise((r) => setTimeout(r, (Number(WAIT) + 8) * 1000));
const plain = (f, args = {}) => call(wallet, f, walletSpec.funcArgsToScVals(f, args));
const payAda = async (owner) => pay({ ...w, owner }, [{ to: usd, f: "transfer", args: [addr(wallet), addr(ada), i128(U)], may: [] }], await ending());
async function ending() {
  const have = await read(k.deployer, usd, "balance", [addr(wallet)]);
  return {
    id: randomBytes(32), rules: await read(k.deployer, wallet, "rules", []), coins: [[usd, { least: have - U, most_out: U }]],
    gets: [{ coin: usd, who: ada, amount: U }], lines: [], until: BigInt(Math.floor(Date.now() / 1000) + 240),
  };
}
const sentence = async () => read(k.deployer, wallet, "say", walletSpec.funcArgsToScVals("say", { end: await ending() }));

say("1. A name");
const change = { tag: "AddName", values: [{ who: ada, name: "Ada" }] };
const [stranger, heard] = [await sentence(), await read(k.deployer, wallet, "say_change", walletSpec.funcArgsToScVals("say_change", { change }))];
say(`   before: "${stranger}"\n   change: "${heard}"`);
const first = scValToNative(worked("The owner proposes the name Ada", await approved(w, "propose", { change })).returnValue);
await refused("Making it count without waiting", 717, () => send(k.deployer, plain("apply", { id: first })));
const second = scValToNative(worked("The owner proposes another name", await approved(w, "propose", { change: { tag: "AddName", values: [{ who: k.recovery.publicKey(), name: "Bola" }] } })).returnValue);
worked("The owner cancels that one", await approved(w, "cancel", { id: second }));
await waitOver();
worked("After the wait, Ada counts", await send(k.deployer, plain("apply", { id: first })));
const known = await sentence();
if (!known.startsWith("Ada gets 1 dollars.")) throw new Error(`wrong sentence: ${known}`);
say(`   after: "${known}"`);
worked("The owner pays Ada", await payAda(k.owner));

say("2. A lost phone");
const newPhone = generateKeyPairSync("ec", { namedCurve: "P-256" }).privateKey;
const ask = () => send(k.recovery, plain("ask_recovery", { lost: publicKey(k.owner), new_key: publicKey(newPhone) }));
worked("The recovery person asks for a new key", await ask());
worked("The old phone stops it", await approved(w, "stop_recovery", {}));
worked("The recovery person asks again", await ask());
await refused("Finishing without waiting", 717, () => send(k.deployer, plain("finish_recovery")));
await waitOver();
worked("After the wait, the new key takes over", await send(k.deployer, plain("finish_recovery")));
const old = await payAda(k.owner).then(() => "it went through", (e) => e.message);
if (!old.includes("Error(Auth, InvalidAction)")) throw new Error(`expected the passkey check to fail, got: ${old}`);
steps.push({ name: "The old phone tries to pay", result: "refused in the dry run, nothing sent" });
say("   The old phone tries to pay: refused");
worked("The new phone pays", await payAda(newPhone));

writeFileSync("deployments/changes.json", JSON.stringify({
  network: "Stellar testnet", when: new Date().toISOString(), passkey: "SIMULATED by software keys", recovery_person: "SIMULATED by our own throwaway key",
  waits: `${WAIT} seconds on this wallet only. The page's wallets wait 1 day and 3 days`,
  contracts: { wallet }, sentences: { before: stranger, change: heard, after: known }, steps,
}, null, 2) + "\n");
say("Saved in deployments/changes.json");
