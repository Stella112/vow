// Each test server pays with its own throwaway accounts, so that they never push out each other's
// transactions, or those of the site that is online. New accounts get free test money once.
import { readFileSync } from "node:fs";
import { rpc } from "@stellar/stellar-sdk";
import { allFeeAccounts } from "../../server/accounts.ts";
import { again } from "../../shared/again.ts";
import config from "../../shared/config.json" with { type: "json" };

export default async function fund() {
  const secret = /^DEPLOYER_SECRET=(\S+)/m.exec(readFileSync(".env", "utf8"))![1]!;
  const server = new rpc.Server(config.rpc);
  const all = (await Promise.all([1, 2, 3, 4, 5].map((n) => allFeeAccounts(secret, `tests ${n}`)))).flat().map((k) => k.publicKey());
  for (let i = 0; i < all.length; i += 8) {
    await Promise.all(all.slice(i, i + 8).map((who) => again(() => server.getAccount(who).catch(() => server.fundAddress(who)))));
  }
}
