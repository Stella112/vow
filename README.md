# VOW

**Pay with your eyes closed.**<br>
**You approve how it ends.**

VOW is a talking Stellar wallet. You hear how a payment will end, you approve that ending, and anything else is cancelled.

[![One scam, two wallets. The ordinary wallet's savings went from 200 to 0. The VOW wallet still has 200, and the wallet contract stopped the payment.](docs/two-wallets.png)](https://vow-wallet.duckdns.org/#two-wallets)

> Stellar's test network only. Test money, worth nothing. The contract is not audited.

## Try it now

**[vow-wallet.duckdns.org](https://vow-wallet.duckdns.org/#two-wallets)**: press **Rob them both**. One press, nothing to install, no wallet and no passkey needed.

One request from a dishonest shop goes to an ordinary Stellar account and to a VOW wallet, both for real, in about half a minute. **See how it was stopped** then lists what happened inside, from Stellar's own record. Our server holds the throwaway keys of both demo wallets, so both approvals there are simulated.

Do you think we chose easy scams? **[Be the thief](https://vow-wallet.duckdns.org/#thief)**: write your own attack, with up to three hidden steps, against a wallet that approved one honest payment. Stellar runs it for real. An attack that could never work is not sent, and the page says so.

Then **try it with your own finger**: create a wallet, pay the honest shop, and let the [scam shop](https://vow-shops.duckdns.org) try to rob you. The steps are [below](#what-to-press).

## A spending limit is not enough

A spending limit says how much may leave. VOW says how it must end.

**The payment worked. The loan is still there.** A wallet borrowed 100 lumens from Blend's own test pool and paid 100 back. In that minute the loan had grown.

| What was approved | What happened |
|---|---|
| Pay 100 back, with only a spending limit | [paid](https://stellar.expert/explorer/testnet/tx/92d93f43e63a1e9bbc0d2dc547ec1895bb32631c85cf960d0e19d293f50e3d50), and 0.0005572 lumens were still owed, which keep growing |
| Pay 100 back, "the loan ends at 0" | [refused](https://stellar.expert/explorer/testnet/tx/d28ca91a274d47c94c5dbade6d9314872811dc985d4364dedc46821234d915b9), nothing moved |
| Pay a little more, "the loan ends at 0" | [paid](https://stellar.expert/explorer/testnet/tx/7d7fb5a93f2515215351825a216a37823b8c93f352562f773a634b2d7ea61e1b), the debt is 0, and Blend gave the rest back |
| The same, but the request also sends savings to a thief | [refused](https://stellar.expert/explorer/testnet/tx/24aa76c6906b47fc833df5850b16e37bcfe186a1c63f4a75c8282cec2037c83c) |

**[Run the first two yourself](https://vow-wallet.duckdns.org/#loan)**, for real, with one press. [Agent Card](https://github.com/402md/agentcard) is a good example of a spending limit on Stellar: an AI agent pays with a card that has a daily cap and a most per payment.

## Who needs this

**The problem.** A wallet asks you to approve instructions that you cannot check. If you are blind, you also have to trust whatever the website reads aloud. One bad approval can empty an account.

**The first users we build for** are blind and low-vision people who already use a phone with a screen reader. Whoever needs somebody else to read a payment has to trust that person, and that person can lie. One blind Nigerian asked, "How do I sign what I cannot see?" ([Vanguard, January 2026](https://www.vanguardngr.com/?p=2795221)). TechCabal puts the number of blind people in Nigeria at [more than 7 million](https://techcabal.com/2025/10/06/uba-braille-account-opening-forms/).

**Sighted people have the same problem.** On 1 April 2026, attackers took about $285 million from Drift after its approvers signed requests that looked routine but carried hidden permissions ([TRM Labs](https://www.trmlabs.com/es/resources/blog/north-korean-hackers-attack-drift-protocol-in-285-million-heist)).

**How they would get it:** as a link that opens in the phone's browser. There is no app to install, no secret words to write down and no coin to buy first for fees.

**What is not proven yet:** we have no users yet. No blind person has tested it, no real screen reader and no real phone has been tried, and nobody has paid with real money.

**The answer.** The wallet contract itself writes one plain sentence:

> "Corner Shop gets 50 dollars. You pay at most 50 dollars and keep at least 450. Nothing else changes."

Your phone reads it aloud, and your passkey signs that ending together with the payment. After the payment runs, the contract compares the real result with the ending. If they differ, Stellar undoes the whole transaction. Anything the sentence does not mention must not get worse. That covers the coins, savings and debts that the wallet watches, not everything on the blockchain.

**The same sentence, for everything else you do:**
- **Receipt**, under every payment: what you approved, next to what happened, read from Stellar.
- **Read my day**: what came in, what went out and what was stopped.
- **Savings and loans**: save, borrow and close a loan in Blend's own test pool, or swap at a price that two feeds check.
- **People and apps**: names you know, a lost phone, and a balance that only your earphones hear.
- **Two owners**: both must approve every payment, each on their own phone.
- **An AI assistant** can ask for a payment with a [link](skills/vow-pay/SKILL.md), and can never approve one.
- **Two of three helpers** for a lost phone: a contract and a proof, without pages yet.

## What VOW uses from Stellar's 2026 releases

| What | Why VOW needs it | Proof |
|---|---|---|
| **Shared contract code**, protocol 28 ([CAP-85](https://github.com/stellar/stellar-protocol/blob/master/core/cap-0085.md)) | Stellar made it easy to update many apps at once. VOW makes sure an app cannot change after you said yes: if its code is different, the payment is refused. VOW checks the code before every step, because the address stays the same when the code changes | [refused with 707](https://stellar.expert/explorer/testnet/tx/ebc9395fdf367ec212217fe1da29cc67e4bd631ab0b2f45f73c73d87d26dda5c) |
| **Address-bound approvals**, protocol 27 ([CAP-71-02](https://github.com/stellar/stellar-protocol/blob/master/core/cap-0071-02.md)) | An approval for one wallet cannot be used on another | [every payment uses it](https://stellar.expert/explorer/testnet/tx/ed441f0ddceda1e33cb8e4d4b5d57c767b2d75749022f5aaebd594679df5a8ca) |
| **Delegated authentication**, protocol 27 ([CAP-71-01](https://github.com/stellar/stellar-protocol/blob/master/core/cap-0071-01.md)), only for recovery | One dishonest helper cannot ask for a new key alone. Two of three must sign. **This is a contract, its tests and one proof. The pages for it are not built** | [one alone, refused](https://stellar.expert/explorer/testnet/tx/f7318b22121d29de26805be9afba9e84ca9e78e1667f800f992fc6adb871c412), [two of three](https://stellar.expert/explorer/testnet/tx/11ff1af157d04fce23e84182f6582631c2c40d484aef3b37f76f6b7cb03f5e60) |
| **Price oracles**: Reflector and Chainlink | A swap far below the market price is undone, also if the shop itself offered that price | [terrible price refused](https://stellar.expert/explorer/testnet/tx/85c8bfd906426efb2b8229af32aecb069bf1b2cff3e2353087f3a5cfc774dbeb), [honest swap](https://stellar.expert/explorer/testnet/tx/cf9415c28797226fa54efbcb7321d02ef8e5f915d7b181eb82fc18ffa87c643d) |
| **Blend**, its own test pool | Real savings and loans to protect, and a real loan to close | [savings theft refused](https://stellar.expert/explorer/testnet/tx/a176b47f200352dfc028a6d1f0e24da14389ee43dab6650df9ce08f26c1a7623), [loan refused](https://stellar.expert/explorer/testnet/tx/58b6ed411bc2923f10b83fd102696fc2b0039c7fe87b5e6db401cfd043e02bc3) |
| **Passkeys checked inside the contract** | A finger or face instead of secret words | the same payment |
| **A fee payer** | The owner needs no XLM | the same payment |

## How to run

You need [Node.js](https://nodejs.org) 22.18 or newer (tested with 26.4) and Chrome. You do not need Rust.

```
npm ci
npm run demo
```

`npm run demo` is the one command. It took 8 and a half minutes in our clean-folder test, and most of that is waiting for the test network. Then open **http://localhost:5173**. Use exactly `localhost`, because passkeys belong to one site name. The next time, `npm start` is enough.

**Environment variables:** none to set. The command makes its own throwaway test keys and writes them to a git-ignored `.env`, in the shape of [.env.example](.env.example). To run your own online copy, see [deploy](deploy).

It puts its own copy of everything on the test network, except our reader for Blend, repeats the honest payment, the first five attacks and the price checks, and replaces the addresses in `deployments/testnet.json`, `deployments/fair.json` and `shared/config.json` with its own.

No fingerprint, face or PIN on this computer? In Chrome open DevTools, then the three dots, More tools, WebAuthn, "Enable virtual authenticator environment", and add one with "internal" transport, resident keys and user verification.

### What to press

1. **Rob them both**, the first button. Then **See how it was stopped**.
2. **Create my wallet.** You get 500 test dollars, and four choices: **Pay**, **Read my day**, **Savings and loans**, **People and apps**.
3. **Savings and loans**, **Put 200 dollars in savings**, then **Approve this ending**.
4. **Pay**, **Go to the honest shop**, **Pay with VOW**. Type the price you agreed to: 50. Press **Next: hear the ending**, then **Hear the ending**, then **Approve this ending**. It says "Paid", your new balance, and the receipt.
5. **Pay**, **Go to the scam shop**. Open **More tricks**, pick "Empty the savings", **Pay with VOW**, type 50, **Next: hear the ending**. The page warns you. Press **Approve this ending anyway**. It says "Stopped. Your money is safe." The receipt shows the line that was not kept, and **See how it was stopped** shows each step.
6. Try the other tricks. Some are refused in the practice run, before anything is sent. The page says which.
7. **Savings and loans** again: **Swap dollars for lumens**, 10 dollars. **Save lumens in Blend**, 60. **Borrow lumens from Blend**, 20. Then **Pay back some**, or **Close my loan**.
8. **Read my day**: the totals are added up again from Stellar's records, and it says so if something is missing.
9. **People and apps**: give an address a name. After 1 day you can press **Make it count**. Until then you can cancel it. **Lost phone** and the balance for earphones are there too.
10. **All demos**, at the bottom of the first page and of your wallet: be the thief, the loan that is still there, and the tricked assistant.
11. **Read everything to me**, at the top, is for people who see the screen but do not read. The first press on a button only says what it does.

If you use a screen reader, tick the box at the top so that two voices never talk at once.

**A real helper for a lost phone.** On the trusted person's phone, or your own second device, open VOW and press **Share a wallet, or help somebody**, then **Help somebody else who loses a phone**. Open the link it gives you on your phone before you make your wallet. After that, open **People and apps**, **Lost phone** and send them the link you find there. Once they have opened it, that device, and not our server, can ask your wallet for a new key.

**A wallet for two people.** The second person opens VOW on their own phone and presses **Share a wallet, or help somebody**, then **Share a wallet with somebody**. Open the link it gives you on your phone before you make your wallet, and compare the numbers. Then send them the **Link for my partner**. From then on both of you approve every payment and every new name or app. Either of you alone can cancel a waiting change or stop a new key.

**Ask for a payment from your own website, or protect savings in your app.** A small example that works is in [docs/USE_VOW.md](docs/USE_VOW.md). To say in your own code how a VOW payment must end, copy [web/kit/ending.ts](web/kit/ending.ts), one small file that our own wallet page uses.

**Your assistant can shop for you. It cannot lie to you about the payment**, because your wallet tells you itself how the payment must end. The skill file [skills/vow-pay](skills/vow-pay/SKILL.md) teaches an AI assistant to make a VOW link. It holds no key and cannot approve. On the [assistant demo page](https://vow-shops.duckdns.org/assistant.html), a scripted assistant, not a live AI, is tricked by text that a shop hides. The wallet still tells you what the payment really does.

## Proof

We sent these attacks **on purpose**. An ordinary wallet stops at a failed practice run and sends nothing.

| What | Result |
|---|---|
| Honest payment of 50 dollars | [paid](https://stellar.expert/explorer/testnet/tx/ed441f0ddceda1e33cb8e4d4b5d57c767b2d75749022f5aaebd594679df5a8ca) |
| The shop takes 100 more than the price | [refused, 704](https://stellar.expert/explorer/testnet/tx/6b59efbabaf52bc7ef28a84dd76ae3ec404989c1541a07f43d83707cf128e19d) |
| The shop takes 100 of the 200 dollars in savings | [refused, 704](https://stellar.expert/explorer/testnet/tx/40aee7b6dc4c9667f9260008f3e5c8450037234c6bc0ba6a8045c5df35d4f3b2) |
| The shop borrows in the owner's name | [refused, 704](https://stellar.expert/explorer/testnet/tx/36ef73cbc5e0722ffd81f291d7eae8ab891bb845797cf19f90111b6769df0c67) |
| Salary lands after the yes, and a hidden step takes it | [refused, 719](https://stellar.expert/explorer/testnet/tx/d7f052f354db835bac44d34dc059b54638ba71b6266721e620a17a2ac7149af0) |
| A swap for a tenth of the market price | [refused, 801, by the price check](https://stellar.expert/explorer/testnet/tx/85c8bfd906426efb2b8229af32aecb069bf1b2cff3e2353087f3a5cfc774dbeb) |
| A loan paid back with too little, approved as "the loan ends at 0" | [refused, 704](https://stellar.expert/explorer/testnet/tx/d28ca91a274d47c94c5dbade6d9314872811dc985d4364dedc46821234d915b9) |
| The shop's code changes after the yes | [refused, 707](https://stellar.expert/explorer/testnet/tx/ebc9395fdf367ec212217fe1da29cc67e4bd631ab0b2f45f73c73d87d26dda5c) |

All proofs, with real Blend, moving prices, names, a lost phone, two owners and **the contract addresses**, are in [docs/PROOF.md](docs/PROOF.md). The wallet used above is [`CBIJWAG2KSLYXNKDDVA6DZ22ONULV6V7LEKU63HFHLO7KE76FTFAXJMQ`](https://stellar.expert/explorer/testnet/contract/CBIJWAG2KSLYXNKDDVA6DZ22ONULV6V7LEKU63HFHLO7KE76FTFAXJMQ).

**Tests on a computer:** 78 named tests of the wallet contract, 9 of the price check, 9 of the family recovery, and 20,000 random attacks, of which 1,242 went through and none broke an approved ending. What each test covers, and the holes we found in our own work, are in [docs/EVIDENCE.md](docs/EVIDENCE.md).

```
npm run test:unit
npm run test:browser
cargo test
```

The browser tests need `npm run setup` first (`npm run demo` includes it) and use Chrome. The last line needs Rust (tested with 1.96) and takes several minutes to build. To rebuild the contracts, use Stellar CLI 30.1: `stellar contract build`. [GitHub's checks](.github/workflows/checks.yml) run everything except the browser tests on every push. They also build the contracts again. The wallet file built there is **not** the same as the one on the test network, and we do not know why yet, so we show no "built from this code" badge. The file in `deployments/wasm` is the deployed one.

## How it works

```mermaid
flowchart LR
  S[Shop asks for a payment] --> P[Your page builds an ending]
  P --> C1[Wallet contract writes the sentence]
  C1 --> H[Phone reads it aloud]
  H --> K[Passkey signs that ending and the call]
  K --> R[Wallet contract runs the payment]
  R --> Q{Does the real result match?}
  Q -- yes --> Y[Paid]
  Q -- no --> N[Everything is undone]
```

The wallet contract checks, inside one transaction:
- only apps and buttons it knows, each with the same code fingerprint as when you added it
- every coin the payment touches or the sentence names: at least so much stays, and at most so much leaves
- your savings and debts in every app the payment touches or the sentence names, if that app has a reader contract
- each payee gets at least what the sentence said
- in a shared wallet, that both owners approved this same ending
- the approval is fresh, for this wallet, this site and these rules, and each payment number is used once

In a swap our page adds a second step, which asks the price check contract. If that refuses, everything is undone. The wallet contract does not demand this step.

The page writes the same sentence itself and refuses if the contract's differs. That catches mistakes, not a dishonest page.

| Folder | What is in it |
|---|---|
| `contracts/wallet` | the wallet contract and its tests |
| `contracts/blend_reader`, `contracts/position` | reads savings and debts in Blend |
| `contracts/fair_price` | compares a swap with Reflector and Chainlink |
| `contracts/family` | recovery by two of three helpers. No pages yet |
| `contracts/demo_*`, `honest_shop`, `scam_shop` | demo apps, some of which steal |
| `web/wallet`, `web/shops` | the talking page, the shops and the scripted assistant |
| `web/kit/ending.ts` | says how a payment must end. For other developers, and used by our page |
| `skills/vow-pay` | teaches an AI assistant to make a payment link |
| `server` | keeps demo wallets ready for the pages that need no wallet, pays network fees, makes the wallets, hands out test dollars and plays the recovery person. It cannot approve a payment for a wallet that you made, but its recovery key can ask for a new owner key, which your phone has 3 days to stop |
| `deploy` | how the live copy runs on a small server |
| `scripts`, `deployments` | testnet runs, their results, and the built contracts |

## What is simulated, and what it cannot do

**Real:** the contracts and transactions on Stellar's test network, Blend's own test pool, and the prices of Reflector and Chainlink.

**Simulated:**
- the approvals of the demo wallets in "Same scam. Two wallets.", "Be the thief" and "The payment worked. The loan is still there."
- the assistant on the shops page. It is a script
- the price feeds in two of our proofs, one too old and two that disagree, because nobody can break the real ones
- the passkey in our scripts and automatic tests. A real phone has not been tried yet
- the person you trust with recovery, unless you choose one. Otherwise our own test server plays that part
- the shops, Demo Savings, Demo Swap, Lucky Swap and the dollars

**It cannot:**
- read a day that is older than about 7 days. Stellar's free public server keeps no more
- show a payment that was stopped in the practice run on another phone. Such a payment has no Stellar record, so only the phone that saw it remembers it
- promise a good price to the last percent. A swap may be about 2 percent worse than the market. One of the two prices can be up to 25 hours old, the owners of the feeds can change them, and one test dollar is counted as one US dollar
- say the price check in the sentence that the contract writes. The page says it, and it is part of what you approve
- be shared by more than two people, or shared later. You choose the second owner before the wallet is made
- let the second owner approve hours later. Both must approve within about four minutes, with VOW open
- protect a shared wallet from its recovery person for ever. They can replace one owner's key at a time, and either owner has 3 days to stop each one
- open wallets made before 28 December 2026. The contract changed, so those test wallets must be made again
- hide how much you keep in the sentence of a payment, even when your balance is hidden
- protect a helper key that is kept in the helper's browser. If that browser is cleared, the helper can no longer help
- stop you approving a scammer by choice
- help if the phone itself is hacked. It can lie about what it reads aloud
- help if somebody changes the wallet page itself, or if the Stellar server it asks lies. The page could then say one thing and have you sign another
- protect savings in an app that has no reader contract. The wallet warns you when you add one
- see everything that runs on the blockchain. Each app must be described to the wallet first
- see code swapped inside one single call, or deeper contracts that an app uses. The ending check is what protects you there
- make a refused payment free. The network can still charge a fee, which our fee payer pays
- say in the contract's sentence what a Blend saving or loan is worth. Blend counts in shares, so the sentence says "units". The page shows the worth beside it
- stop Blend from selling your savings there if your loan grows too big. The page lets you borrow at most half of what they are worth, and a loan grows every moment
- keep out somebody who has your recovery link, or whoever holds the recovery key (the helper you chose, or our test server). They can ask for a new key, and your phone has 3 days to stop it
- stop whoever holds and can unlock the old phone from stopping a recovery again and again

The automatic accessibility check found no problems on the screens it visits. It does not replace a person with a screen reader.

## Similar projects

- **[Stacks post-conditions](https://docs.stacks.co/get-started/build-a-frontend/post-conditions.md)**: conditions attached to a transaction, enforced by the Stacks network itself.
- **[Lighthouse](https://github.com/Jac0xb/lighthouse)** on Solana: checks added to a transaction that make it fail if account state is not as expected.
- **[Truepane](https://github.com/enzoblain/Truepane)** on Stellar: the wallet contract refuses a payment whose payee and amount differ from what the browser's own payment dialog showed.
- **[Leash](https://github.com/scottof/leash)** on Stellar: an agent may act on a Blend loan only inside a signed mandate, checked by a contract.
- **[Previa](https://github.com/Expat-Q/Previa)** on Stellar: screens an AI agent's payments before they run, with a daily limit enforced by a contract.
- **[Agent Card](https://github.com/402md/agentcard)** on Stellar: a card for an AI agent with a daily cap and a most per payment, enforced on the network.
- **[Dialtone](https://github.com/edycutjong/dialtone)** on Stellar: lets an older parent pay by talking, and makes every new payee wait. VOW checks how each payment ends, including savings and debts.

So checking the result is not a new idea. What VOW combines is a sentence written by the contract from the very ending that is signed, spoken aloud, and covering savings and debts as well as coins.

## How AI was used

The idea, rules and limits come from the project owner. Claude Code wrote the code, tests and documents, and separate AI helpers attacked the work and checked its claims. AI is not part of the product: no AI writes the sentence or decides a payment.

## Licence

[MIT](LICENSE)
