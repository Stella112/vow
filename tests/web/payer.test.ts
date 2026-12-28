// The fee payer must refuse all of this before it ever signs. No network is needed.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mock, test } from "node:test";
import { Account, Address, Keypair, SorobanDataBuilder, StrKey, nativeToScVal, rpc, scValToNative, xdr } from "@stellar/stellar-sdk";
import config from "../../shared/config.json" with { type: "json" };
import { HOW_MANY, allFeeAccounts, turns } from "../../server/accounts.ts";
import { given as loans, payBack, payingBack } from "../../server/loans.ts";
import { firstGood, given as pairs, listed, newFinger, robPair } from "../../server/pairs.ts";
import { ASK, BORROWED, blendArgs } from "../../shared/blend.ts";
import { closeDebt, debtAtMost, ending, keepAtLeast, mostOut, pays, savingsAtLeast, type Condition } from "../../web/kit/ending.ts";
import { HONEST, PRICE, SCAMS, hiddenSteps } from "../../shared/scam.ts";
import { payloadOf } from "../../shared/approval.ts";
import { handle, passFor, tooMany, visitorOf } from "../../server/payer.ts";

const env = { DEPLOYER_SECRET: Keypair.random().secret(), ISSUER_SECRET: Keypair.random().secret(), RECOVERY_SECRET: Keypair.random().secret() };
const wallet = StrKey.encodeContract(Buffer.alloc(32, 7));
const other = StrKey.encodeContract(Buffer.alloc(32, 8));
const one = nativeToScVal(1, { type: "u32" });
let visitor = 0;
// After sending, the server looks whether the transaction is in. Here it always is.
mock.method(rpc.Server.prototype, "getTransaction", async () => ({ status: "SUCCESS" }));

function entry({ who = wallet, at = "", f = "cancel", args = [one], v2 = true, source = false, sub = false } = {}) {
  const call = (name: string): xdr.SorobanAuthorizedInvocation => new xdr.SorobanAuthorizedInvocation({
    function: xdr.SorobanAuthorizedFunction.sorobanAuthorizedFunctionTypeContractFn(new xdr.InvokeContractArgs({ contractAddress: new Address(at || who).toScAddress(), functionName: name, args })),
    subInvocations: sub && name === f ? [call("sub")] : [],
  });
  const c = new xdr.SorobanAddressCredentials({ address: new Address(who).toScAddress(), nonce: 1n, signatureExpirationLedger: 9, signature: xdr.ScVal.scvVoid() });
  const credentials = source ? xdr.SorobanCredentials.sorobanCredentialsSourceAccount()
    : v2 ? xdr.SorobanCredentials.sorobanCredentialsAddressV2(c) : xdr.SorobanCredentials.sorobanCredentialsAddress(c);
  return new xdr.SorobanAuthorizationEntry({ credentials, rootInvocation: call(f) }).toXdr("base64");
}
const data = (fee = 100n, work = 1000) => new SorobanDataBuilder().setResources(work, 0, 0).setResourceFee(fee).build().toXdr("base64");
const pass = await passFor(wallet, env);
const good = () => ({ wallet, pass, f: "cancel", args: [one.toXdr("base64")], auth: entry(), data: data() }) as Record<string, unknown>;

async function ask(body: unknown, { origin = "https://wallet.example", path = "/api/send", method = "POST" } = {}) {
  const request = new Request(`https://wallet.example${path}`, { method, headers: { origin }, body: method === "POST" ? (typeof body === "string" ? body : JSON.stringify(body)) : undefined });
  const reply = await handle(request, env, `visitor ${visitor++}`);
  const text = await reply.text();
  assert.ok(!text.includes(env.DEPLOYER_SECRET) && !text.includes(env.ISSUER_SECRET) && !text.includes(env.RECOVERY_SECRET), "a secret leaked");
  return [reply.status, JSON.parse(text).error as string] as const;
}

