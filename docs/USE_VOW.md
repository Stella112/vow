# Use VOW from your website or app

## Ask for a payment with a link

A request is a link with one call in it. It has no price, no sentence and no ending: the owner types the price, and the wallet contract writes the sentence. So your page cannot change what the wallet says.

This page works as it is. Put in your own address, the coin and the amount. One of our browser tests opens exactly this example.

```html
<!doctype html>
<title>My shop</title>
<button id="pay">Pay 7 dollars with VOW</button>
<script>
  const WALLET = "https://vow-wallet.duckdns.org";
  const DOLLARS = "CDB2VHONKTORCHKKHWD7LUQUJ7Y2VE6WHIT5LUHFFYPHYSCBEDYFVENL"; // the test coin, worth nothing
  const MY_ADDRESS = "GDVFIEX7K7GX5GFBPTBA3V22GQSMTTDMGRWJ4DMZU2PTR4D2THLI32KX"; // put your own testnet address here
  const request = {
    to: DOLLARS,
    f: "transfer",
    args: [{ address: "WALLET" }, { address: MY_ADDRESS }, { i128: "70000000" }], // 7 dollars, with 7 decimals
  };
  const text = btoa(JSON.stringify(request)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  document.querySelector("#pay").onclick = () => { location.href = `${WALLET}/#request=${text}`; };
</script>
```

The owner hears: "SOMEBODY NEW, code 1234 … gets 7 dollars. You pay at most 7 dollars and keep at least 493. Nothing else changes." Once the owner has named your address in "People and apps", they hear that name instead.

| Field | Meaning |
|---|---|
| `to` | the contract to call, an address that starts with C |
| `f` | its function |
| `args` | up to 10. `{ "address": "…" }`, `{ "i128": "digits" }` or `{ "u32": number }`. `{ "address": "WALLET" }` stands for the owner's wallet, which you do not know |

The text is JSON in base64url, at most 4,000 characters. Anything else is refused before it is read aloud.

**What works today.** A payment in a coin the wallet knows, to anybody, works in every VOW wallet. A call to your own contract is refused with error 705 until the wallet knows your contract. The wallet contract allows the owner to add any app, but our page can only propose the few apps it knows how to describe. Your page is not told how the payment ended. Look at your own address on Stellar.

A contract that wants to be paid should take the price as an argument, call `require_auth` on the payer, and move only that price. See [contracts/honest_shop](../contracts/honest_shop/src/lib.rs).

## Say how a payment must end

For your own scripts, or your own copy of the wallet page. **A shop never sends an ending.** VOW's page does not accept one from a link, because then the shop would choose the promise.

[web/kit/ending.ts](../web/kit/ending.ts) is one file to copy. It needs only `@stellar/stellar-sdk`. Our own page builds every ending with it, and a test compares it, byte by byte, with four payments that are on Stellar.

```ts
import { closeDebt, ending, keepAtLeast, mostOut } from "./ending.ts";

// "The loan ends at 0, and it costs at most 100.11 lumens."
const end = ending(
  { id, rules, until }, // a new random number, the wallet's rules(), and at most five minutes from now
  mostOut(LUMENS, 1_001_100_000n),
  keepAtLeast(LUMENS, had - 1_001_100_000n),
  closeDebt(BLEND_POOL),
);
```

| Condition | Says |
|---|---|
| `mostOut(coin, n)` and `keepAtLeast(coin, n)` | at most so much leaves, and at least so much stays. Each coin needs both |
| `pays(who, coin, n)` | somebody gets at least this |
| `savingsAtLeast(app, n)` | savings end at this or more, and do not fall. To let them fall, add `{ fallBy }` |
| `debtAtMost(app, n)`, `closeDebt(app)` | a debt ends at this or less, or at 0, and does not rise. To let it rise, add `{ riseBy }` |

The app's reader gives every saving and debt a number, and `{ id }` says which one is meant. Without it, it is number 0. In Blend's test pool, 0 is a loan in lumens and 1000 are savings in lumens, so savings there need `{ id: 1000 }`. Amounts are what the reader counts, for Blend shares and not lumens.

Give `end` to the wallet's `say(end)` to get the sentence, and to `run(steps, end)` to pay. The owner's passkey must sign it. `scripts/loan.mjs` shows all of it.

## Let a wallet protect savings in your app

VOW compares the owner's savings and debts in your app before and after every payment that touches it. It asks a small **reader contract** with one function, `look`:

```rust
#![no_std]
use soroban_sdk::{contract, contractimpl, Address, Env, Map};
use vow_position::Position; // contracts/position in this repository

#[contract]
pub struct MyReader;

#[contractimpl]
impl MyReader {
    /// What does `who` have inside `app`?
    pub fn look(e: Env, app: Address, who: Address) -> Position {
        let (saved, owed) = MyAppClient::new(&e, &app).position(&who);
        Position {
            keep: Map::from_array(&e, [(0, saved)]), // numbers that may not fall
            debt: Map::from_array(&e, [(0, owed)]),  // numbers that may not rise
        }
    }
}
```

`MyAppClient` stands for your own contract. A complete one, for Blend, has 40 lines: [contracts/blend_reader](../contracts/blend_reader/src/lib.rs).

- Return amounts or shares, never a value in dollars. A price that moves would look like a loss.
- Give every coin or pool its own number, and never use that number for something else later.
- Return the same answer for the same state, and write nothing.
- List everything the owner could lose. What your reader leaves out is not protected.
- Do not let anybody change the reader. If its code changes, the wallet refuses your app until the owner adds it again.

An app without a reader can be added too. The wallet then says: "Warning: nothing reads your savings there, so this wallet cannot protect them."
