# Status, 28 December 2026

**Gates 0 to 3, 5 and 6 are passed. Gate 8 is built and works on testnet.** Gates 4 and 7 need the owner's own phone. VOW is online at https://vow-wallet.duckdns.org. The code is public at https://github.com/Stella112/vow.

| Part | Status |
|---|---|
| Wallet contract, final version | WORKS ON TESTNET, with a SIMULATED passkey |
| Demo savings, honest shop, scam shop, shared-code shop | WORKS ON TESTNET |
| Real Blend: save, take back, theft refused, loan refused | WORKS ON TESTNET, from a script. Saving and taking out also in the page |
| Demo swap, also when the price moves after the yes | WORKS ON TESTNET, from a script and in the page |
| Earphones choice, similar-name warning, "read everything to me" | WORKS ON TESTNET in Chrome on this PC |
| A trusted person or second device for a lost phone | WORKS ON TESTNET in Chrome on this PC, with separate SIMULATED phones |
| Two people share one wallet | WORKS ON TESTNET, from a script and in Chrome on this PC, with two SIMULATED phones |
| Talking page: Welcome, Home, Request, Result | WORKS ON TESTNET in Chrome on this PC, with a SIMULATED passkey |
| People and apps, Lost phone | WORKS ON TESTNET in Chrome on this PC. The passkey is SIMULATED, and so is the recovery person if the owner chooses none |
| "Same scam. Two wallets." | WORKS ON TESTNET in Chrome on this PC, with SIMULATED approvals. Not online yet |
| Shop pages and fee payer | WORKS ON TESTNET, online and on this PC |
| README, submission text, video script | WRITTEN |
| Clean folder, following only the README | WORKS ON TESTNET, with a SIMULATED passkey, in 6 minutes |
| Online address | WORKS ON TESTNET, with a SIMULATED passkey. On the owner's shared server, limited to 250 MB of memory |
| Real passkey, real device, real screen reader, video | PLANNED |

**Needed from the owner**
- Tests on the iPad and phone, with eyes closed and VoiceOver on
- The video, and sending in the submission
- The hackathon rules page, pasted
- More free disk space. About 2 GB is free

**Known risks**
- Test wallets made before two owners were added cannot be used any more. The page says so and offers a new one.
- In a shared wallet, the recovery person could replace both keys, one after the other, if both owners ignore the warnings for 3 days each.
- The half-approved request waits on our server for five minutes. The server can lose it, but cannot change it unnoticed: the second phone and the contract check it again.
- A helper's key is kept in the helper's browser. Whoever can read that browser can ask for a new key, which the owner's phone can stop within 3 days.
- The demo swap has a limited amount of test lumens. When they run out, swaps fail and nothing is taken.
- The addresses are free DuckDNS names. If the owner loses that account, the link and every wallet made there stop working.
- Three throwaway testnet keys are stored on the server, readable only by its administrator.
- Whoever holds the old phone and can unlock it can stop recovery again and again. That follows from the rule that the old key can stop it.
- Whoever has the recovery link can ask for a new key again and again. The owner's phone can stop each one within 3 days.
- An app without a reader is only as safe as its allowed buttons. The wallet says so when it is added.
- The fee payer's limits are kept in memory, so a restart resets them.
- The page asks one Stellar server. A dishonest server could mislead the page, but not the contract.