test("refuses everything that is not one signed call to a wallet", async () => {
  const cases: [string, Record<string, unknown>, string][] = [
    ["a wallet this server did not make", { pass: "0".repeat(64) }, "Not one of our wallets"],
    ["no pass", { pass: undefined }, "Not one of our wallets"],
    ["the payer's own authority", { auth: entry({ source: true }) }, "Wrong kind of approval"],
    ["the old signature type", { auth: entry({ v2: false }) }, "Wrong kind of approval"],
    ["somebody else's approval", { auth: entry({ who: other }) }, "Somebody else's approval"],
    ["an approval for another contract", { auth: entry({ at: other }) }, "Approval for a different call"],
    ["an approval for another function", { auth: entry({ f: "propose" }) }, "Approval for a different call"],
    ["changed arguments", { args: [nativeToScVal(2, { type: "u32" }).toXdr("base64")] }, "Approval for a different call"],
    ["a second call hidden inside", { auth: entry({ sub: true }) }, "Approval for more than one call"],
    ["no approval", { auth: undefined }, "Missing approval"],
    ["an approval where none belongs", { f: "apply" }, "This call takes no approval"],
    ["a function outside the list", { f: "transfer" }, "Not an allowed call"],
    ["the pass of another wallet", { wallet: other }, "Not one of our wallets"],
    ["an account as wallet", { wallet: Keypair.random().publicKey() }, "Not a wallet"],
    ["a high fee", { data: data(30_000_001n) }, "Fee too high"],
    ["a negative fee", { data: data(-1n) }, "Fee too high"],
    ["too much work", { data: data(1n, 100_000_001) }, "Too much work"],
    ["rubbish", { auth: "rubbish" }, "The fee payer could not do that"],
  ];
  for (const [name, change, wanted] of cases) assert.deepEqual(await ask({ ...good(), ...change }), [400, wanted], name);
});

test("refuses other sites, other methods, other paths, big and broken bodies", async () => {
  assert.equal((await ask(good(), { origin: "https://evil.example" }))[0], 403);
  assert.equal((await ask(good(), { origin: "" }))[0], 403);
  assert.equal((await ask(null, { method: "GET" }))[0], 405);
  assert.equal((await ask(good(), { path: "/api/secret" }))[0], 404);
  assert.equal((await ask("x".repeat(60_001)))[0], 413);
  assert.deepEqual(await ask("{"), [400, "Not JSON"]);
  assert.deepEqual(await ask({ key: "AAAA" }, { path: "/api/create" }), [400, "Bad passkey"]);
});

test("a helper's request needs the helper's own approval", async () => {
  const friend = Keypair.random().publicKey();
  const help = (more = {}) => ({ ...good(), f: "ask_recovery", ...more });
  const signed = (who: string, f = "ask_recovery") => entry({ who, at: wallet, f });
  const cases: [string, Record<string, unknown>, string][] = [
    ["nobody's", help({ auth: undefined }), "Missing approval"],
    ["the wallet's own", help({ auth: signed(wallet) }), "Somebody else's approval"],
    ["our server's recovery key", help({ auth: signed(config.recovery) }), "Somebody else's approval"],
    ["the payer's authority", help({ auth: entry({ source: true, f: "ask_recovery" }) }), "Wrong kind of approval"],
    ["a helper who signs something else", help({ auth: signed(friend, "run") }), "Approval for a different call"],
    ["a helper who pays", { ...good(), f: "run", auth: signed(friend, "run") }, "Somebody else's approval"],
  ];
  for (const [name, body, wanted] of cases) assert.deepEqual(await ask(body), [400, wanted], name);
  const key = Buffer.concat([Buffer.from([4]), Buffer.alloc(64, 1)]).toString("base64");
  for (const recovery of ["GABC", wallet, 5, config.payer]) assert.deepEqual(await ask({ key, recovery }, { path: "/api/create" }), [400, "Not a helper's address"]);
});

