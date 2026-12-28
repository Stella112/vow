# What VOW protects, what it trusts, and what it does not cover

VOW runs on Stellar's test network only, with test money. **Nobody independent has audited it.** Please do not use this code for real money.

## What the wallet contract protects

After the owner approves an ending, the contract checks the result, and Stellar undoes the whole transaction if:

- more of any coin leaves than the ending allows, or less stays
- a payee gets less than promised
- savings fall or debts rise in an app the payment touches, unless the ending says so
- an app the wallet does not know is asked, or a known app is asked for something the wallet never allows
- an app's code is not the code the wallet met
- somebody else gets control of an app the owner controls
- the approval's time limit has passed or is more than five minutes away, the approval was used before, is for another wallet, website or network, or came from a phone that was not unlocked
- in a shared wallet, one of the two owners did not approve

New apps and names count only after one day, and a new phone key only after three days. Until then the owner can cancel.

## What it trusts

- **The phone.** A hacked phone can say one thing and sign another.
- **The page.** Whoever serves a changed copy of it can lie. The page writes the contract's sentence a second time by itself and stops if the two differ, but a changed page would leave that out.
- **Stellar's public server**, for what the page shows. It cannot move money. The page asks one server only.
- **The readers.** Savings in another app are seen through a reader contract. A wrong reader hides a loss.
- **Reflector and Chainlink**, for the price of a swap. Their owners can change those contracts. One of the two prices may be up to 25 hours old, because that feed moves only when the price does.
- **Whoever the owner chose for a lost phone**, up to a point: they can ask for a new key, and the old phone has three days to stop it.

## What it does not cover

- Approving a scammer by choice.
- Everything else that happens in a transaction. The contract checks the owner's money, savings and debts in the apps that are touched. It cannot see the whole blockchain.
- Savings in an app that was added without a reader. The wallet says so when the app is added.
- A network fee for a refused payment. Our fee payer pays it.
- A price check that somebody left out. Our page adds it to every swap, and the wallet contract does not demand it.
- The price check is not part of the spoken sentence of the contract. The page says it, and it is part of what the owner approves.

## Our server

It pays fees and makes demo wallets. It holds throwaway test keys and can approve nothing for a wallet that a person made. It sends only calls to wallets that it made itself. A payment or a change needs that wallet's own approval for exactly that call. Making a change count after its wait needs none, and a request for a new key is signed by the helper, or by our server's recovery key for whoever has the owner's recovery link. The demo wallets of "Same scam. Two wallets.", "Be the thief" and "The payment worked. The loan is still there." are different: our server holds their keys, and the pages say so. It signs only payments that it builds itself from a fixed list, with an ending that it checks. For the loan that is one payment: exactly what was borrowed, back to Blend, at most twice for each wallet. If an owner chooses nobody to help with a lost phone, our server's test key plays that part, and the screen says that too.

## Packages

`npm audit` reports two high findings (28 December 2026). Both are about `axios`, which Stellar's own kit, `@stellar/stellar-sdk` 17.5.0, lists as a dependency. The proposed repair would install an older kit, so we did not take it. We checked whether our code can reach it: we import the kit's standard entry, which uses the browser's own `fetch`. After a build, no file in `dist` contains the `axios` package. The word is there, because the kit's small replacement for it, `feaxios`, uses the same names. The kit loads it only from its separate `/axios` entries, which we never import.

## Found something?

Open an issue at https://github.com/Stella112/vow/issues. No real money is at risk, so it can be public.
