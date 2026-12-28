// Writes shared/config.json: public addresses and the wallet's interface, from the last testnet run.
// Also gives the fee payer's throwaway accounts free test money if they have none.
import { readFileSync, writeFileSync } from "node:fs";
import { Keypair, contract, rpc } from "@stellar/stellar-sdk";
import { allFeeAccounts } from "../server/accounts.ts";
const deployment = JSON.parse(readFileSync("deployments/testnet.json", "utf8"));
const env = readFileSync(".env", "utf8");
const address = (who) => Keypair.fromSecret(env.match(new RegExp(`^${who}_SECRET=(\\S+)`, "m"))[1]).publicKey();
const spec = contract.Spec.fromWasm(readFileSync("deployments/wasm/vow_wallet.wasm"));
const blend = JSON.parse(readFileSync("deployments/blend.json", "utf8")).contracts;
const fair = JSON.parse(readFileSync("deployments/fair.json", "utf8")).contracts;
const { switcher, switch_shop, fake_coin, coin, demo_savings, honest_shop, scam_shop } = deployment.contracts;
writeFileSync("shared/config.json", JSON.stringify({
  rpc: "https://soroban-testnet.stellar.org",
  passphrase: "Test SDF Network ; September 2015",
  explorer: "https://stellar.expert/explorer/testnet/tx/",
  payer: address("DEPLOYER"), recovery: address("RECOVERY"), thief: address("THIEF"),
  coin, savings: demo_savings, honestShop: honest_shop, scamShop: scam_shop, switcher, switchShop: switch_shop, fakeCoin: fake_coin,
  swap: fair.demo_market, badSwap: fair.greedy_market, fairPrice: fair.fair_price, lumens: blend.lumens, blendPool: blend.blend_pool, blendReader: blend.blend_reader,
  walletCode: deployment.wasm.wallet,
  walletSpec: spec.entries.map((e) => e.toXdr("base64")),
}, null, 1) + "\n");

const server = new rpc.Server("https://soroban-testnet.stellar.org");
const accounts = await allFeeAccounts(env.match(/^DEPLOYER_SECRET=(\S+)/m)[1]);
await Promise.all(accounts.map((a) => server.getAccount(a.publicKey()).catch(() => server.fundAddress(a.publicKey()))));
console.log(`shared/config.json written, ${accounts.length} fee accounts ready`);