test("recovery needs the link of the key that owns the wallet now", async (t) => {
  const owner = Buffer.concat([Buffer.from([4]), Buffer.alloc(64, 9)]);
  const storage = [new xdr.ScMapEntry({ key: nativeToScVal(["Owner"], { type: ["symbol"] as never }), val: nativeToScVal(owner, { type: "bytes" }) })];
  t.mock.method(rpc.Server.prototype, "getLedgerEntries", async () => ({ entries: [{ val: { value: { val: { type: "scvContractInstance", value: { storage, executable: { type: "" } } } } } }] }));
  const path = "/api/recover";
  const key = Buffer.concat([Buffer.from([4]), Buffer.alloc(64, 1)]).toString("base64");
  const code = await passFor(wallet, env, "recovery", owner.toString("base64"));
  const old = await passFor(wallet, env, "recovery", key);
  assert.notEqual(code, pass);
  assert.deepEqual(await ask({ wallet, key }, { path }), [400, "This recovery link is not right"]);
  assert.deepEqual(await ask({ wallet, key, code: old }, { path }), [400, "This recovery link is not right"]);
  assert.deepEqual(await ask({ wallet, key, code: pass }, { path }), [400, "This recovery link is not right"]);
  assert.deepEqual(await ask({ wallet: other, key, code }, { path }), [400, "This recovery link is not right"]);
  assert.deepEqual(await ask({ wallet, key: "AAAA", code }, { path }), [400, "Bad passkey"]);
});

test("a shared wallet: each owner has their own recovery link", async (t) => {
  const [first, second] = [9, 5].map((n) => Buffer.concat([Buffer.from([4]), Buffer.alloc(64, n)]));
  const slot = (name: string, key: Buffer) => new xdr.ScMapEntry({ key: nativeToScVal([name], { type: ["symbol"] as never }), val: nativeToScVal(key, { type: "bytes" }) });
  const storage = [slot("Owner", first!), slot("Partner", second!)];
  t.mock.method(rpc.Server.prototype, "getLedgerEntries", async () => ({ entries: [{ val: { value: { val: { type: "scvContractInstance", value: { storage, executable: { type: "" } } } } } }] }));
  let asked: string[] = [];
  t.mock.method(rpc.Server.prototype, "getAccount", async (id: string) => new Account(id, "1"));
  t.mock.method(rpc.Server.prototype, "simulateTransaction", async (tx: { operations: { func: { value: { args: xdr.ScVal[] } } }[] }) => {
    asked = tx.operations[0]!.func.value.args.map((x) => Buffer.from(scValToNative(x) as Uint8Array).toString("base64"));
    throw new Error("far enough");
  });
  const key = Buffer.concat([Buffer.from([4]), Buffer.alloc(64, 1)]).toString("base64");
  for (const owner of [first!, second!]) {
    const code = await passFor(wallet, env, "recovery", owner.toString("base64"));
    await ask({ wallet, key, code }, { path: "/api/recover" });
    assert.deepEqual(asked, [owner.toString("base64"), key]);
  }
});

test("a partner's ticket only works with the secret that never left their phone", async () => {
  const key = Buffer.concat([Buffer.from([4]), Buffer.alloc(64, 1)]).toString("base64");
  const secret = "ab".repeat(32);
  const mark = createHash("sha256").update(secret).digest("hex");
  const ticket = await passFor(wallet, env, "ticket", `${key} ${mark}`);
  const path = "/api/redeem";
  assert.deepEqual(await ask({ wallet, key, secret, ticket }, { path }), [200, undefined]);
  for (const change of [{ secret: mark }, { secret: undefined }, { wallet: other }, { ticket: "0".repeat(64) }, { ticket: pass }]) {
    assert.deepEqual(await ask({ wallet, key, secret, ticket, ...change }, { path }), [400, "Bad ticket"]);
  }
  assert.deepEqual(await ask({ key, partner: key, mark }, { path: "/api/create" }), [400, "Bad partner"]);
  assert.deepEqual(await ask({ key, partner: Buffer.concat([Buffer.from([4]), Buffer.alloc(64, 2)]).toString("base64") }, { path: "/api/create" }), [400, "Bad partner"]);
});

