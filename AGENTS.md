# For AI agents and new developers

**What this is.** VOW is a talking wallet on Stellar's test network. The owner approves how a payment must end. The wallet contract undoes the payment if the real result breaks that ending. Test money only, not audited.

**Start the demo with one command** (Node.js 22.18 or newer, and Chrome):

```
npm ci
npm run demo
```

It takes about 10 minutes, sets itself up on the test network, and serves the wallet on http://localhost:5173 and the shops on http://localhost:5174. No environment variables are needed. It writes throwaway test keys to a git-ignored `.env`. Later, `npm start` is enough.

**Tests**

| Command | What it checks | Needs |
|---|---|---|
| `npm run types` | types | |
| `npm run test:unit` | server rules, words, receipts, the steps, and `web/kit/ending.ts`. No network | |
| `npm run build:local`, then `npm run test:browser` | every screen in real Chrome, with real test payments, about 10 minutes | `npm run setup` once |
| `cargo test` | the contracts: named attacks and 20,000 random ones, the price check, the family recovery | Rust |
| `npm run loan`, `npm run fair`, `npm run family` | closing a real Blend loan, the price check, and the recovery by two of three helpers, on the test network. They write their results to `deployments` | `npm run testnet` once |

To test the built contract files instead of the source, set `VOW_WASM` to the full path of `deployments/wasm`.

**To say how a payment must end** in your own code: [web/kit/ending.ts](web/kit/ending.ts), explained in [docs/USE_VOW.md](docs/USE_VOW.md).

**Where the proofs are:** [docs/PROOF.md](docs/PROOF.md) has the transactions and addresses. [docs/EVIDENCE.md](docs/EVIDENCE.md) says how each claim was checked. [docs/STATUS.md](docs/STATUS.md) says what works today.

**What is simulated:** the passkey in scripts, tests, "Same scam. Two wallets.", "Be the thief" and "The payment worked. The loan is still there.", the assistant on the shops page, the price feeds in two proofs, the recovery person if the owner chooses none, the shops, Demo Savings, Demo Swap and the dollars. No real phone or screen reader has been tried yet.

**Rules for changes:** [CLAUDE.md](CLAUDE.md). Testnet only, no secrets in the repository, and never a made-up result.
