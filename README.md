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
- the approval is fresh, for this wallet, this site and these rules, and each payment number is used once

The page writes the same sentence itself and refuses if the contract's differs. That catches mistakes, not a dishonest page.

| Folder | What is in it |
|---|---|
| `contracts/wallet` | the wallet contract and its tests |
| `contracts/blend_reader`, `contracts/position` | reads savings and debts in Blend |
| `contracts/demo_*`, `honest_shop`, `scam_shop` | demo apps, some of which steal |
| `web/wallet`, `web/shops` | the talking page and the shops |
| `server` | pays network fees, makes the wallets, hands out test dollars and plays the recovery person. It cannot approve a payment, but its recovery key can ask for a new owner key, which your phone has 3 days to stop |
| `deploy` | how the live copy runs on a small server |
| `scripts`, `deployments` | testnet runs, their results, and the built contracts |

## Attacks, with proof

The honest payment: [8c352de0](https://stellar.expert/explorer/testnet/tx/8c352de0404e463a6be65fb469346a1aa0912249132c48d7afb1bb43db0eeebd), paid, network fee 0.0128 test XLM.

An ordinary wallet stops at a failed practice run and sends nothing. We sent these **on purpose**, so that you can see Stellar refuse them.

| Attack | Expected | What happened | Record |
|---|---|---|---|
| takes 100 more than the price | wallet refuses, 704 "different ending" | refused with 704, money unchanged | [4fac3a9a](https://stellar.expert/explorer/testnet/tx/4fac3a9a3de877ec135131c3bf66e4420f1da59efb53d0ca159a4db46649a3ef) |
| empties the savings | wallet refuses, 704 "different ending" | refused with 704, money unchanged | [9d8c0abb](https://stellar.expert/explorer/testnet/tx/9d8c0abb4e788243a47809a769a17e76ebcedced172159778f04127cff05b429) |
| borrows in the owner's name | wallet refuses, 704 "different ending" | refused with 704, money unchanged | [4b56ccf4](https://stellar.expert/explorer/testnet/tx/4b56ccf4ffc66ac50baf933041f10c3db54f5b4e91b505413c86bfa3b13efacb) |
| 100 salary lands after the yes and a hidden step takes it | wallet refuses, 719 "too much out" | refused with 719, money unchanged | [207e580b](https://stellar.expert/explorer/testnet/tx/207e580b9161454cb31d2e85b158f5ac5d2897370d4472e0c08d6213eb9bc766) |
| the shop's owner switches its code after the yes (real shared code, protocol 28) | wallet refuses, 707 "code changed" | refused with 707, money unchanged | [e427f975](https://stellar.expert/explorer/testnet/tx/e427f975d281d9558bc71f8c57efbfa5fdc1c10d42f775f480d8aea235fcb2a9) |
| On real Blend: savings withdrawn to a thief | wallet refuses, 704 "different ending" | refused with 704, money unchanged | [bcf88910](https://stellar.expert/explorer/testnet/tx/bcf889106ebfcdced4f3497bd3438366376ed0713f489acb81eeefe59e733e5e) |
| On real Blend: loan in the owner's name, money to a thief | wallet refuses, 704 "different ending" | refused with 704, money unchanged | [5ab5bed3](https://stellar.expert/explorer/testnet/tx/5ab5bed3421501335021a432f5075135f2809dfd79f56cb605a844fc065353c0) |

Also on real Blend: saving 50 lumens [7979c768](https://stellar.expert/explorer/testnet/tx/7979c7684039d5ca378c2aac5e787e622624fc5c40757ef18e138a339c11dd8e) and taking 20 back [bc3ae35c](https://stellar.expert/explorer/testnet/tx/bc3ae35c2ad228f9dcaba3c7c0a0ceffdefa2896ae7c5dd6aef8d3eb8b1cbd21) both went through. These were made by a script. The page can now save there too.

**When a price moves.** The owner approves "pay at most 50 dollars, keep at least 99 lumens more". The price was changed after the yes:

| Price | What happened | Record |
|---|---|---|
| unchanged | went through | [7dddc049](https://stellar.expert/explorer/testnet/tx/7dddc04918e0914b3d9585a5d7be54ec8c7b17b9275bc664a3b2517211fbd167) |
| falls by half a percent | went through, inside the limit | [d223f18c](https://stellar.expert/explorer/testnet/tx/d223f18c7d05e33be5c04626cd7b07f799c44731039f04eab4a9bce426d59280) |
| halves | refused with 704, money unchanged | [35dd263d](https://stellar.expert/explorer/testnet/tx/35dd263de1768950b60f27eb7c830cc7dc62543fd0295cb010150cd4308be100) |

**Names and a lost phone**, on a wallet that waits 20 seconds instead of days:

| Step | Record |
|---|---|
| The owner proposes the name Ada | [430ac4fe](https://stellar.expert/explorer/testnet/tx/430ac4feda41c86babc35b36b8ca0c23cc9a06e3e81c8a19deec3940130b3eb0) |
| Making it count without waiting | refused in the dry run, error 717, nothing sent |
| The owner proposes another name | [93772163](https://stellar.expert/explorer/testnet/tx/93772163732252af0c4dd8e8ef6c76b34ef5c193f86c9a1379915075882b1ef7) |
| The owner cancels that one | [35c5339e](https://stellar.expert/explorer/testnet/tx/35c5339e49bdeb4727492e1b10d529950ae9a9d78812314242ccf6058a54cbc7) |
| After the wait, Ada counts | [522dc75f](https://stellar.expert/explorer/testnet/tx/522dc75f920456c9a750029b8ed94e30fa0851e97eea7443bbcf239e0c497e98) |
| The owner pays Ada | [0f42302c](https://stellar.expert/explorer/testnet/tx/0f42302c3cea74c960ea9e841b486809f784c25e887cc690e3dc5d4bc9a2ea51) |
| The recovery person asks for a new key | [b8c8ba64](https://stellar.expert/explorer/testnet/tx/b8c8ba6468dd2432a98983bed0772dcb78a5e9e4fdf3b8c424b4e267ea3eb665) |
| The old phone stops it | [90b3790f](https://stellar.expert/explorer/testnet/tx/90b3790f6fbb4bbfe339e3b190700f8895e32b8338bb3a55a54d5f87bae57276) |
| The recovery person asks again | [65203784](https://stellar.expert/explorer/testnet/tx/652037848bb3424df488b2425dc4c64e4543dd2f40b39d06fec1415856f22db3) |
| Finishing without waiting | refused in the dry run, error 717, nothing sent |
| After the wait, the new key takes over | [70eea8c5](https://stellar.expert/explorer/testnet/tx/70eea8c5203119223b3b228d8f3417a429da3a6b7941abf9c58838b248c7432a) |
| The old phone tries to pay | refused in the dry run, nothing sent |
| The new phone pays | [2c185d32](https://stellar.expert/explorer/testnet/tx/2c185d326fa0ba7afa615b4adc635c3fb8cb2324a73c450f6d2dbf69f3f94491) |

**Contracts on Stellar testnet**

| What | Address |
|---|---|
| Wallet used in the honest payment and the first five attacks | [`CBHLWWYKUTR4VXHW5JVBM3MVE3YCYP4BEGT2AX4LWIUQTZSBP55WNOEQ`](https://stellar.expert/explorer/testnet/contract/CBHLWWYKUTR4VXHW5JVBM3MVE3YCYP4BEGT2AX4LWIUQTZSBP55WNOEQ) |
| Test dollars (VUSD, worth nothing) | [`CDB2VHONKTORCHKKHWD7LUQUJ7Y2VE6WHIT5LUHFFYPHYSCBEDYFVENL`](https://stellar.expert/explorer/testnet/contract/CDB2VHONKTORCHKKHWD7LUQUJ7Y2VE6WHIT5LUHFFYPHYSCBEDYFVENL) |
| Demo Savings | [`CDER45VTS72L622JH7E7Z2Y4BGA5YWPIJH5GNJYKFTTX5ZY2RWQQ3NRK`](https://stellar.expert/explorer/testnet/contract/CDER45VTS72L622JH7E7Z2Y4BGA5YWPIJH5GNJYKFTTX5ZY2RWQQ3NRK) |
| Corner Shop, honest | [`CC75UR52AFSO5XUJBUORQABZYYG4DRQQVFHYJPYG3OPELHW47AUWPO66`](https://stellar.expert/explorer/testnet/contract/CC75UR52AFSO5XUJBUORQABZYYG4DRQQVFHYJPYG3OPELHW47AUWPO66) |
| Lucky Shop, steals | [`CDCVX5PFVU5RKXTNGGAIR2P5YAZN6FXSUYCZ4IMENAVB6QATC57IJGRV`](https://stellar.expert/explorer/testnet/contract/CDCVX5PFVU5RKXTNGGAIR2P5YAZN6FXSUYCZ4IMENAVB6QATC57IJGRV) |
| Changing Shop, shared code | [`CABUG44C2SLRMJB6XWMYLEIQL4OTO46I7ZD3SD3GWK7X5MDEHYUCSDJV`](https://stellar.expert/explorer/testnet/contract/CABUG44C2SLRMJB6XWMYLEIQL4OTO46I7ZD3SD3GWK7X5MDEHYUCSDJV) |
| Wallet that saves in Blend | [`CA4WEEWJGFTRPZ6P6NB5EMYXIVU7CPUOK5LQEG26XPOJTTJWSL7JW7HZ`](https://stellar.expert/explorer/testnet/contract/CA4WEEWJGFTRPZ6P6NB5EMYXIVU7CPUOK5LQEG26XPOJTTJWSL7JW7HZ) |
| Wallet with 20-second waits, for names and a lost phone | [`CAONJ4ILI5EFCYFFJCCS3T6QRUYTUCVPHJYRIYNWBCAN5J5E3CO3ZKGC`](https://stellar.expert/explorer/testnet/contract/CAONJ4ILI5EFCYFFJCCS3T6QRUYTUCVPHJYRIYNWBCAN5J5E3CO3ZKGC) |
| Our reader for Blend | [`CBRV2SSTIRKTJENNWXEFXWDHI7VWY67AUWET4CCBIYFWGJPPCFARXOI7`](https://stellar.expert/explorer/testnet/contract/CBRV2SSTIRKTJENNWXEFXWDHI7VWY67AUWET4CCBIYFWGJPPCFARXOI7) |
| Demo Swap | [`CBSRCUY4EYMISVUN5ITPFAOMOB2ZWQRJWDQJ4HUHB467KDA6NMCYYQSX`](https://stellar.expert/explorer/testnet/contract/CBSRCUY4EYMISVUN5ITPFAOMOB2ZWQRJWDQJ4HUHB467KDA6NMCYYQSX) |
| Wallet that swaps | [`CBFHZSGNLUKPFXNWAR5PDW7H4TWUTJTOJF43LGGAAJJTA65AFJKJIRFT`](https://stellar.expert/explorer/testnet/contract/CBFHZSGNLUKPFXNWAR5PDW7H4TWUTJTOJF43LGGAAJJTA65AFJKJIRFT) |
| Blend's own test pool, not ours | [`CCEBVDYM32YNYCVNRXQKDFFPISJJCV557CDZEIRBEE4NCV4KHPQ44HGF`](https://stellar.expert/explorer/testnet/contract/CCEBVDYM32YNYCVNRXQKDFFPISJJCV557CDZEIRBEE4NCV4KHPQ44HGF) |

More tests run on your computer: 68 named tests of attacks, honest payments, swaps, sentences, changes and recovery, and 20,000 random attacks, of which 1,249 went through and none broke an approved ending. Details are in [docs/EVIDENCE.md](docs/EVIDENCE.md).

```
npm run test:unit
npm run test:browser
cargo test -p vow-wallet
```

The browser tests need `npm run setup` first (`npm run demo` includes it) and use Chrome. The last line needs Rust (tested with 1.96) and takes several minutes to build. To rebuild the contracts, use Stellar CLI 30.1: `stellar contract build`.

## What is real, what is simulated, what it cannot do

**Real:** the contracts and transactions on Stellar's test network, and Blend's own test pool.

**Simulated:**
- the passkey in our scripts and automatic tests. A real phone has not been tried yet
- the person you trust with recovery, unless you choose one. Otherwise our own test server plays that part
- the shops, Demo Savings, Demo Swap and the dollars

**It cannot:**
- be shared by several owners. Each wallet has one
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
