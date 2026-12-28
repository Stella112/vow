# Text for the submission form

You submit this yourself. Only the video link is still missing.

**Name:** VOW

**One line:** Pay with your eyes closed. You approve how it ends: anything else is cancelled.

**Links**
- Code: https://github.com/Stella112/vow
- Live page: https://vow-wallet.duckdns.org
- Video: UNKNOWN, not recorded yet

**What it does**

Wallets ask people to approve instructions they cannot check. For a blind person it is worse: the website decides what gets read aloud. VOW is a Stellar smart wallet that works the other way round. You approve an ending. The wallet contract writes it as one sentence, such as "Corner Shop gets 50 dollars. You pay at most 50 dollars and keep at least 450. Nothing else changes." Your phone reads it aloud and your passkey signs that ending, together with the call that must reach it. If the real result breaks it, the whole transaction is undone.

**Try this first**

Open the live page and press "Rob them both". One scam request goes to an ordinary Stellar account and to a VOW wallet, both for real on testnet. The ordinary one loses its savings. VOW keeps them, and "See how it was stopped" shows each step from Stellar's own record. No wallet or passkey is needed. Then press "Be the thief" and write your own attack, with up to three hidden steps. The approvals on these two pages are simulated by our server.

**Why a spending limit is not enough**

A spending limit says how much may leave. VOW says how it must end. We borrowed 100 lumens from Blend's own test pool and paid 100 back, but the loan had grown a little.

- With only a spending limit it was paid, and a little was still owed: https://stellar.expert/explorer/testnet/tx/92d93f43e63a1e9bbc0d2dc547ec1895bb32631c85cf960d0e19d293f50e3d50
- With the ending "the loan ends at 0", the same payment was refused: https://stellar.expert/explorer/testnet/tx/d28ca91a274d47c94c5dbade6d9314872811dc985d4364dedc46821234d915b9
- A little more, with that same ending, closed the loan at exactly 0: https://stellar.expert/explorer/testnet/tx/7d7fb5a93f2515215351825a216a37823b8c93f352562f773a634b2d7ea61e1b
- One press runs the first two for real, with approvals simulated by our server: https://vow-wallet.duckdns.org/#loan

**What it uses from Stellar's 2026 releases**

- Protocol 28, shared contract code (CAP-85): Stellar made it easy to update many apps at once. VOW makes sure an app cannot change after you said yes.
- Protocol 27, address-bound approvals (CAP-71-02): an approval for one wallet cannot be used on another.
- Protocol 27, delegated authentication (CAP-71-01), only for recovery: two of three helpers must sign before anybody can ask for a new key. This is a contract, its tests and a proof. The pages for it are not built.
- Reflector and Chainlink price feeds: a swap far below the market price is undone.
- Blend: the wallet reads real savings and debts in Blend's test pool and protects them.
- Passkeys checked inside the contract, and a fee payer, so the owner needs no XLM.

**Also in it:** a receipt under every payment, what you approved next to what happened; "Read my day", which reads out what came in, what went out and what was stopped; borrowing and closing a loan; a wallet for two people, where both must approve; earphones-only balances; a helper for a lost phone; a link with which an AI assistant can ask for a payment but never approve one; and `web/kit/ending.ts`, one small file with which other developers can say how a payment must end.

**Proof on testnet**
- Honest payment: https://stellar.expert/explorer/testnet/tx/ed441f0ddceda1e33cb8e4d4b5d57c767b2d75749022f5aaebd594679df5a8ca
- Refused, sent on purpose. Scam: takes 100 more than the price: https://stellar.expert/explorer/testnet/tx/6b59efbabaf52bc7ef28a84dd76ae3ec404989c1541a07f43d83707cf128e19d
- Refused, sent on purpose. Scam: takes 100 of the 200 dollars in savings: https://stellar.expert/explorer/testnet/tx/40aee7b6dc4c9667f9260008f3e5c8450037234c6bc0ba6a8045c5df35d4f3b2
- Refused, sent on purpose. Scam: borrows in the owner's name: https://stellar.expert/explorer/testnet/tx/36ef73cbc5e0722ffd81f291d7eae8ab891bb845797cf19f90111b6769df0c67
- Refused, sent on purpose. Scam: 100 salary lands after the yes and a hidden step takes it: https://stellar.expert/explorer/testnet/tx/d7f052f354db835bac44d34dc059b54638ba71b6266721e620a17a2ac7149af0
- Refused, sent on purpose. Scam: the shop's owner switches its code after the yes (real shared code, protocol 28): https://stellar.expert/explorer/testnet/tx/ebc9395fdf367ec212217fe1da29cc67e4bd631ab0b2f45f73c73d87d26dda5c
- Refused, sent on purpose. Real Blend: savings withdrawn to a thief: https://stellar.expert/explorer/testnet/tx/a176b47f200352dfc028a6d1f0e24da14389ee43dab6650df9ce08f26c1a7623
- Refused, sent on purpose. Real Blend: loan in the owner's name, money to a thief: https://stellar.expert/explorer/testnet/tx/58b6ed411bc2923f10b83fd102696fc2b0039c7fe87b5e6db401cfd043e02bc3
- Refused, sent on purpose. A swap for a tenth of the market price, stopped by the price check: https://stellar.expert/explorer/testnet/tx/85c8bfd906426efb2b8229af32aecb069bf1b2cff3e2353087f3a5cfc774dbeb
- Refused, sent on purpose. Recovery, one helper alone: https://stellar.expert/explorer/testnet/tx/f7318b22121d29de26805be9afba9e84ca9e78e1667f800f992fc6adb871c412
- Recovery, two of three helpers: https://stellar.expert/explorer/testnet/tx/11ff1af157d04fce23e84182f6582631c2c40d484aef3b37f76f6b7cb03f5e60
- Two owners, both approve: https://stellar.expert/explorer/testnet/tx/1865734f949eacd6a41b43dbbb7323db0ae46cfa416a6cfe83fdb87f098ed3b3
- Two owners, only one approves, refused, sent on purpose: https://stellar.expert/explorer/testnet/tx/4d75d865ad6386fa8282c949f10b470f7ee0596647ed51f048723ac0ed0dbdd9
- Wallet contract: CBIJWAG2KSLYXNKDDVA6DZ22ONULV6V7LEKU63HFHLO7KE76FTFAXJMQ

**Who it is for**

People who cannot see the screen, and anybody who has ever approved something without understanding it. We have no users yet.

**Honest limits**

Test network only and not audited. In all the linked proofs the passkey is simulated by a software key. No real phone, no real screen reader and no blind person has tested it yet. The shops, Demo Savings, Demo Swap and the dollars are stand-ins, and so is the recovery person if the owner chooses none. The assistant on the shops page is a script. It does not stop you approving a scammer by choice, a hacked phone or a changed page can lie, each app must be described to the wallet first, and a refused payment can still cost a network fee. Checking results is not new: Stacks and Lighthouse on Solana do related things, and Agent Card is a spending limit on Stellar.

**AI tools:** Claude Code wrote the code and tests under the owner's plan. No AI runs inside the product.

## Before you press submit
- [ ] Read the official rules page again. Our tools cannot open it (HTTP 405)
- [ ] Everybody in the team is 18 or older
- [x] The code is public, and opens without signing in
- [ ] The video link opens in a private window
