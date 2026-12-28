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

**Why Stellar**

The wallet is a Soroban custom account. It checks passkeys inside the contract, uses the newer signature type from protocol 27, and refuses the shared-code trick that protocol 28 makes possible. It reads savings and debts in Blend, and "at least" in the ending protects a swap when the price moves.

**Proof on testnet**
- Honest payment: https://stellar.expert/explorer/testnet/tx/8c352de0404e463a6be65fb469346a1aa0912249132c48d7afb1bb43db0eeebd
- Refused, sent on purpose. Scam: takes 100 more than the price: https://stellar.expert/explorer/testnet/tx/4fac3a9a3de877ec135131c3bf66e4420f1da59efb53d0ca159a4db46649a3ef
- Refused, sent on purpose. Scam: empties the savings: https://stellar.expert/explorer/testnet/tx/9d8c0abb4e788243a47809a769a17e76ebcedced172159778f04127cff05b429
- Refused, sent on purpose. Scam: borrows in the owner's name: https://stellar.expert/explorer/testnet/tx/4b56ccf4ffc66ac50baf933041f10c3db54f5b4e91b505413c86bfa3b13efacb
- Refused, sent on purpose. Scam: 100 salary lands after the yes and a hidden step takes it: https://stellar.expert/explorer/testnet/tx/207e580b9161454cb31d2e85b158f5ac5d2897370d4472e0c08d6213eb9bc766
- Refused, sent on purpose. Scam: the shop's owner switches its code after the yes (real shared code, protocol 28): https://stellar.expert/explorer/testnet/tx/e427f975d281d9558bc71f8c57efbfa5fdc1c10d42f775f480d8aea235fcb2a9
- Refused, sent on purpose. Real Blend: savings withdrawn to a thief: https://stellar.expert/explorer/testnet/tx/bcf889106ebfcdced4f3497bd3438366376ed0713f489acb81eeefe59e733e5e
- Refused, sent on purpose. Real Blend: loan in the owner's name, money to a thief: https://stellar.expert/explorer/testnet/tx/5ab5bed3421501335021a432f5075135f2809dfd79f56cb605a844fc065353c0
- Wallet contract: CBHLWWYKUTR4VXHW5JVBM3MVE3YCYP4BEGT2AX4LWIUQTZSBP55WNOEQ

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