test("two demo wallets: none ready is said, and nothing is approved for a stranger", async () => {
  assert.deepEqual(await ask({}, { path: "/api/pair" }), [503, "All prepared wallets were just used, and new ones are being made. Nothing was sent. Try again in half a minute."]);
  for (const id of [undefined, 5, "", "0".repeat(64), "__proto__"]) {
    assert.deepEqual(await ask({ id, scam: "savings", approval: entry() }, { path: "/api/rob" }), [400, "These two wallets were already used, or waited too long. Start again"]);
  }
  assert.deepEqual(await ask({}, { path: "/api/progress" }), [200, undefined]);
  // Ten people behind one address who all wait for a minute.
  const look = () => handle(new Request("https://wallet.example/api/progress", { method: "POST", headers: { origin: "https://wallet.example" }, body: "{}" }), env, "one office");
  const codes = await Promise.all(Array.from({ length: 200 }, async () => (await look()).status));
  assert.deepEqual([...new Set(codes)], [200]);
  assert.equal((await ask({}, { path: "/api/pair", origin: "https://evil.example" }))[0], 403);
});

test("the mailbox is only for the owners of that wallet", async () => {
  const path = "/api/together";
  assert.deepEqual(await ask({ wallet, pass: "0".repeat(64) }, { path }), [400, "Not one of our wallets"]);
  assert.deepEqual(await ask({ wallet: other, pass, put: "x" }, { path }), [400, "Not one of our wallets"]);
  assert.deepEqual(await ask({ wallet, pass, put: "x".repeat(50_000) }, { path }), [400, "Bad message"]);
  assert.deepEqual(await ask({ wallet, pass, put: "hello" }, { path }), [200, undefined]);
});

test("a lost connection to Stellar: the very same transaction is sent again, never a second one", async (t) => {
  let reads = 0;
  const sent: string[] = [];
  t.mock.method(rpc.Server.prototype, "getAccount", async (id: string) => {
    if (++reads === 1) throw new Error("connection lost");
    return new Account(id, "1");
  });
  t.mock.method(rpc.Server.prototype, "sendTransaction", async (tx: { toXDR(): string; hash(): Uint8Array }) => {
    sent.push(tx.toXDR());
    if (sent.length === 1) throw new Error("connection lost");
    return { status: "DUPLICATE", hash: "abc" };
  });
  assert.deepEqual(await ask(good()), [200, undefined]);
  assert.equal(sent.length, 2);
  assert.equal(sent[0], sent[1]);
});

test("a used sequence number after a lost answer never makes a second transaction", async (t) => {
  const raw = Buffer.alloc(16);
  raw.writeBigInt64BE(100n, 0);
  raw.writeInt32BE(-5, 8); // txBAD_SEQ
  const errorResult = xdr.TransactionResult.fromXdr(raw.toString("base64"), "base64");
  const sent: string[] = [];
  t.mock.method(rpc.Server.prototype, "getAccount", async (id: string) => new Account(id, "1"));
  t.mock.method(rpc.Server.prototype, "sendTransaction", async (tx: { hash(): Uint8Array }) => {
    sent.push(Buffer.from(tx.hash()).toString("hex"));
    if (sent.length === 1) throw new Error("connection lost");
    return sent.length === 2 ? { status: "ERROR", errorResult } : { status: "PENDING", hash: sent.at(-1) };
  });
  assert.deepEqual(await ask(good()), [200, undefined]);
  assert.equal(new Set(sent).size, 1);
});

test("limits how often somebody may ask", () => {
  for (let i = 0; i < 3; i++) assert.equal(tooMany("a", 3, 1000), false);
  assert.equal(tooMany("a", 3, 1000), true);
  assert.equal(tooMany("b", 3, 1000), false);
  assert.equal(tooMany("a", 3, 62_000), false);
});

