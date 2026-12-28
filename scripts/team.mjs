// A wallet with two owners on Stellar TESTNET. Both approve a payment, either one alone is refused,
// and either one alone can stop. Its waits are 20 seconds instead of days. Passkeys and the
// recovery person are SIMULATED.
import { generateKeyPairSync, randomBytes } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { scValToNative } from "@stellar/stellar-sdk";
import {
  LINK, ORIGIN, SITE, U, addr, app, approved, attack, call, cost, create, i128, loadKeys, mustBeRefused, pay, publicKey, read,
  refusedText, say, send, sha256, show, spec,
} from "./lib.mjs";

const WAIT = 20n;
const k = loadKeys();
const usd = JSON.parse(readFileSync("deployments/testnet.json", "utf8")).contracts.coin;
const ada = k.thief.publicKey(); // any account that can hold the test coin
const phone = () => generateKeyPairSync("ec", { namedCurve: "P-256" }).privateKey;
const [first, second] = [k.owner, phone()];

say("1. A wallet with two owners and 100 dollars");
const walletSpec = spec("wallet");
const wallet = await create(k.deployer, "wallet", walletSpec.funcArgsToScVals("__constructor", {
  owner: publicKey(first), partner: publicKey(second), names: [], apps: [app(usd, "dollars", ["transfer"], true)],
  setup: { site: sha256(SITE), origin: Buffer.from(ORIGIN), recovery: k.recovery.publicKey(), change_wait: WAIT, recovery_wait: WAIT },
}));
await send(k.issuer, call(usd, "mint", [addr(wallet), i128(100n * U)]));

const see = async () => {
  const [mine, theirs] = await Promise.all([wallet, ada].map((who) => read(k.deployer, usd, "balance", [addr(who)])));
  return { inWallet: String(mine / U), payeeHas: String(theirs / U) };
};
const both = { id: wallet, spec: walletSpec, owner: first, partner: second, payer: k.deployer, see };
const step = { to: usd, f: "transfer", args: [addr(wallet), addr(ada), i128(10n * U)], may: [] };
const ending = async () => ({
  id: randomBytes(32), rules: await read(k.deployer, wallet, "rules", []), lines: [], gets: [{ coin: usd, who: ada, amount: 10n * U }],
  coins: [[usd, { least: (await read(k.deployer, usd, "balance", [addr(wallet)])) - 10n * U, most_out: 10n * U }]],
  until: BigInt(Math.floor(Date.now() / 1000) + 240),
});
const sentence = (end) => read(k.deployer, wallet, "say", walletSpec.funcArgsToScVals("say", { end }));
const results = [];
const record = (r) => { results.push(r); show(r); };

async function together(name, w) {
  const [before, end] = [await see(), await ending()];
  const heard = await sentence(end);
  const done = await pay(w, [step], end);
  if (done.status !== "SUCCESS") throw new Error(`${name} failed ${LINK}${done.hash}`);
  record({ name, result: "PAID", sentence: heard, before, after: await see(), cost: cost(done), link: LINK + done.hash });
}

say("2. Both approve");
await together("Both owners approve: pay 10", both);

say("3. One owner alone, sent all the same");
for (const [name, by] of [["Only the first owner approves", { owner: first }], ["Only the second owner approves", { partner: second }]]) {
  const end = await ending();
  const heard = await sentence(end);
  const { before, done } = await attack(both, [step], end, end, undefined, by);
  const after = await see();
  mustBeRefused(name, done, 722, before, after);
  record({ name, result: refusedText(722), sentence: heard, before, after, link: LINK + done.hash });
}

say("4. Either one alone can stop");
const steps = [];
const worked = (name, done) => {
  if (done.status !== "SUCCESS") throw new Error(`${name} failed ${LINK}${done.hash}`);
  steps.push({ name, link: LINK + done.hash });
  say(`   ${name}\n     ${LINK}${done.hash}`);
  return done;
};
const alone = { ...both, owner: undefined };
const proposed = worked("Both propose the name Ada", await approved(both, "propose", { change: { tag: "AddName", values: [{ who: ada, name: "Ada" }] } }));
worked("The second owner alone cancels it", await approved(alone, "cancel", { id: scValToNative(proposed.returnValue) }));
const newPhone = phone();
const ask = () => send(k.recovery, call(wallet, "ask_recovery", walletSpec.funcArgsToScVals("ask_recovery", { lost: publicKey(second), new_key: publicKey(newPhone) })));
worked("The recovery person asks for a new key for the second owner", await ask());
worked("The first owner alone stops it", await approved({ ...both, partner: undefined }, "stop_recovery", {}));
worked("The recovery person asks again", await ask());
await new Promise((r) => setTimeout(r, (Number(WAIT) + 8) * 1000));
worked("After the wait, only the second owner's key is replaced", await send(k.deployer, call(wallet, "finish_recovery", [])));
await together("The first owner and the new phone approve: pay 10", { ...both, partner: newPhone });

writeFileSync("deployments/team.json", JSON.stringify({
  network: "Stellar testnet", when: new Date().toISOString(), passkey: "SIMULATED by software keys", recovery_person: "SIMULATED by our own throwaway key",
  waits: `${WAIT} seconds on this wallet only. The page's wallets wait 1 day and 3 days`,
  contracts: { wallet }, results, steps,
}, null, 2) + "\n");
say("Saved in deployments/team.json");
