# Use VOW from your website or app

## Ask for a payment with a link

A request is a link with one call in it. It has no price, no sentence and no ending: the owner types the price, and the wallet contract writes the sentence. So your page cannot tell the owner anything false.

This page works as it is. Put in your own address, the coin and the amount. One of our browser tests opens exactly this example.

```html
<!doctype html>
<title>My shop</title>
<button id="pay">Pay 7 dollars with VOW</button>
<script>
  const WALLET = "https://vow-wallet.duckdns.org";
  const DOLLARS = "CDB2VHONKTORCHKKHWD7LUQUJ7Y2VE6WHIT5LUHFFYPHYSCBEDYFVENL"; // the test coin, worth nothing
  const MY_ADDRESS = "GD7QCEKDNR4NXZMMWOI7TTPEOB3G3VBSFRM74BKB65XPVZJKCQU3BSYU"; // put your own testnet address here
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

`MyAppClient` stands for your own contract. A complete one, for Blend, has 45 lines: [contracts/blend_reader](../contracts/blend_reader/src/lib.rs).

- Return amounts or shares, never a value in dollars. A price that moves would look like a loss.
- Give every coin or pool its own number, and never use that number for something else later.
- Return the same answer for the same state, and write nothing.
- List everything the owner could lose. What your reader leaves out is not protected.
- Do not let anybody change the reader. If its code changes, the wallet refuses your app until the owner adds it again.

An app without a reader can be added too. The wallet then says: "Warning: nothing reads your savings there, so this wallet cannot protect them."