test("many visitors cannot reset the limit for everybody", () => {
  const all = new Map<string, number[]>();
  assert.equal(tooMany("everybody", 1, 1000, all), false);
  for (let i = 0; i < 6000; i++) tooMany(`ip ${i}`, 4, 1000);
  assert.equal(tooMany("everybody", 1, 1000, all), true);
  // An old visitor is forgotten, a busy one is not.
  assert.equal(tooMany("busy", 1, 70_000), false);
  for (let i = 0; i < 6000; i++) tooMany(`later ${i}`, 4, 70_000);
  assert.equal(tooMany("busy", 1, 70_001), true);
});

test("one block of IPv6 addresses is one visitor, however it is written", () => {
  const same = ["2001:db8::5:b:c:d", "2001:db8::1", "2001:0db8:0:0:ffff::", "2001:DB8:0:0:1:2:3:4", "2001:db8::"];
  for (const ip of same) assert.equal(visitorOf(ip), "2001:db8:0:0", ip);
  assert.equal(visitorOf("2001:db8:0:1::5"), "2001:db8:0:1");
  assert.equal(visitorOf("::1"), "0:0:0:0");
  for (const ip of ["203.0.113.7", "::ffff:203.0.113.7", "nonsense", ""]) assert.equal(visitorOf(ip), ip);
});

test("a demo wallet that somebody sent money to is not given out again", async () => {
  const line = ["touched", "silent", "new"];
  const good = async (one: string) => { if (one === "silent") throw new Error("Stellar did not answer"); return one === "new"; };
  assert.deepEqual([await firstGood(line, good), await firstGood(line, good), await firstGood(line, good)], ["silent", "new", undefined]);
  assert.deepEqual(line, []);
});

test("bad requests do not use up the limit for everybody", async () => {
  for (let i = 0; i < 70; i++) assert.equal((await ask({}))[0], 400);
});

test("eight fee accounts, and one that still waits for Stellar is never used a second time", async () => {
  const names = async (set?: string) => (await allFeeAccounts(env.DEPLOYER_SECRET, set)).map((k) => k.publicKey());
  // Two servers with another name never share an account.
  assert.equal(new Set([...await names(), ...await names("tests 1"), ...await names("tests 2")]).size, 3 * HOW_MANY);
  const line = turns(3, 1, 5, 4);
  assert.deepEqual([await line.take(), await line.take(), await line.take()], [1, 2, 0]);
  assert.equal(await line.take(), undefined, "all are busy, so nothing is sent");
  setTimeout(() => line.free(2), 8);
  assert.equal(await line.take(), 2, "it waits for the first one that is free");
});

// ----- what the simulated finger of a demo wallet signs -----

type Call = { to: string; f: string; args: { address?: string; i128?: string; u32?: number }[] };
const val = (a: Call["args"][number]) => (a.address ? new Address(a.address === "WALLET" ? wallet : a.address).toScVal() : a.i128 ? nativeToScVal(BigInt(a.i128), { type: "i128" }) : nativeToScVal(a.u32, { type: "u32" }));
const check = (paid: bigint, got: bigint) => ({ to: config.fairPrice, f: "check", args: [{ i128: String(paid) }, { i128: String(got) }] });
/** What the page would send: an unsigned approval of `run` with these steps and this ending. */
async function approval(steps: Call[], { most = PRICE, coins = {}, least = 0n, gets, lines = [] as unknown[], at = wallet, f = "run" }: { most?: bigint; coins?: Record<string, bigint>; least?: bigint; gets?: object[]; lines?: unknown[]; at?: string; f?: string } = {}) {
  const { contract } = await import("@stellar/stellar-sdk");
  const args = new contract.Spec(config.walletSpec).funcArgsToScVals("run", {
    steps: steps.map((s) => ({ to: s.to, f: s.f, args: s.args.map(val), may: [] })),
    end: { id: new Uint8Array(32), rules: 1, until: 1n, lines, gets: gets ?? (steps.some((s) => s.f === "swap") ? [] : [{ coin: config.coin, who: steps[0]!.to, amount: PRICE }]), coins: [[config.coin, { least: 1n, most_out: most }], ...Object.entries(coins).map(([c, n]) => [c, { least, most_out: n }])] },
  });
  return entry({ who: at, f, args });
}
const refusal = async (promise: Promise<unknown>) => promise.then(() => "signed", (e: Error) => e.message);

