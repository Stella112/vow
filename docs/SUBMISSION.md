# Text for the submission form

You submit this yourself. Fill in every `UNKNOWN` first.

**Name:** VOW

**One line:** Pay with your eyes closed: approve how a payment must end, and if that ending is broken, the payment is undone.

**Links**
- Code: https://github.com/Stella112/vow
- Live page: https://vow-wallet.duckdns.org
- Video: UNKNOWN, not recorded yet

**What it does**

Wallets ask people to approve instructions they cannot check. For a blind person it is worse: the website decides what gets read aloud. VOW is a Stellar smart wallet that works the other way round. You approve an ending. The wallet contract writes it as one sentence, such as "Corner Shop gets 50 dollars. You pay at most 50 dollars and keep at least 450. Nothing else changes." Your phone reads it aloud and your passkey signs that ending, together with the call that must reach it. If the real result breaks it, the whole transaction is undone.

**Try this first**

Press "See the same scam hit two wallets", then "Rob them both". One scam request goes to an ordinary Stellar account and to a VOW wallet, both for real on testnet. The ordinary one loses its savings. VOW keeps them, and "See how" shows the failed check from Stellar's own record. No wallet or passkey is needed. Both approvals there are simulated by our server.

**Why Stellar**

The wallet is a Soroban custom account. It checks passkeys inside the contract, uses the newer signature type from protocol 27, and refuses the shared-code trick that protocol 28 makes possible. It reads savings and debts in Blend, and "at least" in the ending protects a swap when the price moves. Two people can share a wallet: both passkeys must approve the same ending, and either person alone can stop a change.

**Proof on testnet**
- Honest payment: https://stellar.expert/explorer/testnet/tx/ed441f0ddceda1e33cb8e4d4b5d57c767b2d75749022f5aaebd594679df5a8ca
- Refused, sent on purpose. Scam: takes 100 more than the price: https://stellar.expert/explorer/testnet/tx/6b59efbabaf52bc7ef28a84dd76ae3ec404989c1541a07f43d83707cf128e19d
- Refused, sent on purpose. Scam: empties the savings: https://stellar.expert/explorer/testnet/tx/40aee7b6dc4c9667f9260008f3e5c8450037234c6bc0ba6a8045c5df35d4f3b2
- Refused, sent on purpose. Scam: borrows in the owner's name: https://stellar.expert/explorer/testnet/tx/36ef73cbc5e0722ffd81f291d7eae8ab891bb845797cf19f90111b6769df0c67
- Refused, sent on purpose. Scam: 100 salary lands after the yes and a hidden step takes it: https://stellar.expert/explorer/testnet/tx/d7f052f354db835bac44d34dc059b54638ba71b6266721e620a17a2ac7149af0
- Refused, sent on purpose. Scam: the shop's owner switches its code after the yes (real shared code, protocol 28): https://stellar.expert/explorer/testnet/tx/ebc9395fdf367ec212217fe1da29cc67e4bd631ab0b2f45f73c73d87d26dda5c
- Refused, sent on purpose. Real Blend: savings withdrawn to a thief: https://stellar.expert/explorer/testnet/tx/a176b47f200352dfc028a6d1f0e24da14389ee43dab6650df9ce08f26c1a7623
- Refused, sent on purpose. Real Blend: loan in the owner's name, money to a thief: https://stellar.expert/explorer/testnet/tx/58b6ed411bc2923f10b83fd102696fc2b0039c7fe87b5e6db401cfd043e02bc3
- Two owners, both approve: https://stellar.expert/explorer/testnet/tx/1865734f949eacd6a41b43dbbb7323db0ae46cfa416a6cfe83fdb87f098ed3b3
- Two owners, only one approves, refused, sent on purpose: https://stellar.expert/explorer/testnet/tx/4d75d865ad6386fa8282c949f10b470f7ee0596647ed51f048723ac0ed0dbdd9
- Wallet contract: CBIJWAG2KSLYXNKDDVA6DZ22ONULV6V7LEKU63HFHLO7KE76FTFAXJMQ

**Who it is for**

People who cannot see the screen, and anybody who has ever approved something without understanding it. We have no users yet.

**Honest limits**

Test network only and not audited. In all the linked proofs the passkey is simulated by a software key. No real phone, no real screen reader and no blind person has tested it yet. The shops, Demo Savings, Demo Swap and the dollars are stand-ins, and so is the recovery person if the owner chooses none. It does not stop you approving a scammer by choice, a hacked phone or a changed page can lie, each app must be described to the wallet first, and a refused payment can still cost a network fee. Checking results is not new: Stacks and Lighthouse on Solana do related things.

**AI tools:** Claude Code wrote the code and tests under the owner's plan. No AI runs inside the product.

## Before you press submit
- [ ] Read the official rules page again. Our tools cannot open it (HTTP 405)
- [ ] Everybody in the team is 18 or older
- [x] The code is public, and opens without signing in
- [ ] The video link opens in a private window
