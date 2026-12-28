# VOW: pay with your eyes closed

VOW is a talking Stellar wallet where you approve how a payment must **end**, and the wallet contract undoes the payment if that ending is broken.

> Test network only. Test money, worth nothing. The contract is not audited.

**The problem.** A wallet asks you to approve instructions that you cannot check. If you are blind, you also have to trust whatever the website reads aloud. One bad approval can empty an account.

**The answer.** The wallet contract itself writes one plain sentence:

> "Corner Shop gets 50 dollars. You pay at most 50 dollars and keep at least 450. Nothing else changes."

Your phone reads that sentence aloud, and your passkey signs that ending together with the payment. After the payment runs, the contract compares the real result with the ending. If they differ, Stellar undoes the whole transaction. Anything the sentence does not mention must not get worse.

## Try it

**Live link:** [vow-wallet.duckdns.org](https://vow-wallet.duckdns.org), with [two demo shops](https://vow-shops.duckdns.org). Test money only.

**On your computer.** You need [Node.js](https://nodejs.org) 22.18 or newer (tested with 26.4) and Chrome. You do not need Rust.

```
npm ci
npm run demo
```

It took 6 minutes in our clean-folder test, and most of that is waiting for the test network. The next time, `npm start` is enough.

`npm run demo` makes its own throwaway test keys in a git-ignored `.env`, puts its own copy of everything on Stellar's test network, and repeats the honest payment, the five attacks and the three swaps. It replaces the addresses in `deployments/testnet.json`, `deployments/swap.json` and `shared/config.json` with its own.

Then open **http://localhost:5173**. Use exactly `localhost`, because passkeys belong to one site name.

No fingerprint, face or PIN on this computer? In Chrome open DevTools, then the three dots, More tools, WebAuthn, "Enable virtual authenticator environment", and add one with "internal" transport, resident keys and user verification.

## The quickest look: the same scam, two wallets

Press **See the same scam hit two wallets**, then **Rob them both**. You need no wallet, no passkey and no typing. One request from the scam shop goes to an ordinary Stellar account and to a VOW wallet, both for real on the test network, in about 20 seconds.

| | An ordinary wallet that approves it | VOW, approving the same scam |
|---|---|---|
| Savings | 200, then 0 | 200, then 200 |
| In hand | 500, then 450 | 500, then 500 |
| One real run | [went through](https://stellar.expert/explorer/testnet/tx/31362a6007a8a4deb4857e580197fc7252ca9cb8d4920318ab6679b76ebc8075) | [refused with 704](https://stellar.expert/explorer/testnet/tx/ccf53cffc8ab1495ab6416d73017595722dfd316331b8d057351295af923d04b) |

**See how** lists what happened inside, step by step, from Stellar's own record of the two payments. The page reads every balance from Stellar before and after, and says so if anything did not go as planned. Our server holds the throwaway keys of both wallets, so both approvals are simulated. Some ordinary wallets show a warning first, and so does VOW. Here both approve anyway.

## What to press

1. **Create my wallet.** You get 500 test dollars.
2. **Put 200 dollars in savings**, then **Approve this ending**.
3. **Go to the honest shop**, **Pay with VOW**. Type the price you agreed to: 50. Press **Next: hear the ending**, then **Hear the ending**, then **Approve this ending**. It says "Paid" and your new balance.
4. **Back to my wallet**, **Go to the scam shop**. Pick "Empty the savings", **Pay with VOW**, type 50, **Next: hear the ending**. The page warns you. Press **Approve this ending anyway**. It says "Stopped. Your money is safe.", what the payment tried to do, and links to the failed transaction.
5. Try the other tricks. Some are refused in the practice run, before anything is sent. The page says which.
6. **People and apps**: give an address a name. After 1 day you can press **Make it count**. Until then you can cancel it.
7. **Lost phone**: see your recovery link and how it works.
8. **Swap dollars for lumens**, then **Save in Blend**. The swap is a demo. The Blend pool is Blend's own test pool.
9. **Only in my earphones** keeps the balance off the screen. VOW cannot check that earphones are in, so it asks you.
10. **Read everything to me**, at the top, is for people who see the screen but do not read. The first press on a button only says what it does.

**A real helper for a lost phone.** On the trusted person's phone, or your own second device, open VOW and press **Help somebody else who loses a phone**. Open the link it gives you on your phone before you make your wallet. From then on that device, and not our server, can ask your wallet for a new key.

**A wallet for two people.** The second person opens VOW on their own phone and presses **Share a wallet with somebody**. Open the link it gives you on your phone before you make your wallet, and compare the numbers. Then send them the **Link for my partner**. From then on both of you approve every payment and every new name or app. Either of you alone can cancel a waiting change or stop a new key.

**Ask for a payment from your own website.** Link to `https://vow-wallet.duckdns.org/#request=` followed by this JSON in base64url: `{"to": "<test dollar contract>", "f": "transfer", "args": [{"address": "WALLET"}, {"address": "<your address>"}, {"i128": "500000000"}]}`. That is 50 dollars, with 7 decimals. The owner types the price themselves, and hears "SOMEBODY NEW" until they give you a name. Any other contract must first be added to the wallet as an app, and the page only offers the apps it knows.

If you use a screen reader, tick the box at the top so that two voices never talk at once.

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

The page writes the same sentence itself and refuses if the contract's differs. That catches mistakes, not a dishonest page.

| Folder | What is in it |
|---|---|
| `contracts/wallet` | the wallet contract and its tests |
| `contracts/blend_reader`, `contracts/position` | reads savings and debts in Blend |
| `contracts/demo_*`, `honest_shop`, `scam_shop` | demo apps, some of which steal |
| `web/wallet`, `web/shops` | the talking page and the shops |
| `server` | keeps pairs of demo wallets ready for "Same scam. Two wallets.", pays network fees, makes the wallets, hands out test dollars and plays the recovery person. It cannot approve a payment, but its recovery key can ask for a new owner key, which your phone has 3 days to stop |
| `deploy` | how the live copy runs on a small server |
| `scripts`, `deployments` | testnet runs, their results, and the built contracts |

## Attacks, with proof

The honest payment: [ed441f0d](https://stellar.expert/explorer/testnet/tx/ed441f0ddceda1e33cb8e4d4b5d57c767b2d75749022f5aaebd594679df5a8ca), paid, network fee 0.0198 test XLM.

An ordinary wallet stops at a failed practice run and sends nothing. We sent these **on purpose**, so that you can see Stellar refuse them.

| Attack | Expected | What happened | Record |
|---|---|---|---|
| takes 100 more than the price | wallet refuses, 704 "different ending" | refused with 704, money unchanged | [6b59efba](https://stellar.expert/explorer/testnet/tx/6b59efbabaf52bc7ef28a84dd76ae3ec404989c1541a07f43d83707cf128e19d) |
| empties the savings | wallet refuses, 704 "different ending" | refused with 704, money unchanged | [40aee7b6](https://stellar.expert/explorer/testnet/tx/40aee7b6dc4c9667f9260008f3e5c8450037234c6bc0ba6a8045c5df35d4f3b2) |
| borrows in the owner's name | wallet refuses, 704 "different ending" | refused with 704, money unchanged | [36ef73cb](https://stellar.expert/explorer/testnet/tx/36ef73cbc5e0722ffd81f291d7eae8ab891bb845797cf19f90111b6769df0c67) |
| 100 salary lands after the yes and a hidden step takes it | wallet refuses, 719 "too much out" | refused with 719, money unchanged | [d7f052f3](https://stellar.expert/explorer/testnet/tx/d7f052f354db835bac44d34dc059b54638ba71b6266721e620a17a2ac7149af0) |
| the shop's owner switches its code after the yes (real shared code, protocol 28) | wallet refuses, 707 "code changed" | refused with 707, money unchanged | [ebc9395f](https://stellar.expert/explorer/testnet/tx/ebc9395fdf367ec212217fe1da29cc67e4bd631ab0b2f45f73c73d87d26dda5c) |
| On real Blend: savings withdrawn to a thief | wallet refuses, 704 "different ending" | refused with 704, money unchanged | [a176b47f](https://stellar.expert/explorer/testnet/tx/a176b47f200352dfc028a6d1f0e24da14389ee43dab6650df9ce08f26c1a7623) |
| On real Blend: loan in the owner's name, money to a thief | wallet refuses, 704 "different ending" | refused with 704, money unchanged | [58b6ed41](https://stellar.expert/explorer/testnet/tx/58b6ed411bc2923f10b83fd102696fc2b0039c7fe87b5e6db401cfd043e02bc3) |

Also on real Blend: saving 50 lumens [1fa01653](https://stellar.expert/explorer/testnet/tx/1fa0165374384fa7ad91aacb20c70c9d6cb9c4bb6c7727448b634b84321a76f5) and taking 20 back [e170eccc](https://stellar.expert/explorer/testnet/tx/e170eccc78cf6500bfecf5c5420a4cb2b50d04caade3f4ef93ba0629e98aa0fd) both went through. These were made by a script. The page can now save there too.

**When a price moves.** The owner approves "pay at most 50 dollars, keep at least 99 lumens more". The price was changed after the yes:

| Price | What happened | Record |
|---|---|---|
| unchanged | went through | [69824caa](https://stellar.expert/explorer/testnet/tx/69824caabb90d8e9088a26e8d59a6bb26c64823c513b36a0408bd8ec4df180b8) |
| falls by half a percent | went through, inside the limit | [d69b5775](https://stellar.expert/explorer/testnet/tx/d69b5775ed738d8e385d009a6965159d3c667659c6e70f6943719718b9aed0e5) |
| halves | refused with 704, money unchanged | [5b09c1c0](https://stellar.expert/explorer/testnet/tx/5b09c1c096c5747eaf91fb5ab9eb56ac91b2fe2a93d680433b178f83f7eb6fe3) |

**Names and a lost phone**, on a wallet that waits 20 seconds instead of days:

| Step | Record |
|---|---|
| The owner proposes the name Ada | [f671daf0](https://stellar.expert/explorer/testnet/tx/f671daf094925b505987485436c91be4d6217ae8c65cee7f3284c83a59f5bcca) |
| Making it count without waiting | refused in the dry run, error 717, nothing sent |
| The owner proposes another name | [a0689273](https://stellar.expert/explorer/testnet/tx/a0689273e6048932e07db5a56259d07b4d7e2532989b53928f378f7cfc5bc657) |
| The owner cancels that one | [034d0c64](https://stellar.expert/explorer/testnet/tx/034d0c646e7804b96963495a55e62dfda13583149be125815e5395fc595ba303) |
| After the wait, Ada counts | [8234d06b](https://stellar.expert/explorer/testnet/tx/8234d06b77a85eb7cb260ef2f539e1e99ab1c04f1f6930fb50011cc13454f0d0) |
| The owner pays Ada | [86b1d658](https://stellar.expert/explorer/testnet/tx/86b1d658b78be894fc1ff27886f753c3edd399aab4422dc771b6241b8b4cb11d) |
| The recovery person asks for a new key | [f7c23d32](https://stellar.expert/explorer/testnet/tx/f7c23d32baad316623806e53813df8bc330d5b8a223d18910238fed9cc0e53ff) |
| The old phone stops it | [94f472bc](https://stellar.expert/explorer/testnet/tx/94f472bc56003c8756a3cba0d698dcaa408e130f9762fb3e2300b027ca9e63e7) |
| The recovery person asks again | [4b57d7a8](https://stellar.expert/explorer/testnet/tx/4b57d7a82e2ce57256870c05fa2c52d8a6bb716670e4a6eaa8027bca8cd82b26) |
| Finishing without waiting | refused in the dry run, error 717, nothing sent |
| After the wait, the new key takes over | [d377fddd](https://stellar.expert/explorer/testnet/tx/d377fdddbec26368aa66347648b45b3de2941591b72fb51b0604e0a6d2542777) |
| The old phone tries to pay | refused in the dry run, nothing sent |
| The new phone pays | [766c20de](https://stellar.expert/explorer/testnet/tx/766c20de99376a6a90ed57ae025814f8048884caa6233faff4ca0e0cf5965c18) |

**A wallet with two owners** (`npm run team`), on a wallet that waits 20 seconds instead of days:

| Step | Record |
|---|---|
| Both owners approve: pay 10 | paid [1865734f](https://stellar.expert/explorer/testnet/tx/1865734f949eacd6a41b43dbbb7323db0ae46cfa416a6cfe83fdb87f098ed3b3) |
| Only the first owner approves | refused with 722 "need both", money unchanged [4d75d865](https://stellar.expert/explorer/testnet/tx/4d75d865ad6386fa8282c949f10b470f7ee0596647ed51f048723ac0ed0dbdd9) |
| Only the second owner approves | refused with 722 "need both", money unchanged [ddf47016](https://stellar.expert/explorer/testnet/tx/ddf47016691c7688efed4d12713b63865001f82ffa468fd0212e2e8a194ad860) |
| Both propose the name Ada | [32b9a75c](https://stellar.expert/explorer/testnet/tx/32b9a75c513c91b1c894efb424483d006b4d067c924dfff8068c6666cb8afe7e) |
| The second owner alone cancels it | [d7dc2f55](https://stellar.expert/explorer/testnet/tx/d7dc2f551c8feab754dfc0e8f9952dd1650c0c71bdccb42ea617cf635e638bf0) |
| The recovery person asks for a new key for the second owner | [488979b4](https://stellar.expert/explorer/testnet/tx/488979b438fc4dcbca4c7280c3ea4cba496e6989bf2d779200d943ff8a36b61b) |
| The first owner alone stops it | [12ae8175](https://stellar.expert/explorer/testnet/tx/12ae8175158cb8fff7e98ba5ab4dad27fa67387f512e312dec5978986a0c52ac) |
| The recovery person asks again | [5b3505c9](https://stellar.expert/explorer/testnet/tx/5b3505c94b45f4144dc998edbd2f478141ff9e5a6d0c87e7ed394bf840a7cfcd) |
| After the wait, only the second owner's key is replaced | [19b7f5d3](https://stellar.expert/explorer/testnet/tx/19b7f5d3d55ed5bbde530d47e1e75c4ba9de10395572c1e1ea8b355b7b163a52) |
| The first owner and the new phone approve: pay 10 | paid [520c4e80](https://stellar.expert/explorer/testnet/tx/520c4e80ab60056e4105d2f89cd4ddeeb57a0e997e9902121ef33244cebb55cd) |

**Contracts on Stellar testnet**

| What | Address |
|---|---|
| Wallet used in the honest payment and the first five attacks | [`CBIJWAG2KSLYXNKDDVA6DZ22ONULV6V7LEKU63HFHLO7KE76FTFAXJMQ`](https://stellar.expert/explorer/testnet/contract/CBIJWAG2KSLYXNKDDVA6DZ22ONULV6V7LEKU63HFHLO7KE76FTFAXJMQ) |
| Test dollars (VUSD, worth nothing) | [`CDB2VHONKTORCHKKHWD7LUQUJ7Y2VE6WHIT5LUHFFYPHYSCBEDYFVENL`](https://stellar.expert/explorer/testnet/contract/CDB2VHONKTORCHKKHWD7LUQUJ7Y2VE6WHIT5LUHFFYPHYSCBEDYFVENL) |
| Demo Savings | [`CD6I7V4IYRQQJCREHKD36FHAZHN2LJUJII6Y75Z7QWMMBYCKPA3Y5QD4`](https://stellar.expert/explorer/testnet/contract/CD6I7V4IYRQQJCREHKD36FHAZHN2LJUJII6Y75Z7QWMMBYCKPA3Y5QD4) |
| Corner Shop, honest | [`CCCJGVBDU55K3DJ7ECEDRYS6APHQOXUQJB3OZEM247SROATKCB6H3JUO`](https://stellar.expert/explorer/testnet/contract/CCCJGVBDU55K3DJ7ECEDRYS6APHQOXUQJB3OZEM247SROATKCB6H3JUO) |
| Lucky Shop, steals | [`CDSQ7FM47HM33JUNHA5Z3AGOZZJWEZ2PE2BLCM742LTYLELZA2GK7LQY`](https://stellar.expert/explorer/testnet/contract/CDSQ7FM47HM33JUNHA5Z3AGOZZJWEZ2PE2BLCM742LTYLELZA2GK7LQY) |
| Changing Shop, shared code | [`CCJH5VDSFJS6C6GOVER7GO5UDKO6SDFDEC6BVY26A2EWNCSQUVR7OPQM`](https://stellar.expert/explorer/testnet/contract/CCJH5VDSFJS6C6GOVER7GO5UDKO6SDFDEC6BVY26A2EWNCSQUVR7OPQM) |
| Wallet that saves in Blend | [`CAUO4OASXB7QNITJXEIIDNYJVGKQY73FXCOQJP4MIFKEQZLUZ4IU5GYW`](https://stellar.expert/explorer/testnet/contract/CAUO4OASXB7QNITJXEIIDNYJVGKQY73FXCOQJP4MIFKEQZLUZ4IU5GYW) |
| Wallet with 20-second waits, for names and a lost phone | [`CAXSZYBNX3REHODAC37XLRKM3XSSIXICV4U35CUAQJYFRFGCWT3IEQHM`](https://stellar.expert/explorer/testnet/contract/CAXSZYBNX3REHODAC37XLRKM3XSSIXICV4U35CUAQJYFRFGCWT3IEQHM) |
| Wallet with two owners | [`CBBRXXVUVETH2XOTCVR4L5HUXKHQLNDGFDILFT7W7WV4NH5QK2YX4UVW`](https://stellar.expert/explorer/testnet/contract/CBBRXXVUVETH2XOTCVR4L5HUXKHQLNDGFDILFT7W7WV4NH5QK2YX4UVW) |
| Our reader for Blend | [`CBZRGCMSYSHGNHMP3M2CWOFNGCO6NNSYUTAPLLXTI3MJG4DPYLW5FAMF`](https://stellar.expert/explorer/testnet/contract/CBZRGCMSYSHGNHMP3M2CWOFNGCO6NNSYUTAPLLXTI3MJG4DPYLW5FAMF) |
| Demo Swap | [`CA7PH2YSJMR7NEO5HAAJAQO4IKISEYBYGCBEFYTVSMJMX2DOWAKMAMMG`](https://stellar.expert/explorer/testnet/contract/CA7PH2YSJMR7NEO5HAAJAQO4IKISEYBYGCBEFYTVSMJMX2DOWAKMAMMG) |
| Wallet that swaps | [`CDFMSST4Q4JAKQ7ZNLJS3JJ3XJAQNX254GEXTOV6MDTJ464UEAHAEWNP`](https://stellar.expert/explorer/testnet/contract/CDFMSST4Q4JAKQ7ZNLJS3JJ3XJAQNX254GEXTOV6MDTJ464UEAHAEWNP) |
| Blend's own test pool, not ours | [`CCEBVDYM32YNYCVNRXQKDFFPISJJCV557CDZEIRBEE4NCV4KHPQ44HGF`](https://stellar.expert/explorer/testnet/contract/CCEBVDYM32YNYCVNRXQKDFFPISJJCV557CDZEIRBEE4NCV4KHPQ44HGF) |

More tests run on your computer: 78 named tests of attacks, honest payments, swaps, sentences, changes, recovery and shared wallets, and 20,000 random attacks, of which 1,242 went through and none broke an approved ending. Details are in [docs/EVIDENCE.md](docs/EVIDENCE.md).

```
npm run test:unit
npm run test:browser
cargo test -p vow-wallet
```

The browser tests need `npm run setup` first (`npm run demo` includes it) and use Chrome. The last line needs Rust (tested with 1.96) and takes several minutes to build. To rebuild the contracts, use Stellar CLI 30.1: `stellar contract build`.

## What is real, what is simulated, what it cannot do

**Real:** the contracts and transactions on Stellar's test network, and Blend's own test pool.

**Simulated:**
- both approvals in "Same scam. Two wallets."
- the passkey in our scripts and automatic tests. A real phone has not been tried yet
- the person you trust with recovery, unless you choose one. Otherwise our own test server plays that part
- the shops, Demo Savings, Demo Swap and the dollars

**It cannot:**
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
- say what a Blend saving is worth. Blend counts in shares, so the sentence says "units"
- keep out somebody who has your recovery link, or whoever holds the recovery key (the helper you chose, or our test server). They can ask for a new key, and your phone has 3 days to stop it
- stop whoever holds and can unlock the old phone from stopping a recovery again and again

No blind person has tested it yet, and no real screen reader has been tried. The automatic accessibility check found no problems on the screens it visits.

## Similar projects

- **[Stacks post-conditions](https://docs.stacks.co/get-started/build-a-frontend/post-conditions.md)**: conditions attached to a transaction, enforced by the Stacks network itself.
- **[Lighthouse](https://github.com/Jac0xb/lighthouse)** on Solana: checks added to a transaction that make it fail if account state is not as expected.
- **[Truepane](https://github.com/enzoblain/Truepane)** on Stellar: the wallet contract refuses a payment whose payee and amount differ from what the browser's own payment dialog showed.
- **[Leash](https://github.com/scottof/leash)** on Stellar: an agent may act on a Blend loan only inside a signed mandate, checked by a contract.
- **[Previa](https://github.com/Expat-Q/Previa)** on Stellar: screens an AI agent's payments before they run, with a daily limit enforced by a contract.

So checking the result is not a new idea. What VOW combines is a sentence written by the contract from the very ending that is signed, spoken aloud, and covering savings and debts as well as coins.

## How AI was used

The idea, rules and limits come from the project owner. Claude Code wrote the code, tests and documents, and separate AI helpers attacked the work and checked its claims. AI is not part of the product: no AI writes the sentence or decides a payment.

## Licence

[MIT](LICENSE)