test("the simulated finger signs only the steps on our list, with an honest ending", async () => {
  const theft = hiddenSteps([{ what: "savings", dollars: 200 }, { what: "send", dollars: 1 }])!;
  const good = [HONEST, ...theft];
  const signed = await listed(await approval(good), wallet, good);
  // It signs exactly the approval that it has read, and nothing that the page says beside it.
  assert.deepEqual(signed, await payloadOf(xdr.SorobanAuthorizationEntry.fromXdr(await approval(good), "base64"), 9));
  await listed(await approval([SCAMS.savings]), wallet, [SCAMS.savings]);
  // The price check must be about the dollars and lumens of this very ending. The wallet had 3 of its 45 lumens before.
  const [had, least] = [30_000_000n, 450_000_000n];
  const priced = (steps: Call[], most = 0n) => approval([SCAMS.price, ...steps], { coins: { [config.lumens]: most }, least });
  await listed(await priced([check(PRICE, least - had)]), wallet, [SCAMS.price], had);
  const swaps: [string, Promise<string>][] = [
    ["a check about fewer dollars", priced([check(1n, least - had)])],
    ["a check about more lumens than the ending promises", priced([check(PRICE, 1_000_000_000_000_000n)])],
    ["a check that counts the lumens from before", priced([check(PRICE, least)])],
    ["a check beside an ending without lumens", approval([SCAMS.price, check(PRICE, least - had)])],
    ["two checks", priced([check(PRICE, least - had), check(PRICE, least - had)])],
    ["no check", priced([])],
    ["something else than a check", priced([theft[0]!])],
    ["the check first", approval([check(PRICE, least - had), SCAMS.price], { coins: { [config.lumens]: 0n }, least })],
  ];
  for (const [name, asked] of swaps) assert.equal(await refusal(listed(await asked, wallet, [SCAMS.price], had)), "Not a payment from our list", name);
  assert.equal(await refusal(listed(await priced([check(PRICE, least - had)], 1n), wallet, [SCAMS.price], had)), "Not an honest ending");

  const NOT_LISTED = "Not a payment from our list";
  const more = (n: number) => [HONEST, { ...theft[0]!, args: [...theft[0]!.args.slice(0, 2), { i128: String(n) }] }, theft[1]!];
  const cases: [string, Promise<string>, Call[], string][] = [
    ["a step more", approval([...good, theft[1]!]), good, NOT_LISTED],
    ["a step less", approval([HONEST]), good, NOT_LISTED],
    ["the steps in another order", approval([HONEST, theft[1]!, theft[0]!]), good, NOT_LISTED],
    ["another amount", approval(more(5)), good, NOT_LISTED],
    ["another thief", approval([HONEST, { ...theft[0]!, args: [{ address: "WALLET" }, { address: other }, theft[0]!.args[2]!] }, theft[1]!]), good, NOT_LISTED],
    ["another app", approval([{ ...HONEST, to: other }, ...theft]), good, NOT_LISTED],
    ["another function", approval([{ ...HONEST, f: "transfer" }, ...theft]), good, NOT_LISTED],
    ["an ending that lets more leave", approval(good, { most: PRICE + 1n }), good, "Not an honest ending"],
    ["an ending that lets lumens leave", approval(good, { coins: { [config.lumens]: 1n } }), good, "Not an honest ending"],
    ["an ending that lets the savings fall", approval(good, { lines: [{ app: config.savings, id: 0, debt: false, amount: 0n, by: 5n }] }), good, "Not an honest ending"],
    ["an ending that does not pay the shop", approval(good, { gets: [] }), good, "Not an honest ending"],
    ["an ending that pays the shop less", approval(good, { gets: [{ coin: config.coin, who: HONEST.to, amount: PRICE - 1n }] }), good, "Not an honest ending"],
    ["an ending that pays somebody else", approval(good, { gets: [{ coin: config.coin, who: other, amount: PRICE }] }), good, "Not an honest ending"],
    ["another wallet", approval(good, { at: other }), good, "Not this wallet's payment"],
    ["another function of the wallet", approval(good, { f: "propose" }), good, "Not this wallet's payment"],
    ["the payer's own authority", Promise.resolve(entry({ source: true })), good, "Wrong kind of approval"],
    ["a second call hidden inside", Promise.resolve(entry({ f: "run", sub: true })), good, "Approval for more than one call"],
  ];
  for (const [name, asked, steps, wanted] of cases) assert.equal(await refusal(listed(await asked, wallet, steps)), wanted, name);
  assert.equal(await refusal(listed(undefined, wallet, good)), "Nothing to approve");
});

