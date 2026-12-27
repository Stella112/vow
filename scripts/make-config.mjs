// Writes shared/config.json: public addresses and the wallet's interface, from the last testnet run.
import { readFileSync, writeFileSync } from "node:fs";
import { Keypair, contract } from "@stellar/stellar-sdk";
const deployment = JSON.parse(readFileSync("deployments/testnet.json", "utf8"));
const env = readFileSync(".env", "utf8");
const address = (who) => Keypair.fromSecret(env.match(new RegExp(`^${who}_SECRET=(\\S+)`, "m"))[1]).publicKey();
const spec = contract.Spec.fromWasm(readFileSync("target/wasm32v1-none/release/vow_wallet.wasm"));
const { switcher, switch_shop, fake_coin, coin, demo_savings, honest_shop, scam_shop } = deployment.contracts;
writeFileSync("shared/config.json", JSON.stringify({
  rpc: "https://soroban-testnet.stellar.org",
  passphrase: "Test SDF Network ; September 2015",
  explorer: "https://stellar.expert/explorer/testnet/tx/",
  payer: address("DEPLOYER"), recovery: address("RECOVERY"), thief: address("THIEF"),
  coin, savings: demo_savings, honestShop: honest_shop, scamShop: scam_shop, switcher, switchShop: switch_shop, fakeCoin: fake_coin,
  walletCode: deployment.wasm.wallet,
  walletSpec: spec.entries.map((e) => e.toXdr("base64")),
}, null, 1) + "\n");
