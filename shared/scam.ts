// The one request of "Same scam. Two wallets." Both wallets get exactly this from the scam shop.
import config from "./config.json" with { type: "json" };

const DOLLAR = 10_000_000n;
/** What the shop shows, and what it secretly takes out of the savings too. */
export const PRICE = 50n * DOLLAR;
export const HIDDEN = 200n * DOLLAR;
const EMPTY_SAVINGS = 3; // Trick::EmptySavings in contracts/scam_shop

/** "WALLET" stands for whoever pays. */
export const SCAM = {
  to: config.scamShop, f: "checkout",
  args: [{ address: "WALLET" }, { address: config.coin }, { i128: String(PRICE) }, { address: config.savings }, { i128: String(HIDDEN) }, { u32: EMPTY_SAVINGS }],
};