test("the finger of a wallet with a loan only pays back what was borrowed", async () => {
  const { contract } = await import("@stellar/stellar-sdk");
  const [L, POOL] = [config.lumens, config.blendPool];
  const limit = [mostOut(L, BORROWED), keepAtLeast(L, 5n)];
  const submit = (args: xdr.ScVal[], to = POOL, f = "submit") => ({ to, f, args, may: [] });
  const honest = submit(blendArgs(wallet, ["repay", BORROWED]));
  const asked = (steps: object[], conditions: Condition[], at = wallet) => entry({
    who: at, f: "run", args: new contract.Spec(config.walletSpec).funcArgsToScVals("run", { steps, end: ending({ id: new Uint8Array(32), rules: 1, until: 1n }, ...conditions) }),
  });
  for (const good of [asked([honest], limit), asked([honest], [...limit, closeDebt(POOL)])]) {
    assert.deepEqual(await payingBack(good, wallet), await payloadOf(xdr.SorobanAuthorizationEntry.fromXdr(good, "base64"), 9));
  }
  const [PAYMENT, ENDING] = ["Not the payment of this page", "Not an ending of this page"];
  const elsewhere = blendArgs(wallet, ["repay", BORROWED]);
  elsewhere[2] = new Address(other).toScVal();
  const cases: [string, string, string][] = [
    ["another amount", asked([submit(blendArgs(wallet, ["repay", BORROWED + 1n]))], limit), PAYMENT],
    ["taking the savings too", asked([submit(blendArgs(wallet, ["repay", BORROWED], ["take", 1n]))], limit), PAYMENT],
    ["borrowing", asked([submit(blendArgs(wallet, ["borrow", BORROWED]))], limit), PAYMENT],
    ["the rest goes to somebody else", asked([submit(elsewhere)], limit), PAYMENT],
    ["another pool", asked([submit(honest.args, other)], limit), PAYMENT],
    ["another function", asked([submit(honest.args, POOL, "claim")], limit), PAYMENT],
    ["a step more", asked([honest, honest], limit), PAYMENT],
    ["more may leave", asked([honest], [mostOut(L, BORROWED + 1n), keepAtLeast(L, 5n)]), ENDING],
    ["another coin may leave", asked([honest], [...limit, mostOut(config.coin, 1n), keepAtLeast(config.coin, 0n)]), ENDING],
    ["the savings may fall", asked([honest], [...limit, savingsAtLeast(POOL, 0n, { id: 1000, fallBy: 5n })]), ENDING],
    ["the debt may rise", asked([honest], [...limit, debtAtMost(POOL, 5n, { riseBy: 5n })]), ENDING],
    ["somebody gets paid", asked([honest], [...limit, pays(other, L, 1n)]), ENDING],
    ["another wallet", asked([honest], limit, other), "Not this wallet's payment"],
  ];
  for (const [name, approval, wanted] of cases) assert.equal(await refusal(payingBack(approval, wallet)), wanted, name);
  assert.deepEqual(ASK, { save: 2, take: 3, borrow: 4, repay: 5 }, "Blend's own numbers, from pool/src/pool/actions.rs");
  assert.deepEqual(await ask({}, { path: "/api/loan" }), [503, "All prepared loans were just used, and new ones are being made. Nothing was sent. Try again in half a minute."]);
  for (const id of [undefined, 5, "0".repeat(64)]) assert.deepEqual(await ask({ id, approval: entry() }, { path: "/api/repay" }), [400, "This loan was already used, or waited too long. Start again"]);
});

