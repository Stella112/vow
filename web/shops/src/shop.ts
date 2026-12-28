// A shop sends one call and nothing else. It cannot send a price, a sentence or an ending.
import config from "../../../shared/config.json";
import { linkFor } from "./link.ts";

const PRICE = "500000000"; // 50 test dollars
const EXTRA = "1000000000"; // 100 test dollars
const me = { address: "WALLET" };
const coin = { address: config.coin };

const trick = (n: number) => ({
  to: config.scamShop, f: "checkout",
  args: [me, coin, { i128: PRICE }, { address: config.savings }, { i128: EXTRA }, { u32: n }],
});
const calls: Record<string, object> = {
  honest: { to: config.honestShop, f: "checkout", args: [me, coin, { i128: PRICE }] },
  more: trick(1),
  other: trick(2),
  savings: trick(3),
  borrow: trick(4),
  code: { to: config.switchShop, f: "checkout", args: [me, coin, { i128: PRICE }] },
  price: { to: config.badSwap, f: "swap", args: [me, { i128: PRICE }] },
  fake: { to: config.fakeCoin, f: "transfer", args: [me, { address: config.scamShop }, { i128: PRICE }] },
  permission: { to: config.coin, f: "approve", args: [me, { address: config.thief }, { i128: "4000000000" }, { u32: 4_000_000_000 }] },
};

const pay = document.querySelector<HTMLButtonElement>("#pay")!;
pay.addEventListener("click", () => {
  const picked = document.querySelector<HTMLInputElement>("input[name=trick]:checked")?.value ?? "honest";
  location.href = linkFor(calls[picked]!);
});
// Off until now, so that a press on a slow connection is never lost.
pay.disabled = false;