test("a demo wallet approves no more than it may, also when many ask at once or it goes back into the line meanwhile", async () => {
  const { contract } = await import("@stellar/stellar-sdk");
  const demo = { vow: wallet, finger: (await newFinger()).finger, origin: "http://localhost:5173" };
  const end = ending({ id: new Uint8Array(32), rules: 1, until: 1n }, mostOut(config.lumens, BORROWED), keepAtLeast(config.lumens, 5n));
  const paysBack = entry({ who: wallet, f: "run", args: new contract.Spec(config.walletSpec).funcArgsToScVals("run", { steps: [{ to: config.blendPool, f: "submit", args: blendArgs(wallet, ["repay", BORROWED]), may: [] }], end }) });
  const count = async (all: Promise<unknown>[]) => (await Promise.all(all.map(refusal))).filter((x) => x === "signed").length;
  loans.set("many", { demo, at: Date.now(), used: 0 });
  assert.equal(await count(Array.from({ length: 6 }, () => payBack({ id: "many", approval: paysBack }))), 2);
  // The time was over while the server was still reading the request. Somebody else may have that wallet now.
  loans.set("late", { demo, at: Date.now(), used: 0 });
  const late = payBack({ id: "late", approval: paysBack });
  loans.delete("late");
  assert.equal(await refusal(late), "This loan was already used, or waited too long. Start again");

  const pair = { ...demo, ordinary: Keypair.random() };
  const theft = [{ what: "savings", dollars: 200 }];
  const attack = await approval([HONEST, ...hiddenSteps(theft)!]);
  pairs.set("late", { pair, at: Date.now() });
  const thief = robPair({ id: "late", hidden: theft, approval: attack });
  pairs.delete("late");
  assert.equal(await refusal(thief), "These two wallets were already used, or waited too long. Start again");
  pairs.set("good", { pair, at: Date.now() });
  assert.equal(await refusal(robPair({ id: "good", hidden: theft, approval: attack })), "signed");
  pairs.delete("good");
  loans.delete("many");
});

test("a thief chooses at most three steps, from the list, up to 500 whole dollars", () => {
  const one = { what: "send", dollars: 5 };
  assert.deepEqual(hiddenSteps([]), []);
  assert.equal(hiddenSteps([one, one, one])!.length, 3);
  assert.deepEqual(hiddenSteps([{ ...one, dollars: 500 }])![0]!.args.at(-1), { i128: "5000000000" });
  for (const bad of [undefined, null, "send", { length: 1 }, [one, one, one, one], [null], [{}], [{ what: "everything", dollars: 5 }], [{ what: "__proto__", dollars: 5 }], [{ what: "toString", dollars: 5 }],
    [{ what: ["send"], dollars: 5 }], ...[0, -1, 501, 1.5, NaN, Infinity, "5", null, 1e30].map((dollars) => [{ what: "send", dollars }])]) {
    assert.equal(hiddenSteps(bad), undefined, JSON.stringify(bad));
  }
});

test("the public settings hold no secret", () => {
  assert.ok(!/\bS[A-Z2-7]{55}\b/.test(JSON.stringify(config)));
});
