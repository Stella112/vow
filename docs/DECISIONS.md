# Decisions

Made on 27 and 28 December 2026.

| Decision | Why |
|---|---|
| Error numbers start at 701 | An app's own error passes through unchanged. Coins use numbers up to 13, so "not enough money" (10) looked like our "cannot read" (10) |
| A contract that keeps balances can only be added as a coin | Otherwise a website could call a coin "not a coin" and its balance would go unwatched. The attack review found this |
| The wallet reads code fingerprints itself, when a change is proposed and again when it counts | The website cannot supply them, and an app swapped during the wait is refused |
| Decimals of a coin are checked against the coin | A wrong number would change every amount read aloud |
| Code is also checked after the last step and after the last reading | A swapped reader could lie in the final reading |
| An ending about an unknown coin is not read aloud | A fake coin must not get a sentence |
| The same savings line twice is refused | Only one would count while the owner hears both |
| Names: letters, spaces, hyphens, apostrophes. Upper and lower case count as the same | A name must not sound like an amount or a full stop |
| The time limit is not spoken | It cannot be more than 300 seconds, and the contract enforces that |
| One finger approves one call | `__check_auth` refuses more than one call per approval |
| Our page inside another site's page is refused | `crossOrigin: true` in the passkey answer |
| Finishing recovery drops waiting changes | Whoever holds the old phone may have proposed them |
| `admin` and `get_admin` are both checked | Blend uses `get_admin` |
| Official prebuilt Stellar CLI in `.tools/`, not `cargo install` | Too little free disk to compile it. Its SHA-256 matched the one GitHub publishes |
| Tests are one program, and the 20,000 attacks run in 8 parts with fixed seeds | Faster. The number of attacks is unchanged |
| Used payment numbers are kept in storage that never forgets | Temporary storage would forget them, and the plan says the same number can never be paid twice |
| "end at 200 units or more, and fall by at most 0 units" instead of "may fall to 200" | Clearer when the owner is putting money in |
| The page asks the contract whether a payment number was used | The only honest answer after a lost connection |
| Time limits are counted from Stellar's clock | A phone's clock can be wrong |
| The fee payer knows its own wallets by a mark it gave them | Checking only the code let strangers' copies in |
| Our voice says the result by itself only if the owner has already used it | Otherwise it would talk over VoiceOver or TalkBack |
| The code trick in the page is refused in the practice run, so it has no Stellar record | The deploy script has one, sent on purpose |
| Online on the owner's own server instead of Cloudflare Pages | The free Cloudflare plan's 10 ms of CPU may be too little to make a wallet, and the owner already has a server |
| Both sites and the fee payer are one bundled file, `dist/server.mjs` | Nothing to install on a server that other projects share |
| The words for "cancel" and "stop the new key" are written by the page, not the contract | The contract has no sentence for them. Both only undo something that is waiting, and move no money |
| The recovery link stops working when the wallet gets a new owner key | The lost phone may still hold the old link |
| "I have saved it, remove it from this phone" | A finder of an unlocked phone could otherwise copy the link |
| The recovery person is our own test server, labelled SIMULATED | Only used if the owner chooses nobody. A trusted person or a second device can take its place since 28 December |
| Savings and debts are spoken as "units" | Blend counts in shares, not coins. The contract does not know what a share is worth |
| After a lost answer the fee payer never makes a second transaction | The first one may already have been counted |
| Built contracts are kept in `deployments/wasm` | A judge can try VOW without installing Rust |
| `VOW_WAIT_SECONDS` shortens the waits, for tests only | Waiting 1 or 3 days cannot be tested. The normal page always uses 1 and 3 days |
| The page picks the most natural English voice on the device, a Nigerian one first | The first British voice sounded robotic. Edge offers natural Nigerian voices. Online voices send the sentence to the browser's maker |
| On 28 December 2026 the owner decided that the product must match their description, also where the plan said "not now" | Built: the demo swap, Blend savings in the page, the earphones choice, the similar-name warning, "read everything to me", and a trusted person or second device for a lost phone |
| Two owners for one wallet, inside the wallet contract | The owner decided on 28 December that teams must be built. All attacks were run again on the new contract, and all testnet proofs were made again |
| Two owners, and not more | It is the smallest thing that answers the problem of one person approving something bad |
| Paying and changing names or apps need both. Cancelling and stopping a new key need one | A stolen phone must be stopped at once, and stopping moves no money |
| The second phone rebuilds the whole request itself and compares it byte for byte | The first phone or our server could lie |
| The second owner gets a recovery link of their own, bought with a secret that never leaves their phone | Otherwise the first owner could take over both keys |
| A recovery names the lost key, and never accepts a key that is already an owner | Two owners must stay two people |
| The demo swap does not check the least the owner accepts | So that a moved price is caught by the wallet itself, and not by the swap |
| A swap and a Blend saving are promised 99 percent of today's rate | Prices move between the yes and the payment |
| The page asks "Are your earphones in?" | A web page cannot reliably know it |
| The helper's key stays in the helper's browser and signs there | Our server then cannot ask for a new key |
| The helper and the owner compare 20 digits of the new key | A link could be swapped on the way |
| One new page, "Same scam. Two wallets.", first on the welcome screen | The owner decided it on 28 December: a judge must see in the first minute what happens without VOW |
| The VOW side of that page uses the page's own payment code, and only the finger is simulated on our server | It must show the real product, not a copy of it |
| On the two demo pages, "stopped" needs the wallet contract's or the price check's own error in Stellar's record | A payment can also fail by accident, and that proves nothing |
| Each pair of demo wallets is used once, except by the same visitor in "Be the thief", and four are kept ready | Nobody waits for them, and no result can be an old one |
| Balances after the payment come only from a Stellar server that has already seen that ledger | One that is behind would show the old money, as if nothing had happened |
| The price check is its own contract and a second step of the same payment | The wallet contract stays unchanged, and its `run` already takes several steps |
| The page works out the numbers of the price check from the ending itself | Then the check and the promise cannot differ |
| Two price feeds that must agree within 2 percent, compared with the middle of both | One feed alone could be wrong or be changed by its owner |
| Reflector may be 15 minutes old, Chainlink 25 hours | Chainlink on the test network writes only once a day if the price hardly moves |
| "Read my day" adds the records up and compares the sum with the balance | If a record is missing, the owner hears first that the day may not be complete |
| Our server reads the whole approval before a demo wallet signs it | Until 28 December it signed 32 bytes without knowing what they were for. A visitor with a changed page could have used a demo wallet for something off the list |
| "Be the thief" has no counter of attacks | A counter in memory would start again at zero with every restart, and that would not be honest |
| A fee account is held until its transaction is in, and a lost one is sent again | Stellar's server can accept two transactions with the same number and drop one. Tried: 4 of 6 times both were "accepted" |
| Recovery by two of three helpers is a contract and a proof, without pages | Three phones are needed to use it. The fee payer accepts no such request yet |
| The assistant on the shops page is a script | An AI may not decide or write anything in VOW, and a script does the same thing every time |
| Simpler screens, 29 December | The owner said the pages were very confusing, and was right. The top took 40% of a phone on every screen, eight demo links hung under every payment, and all buttons looked the same. Now one button is filled, a speaker marks what only talks, and the demos are on one page |
| No separate "Repeat" button when a payment is approved | "Hear the ending" says it again as often as it is pressed. "Read my day" keeps its "Repeat" |
| "Cancel" is the filled button after a warning | The easiest press must be the safe one |
| The look follows acctual.com, 29 December | The owner chose it: a pale page, white cards, black round buttons. We took the style, and none of their pictures, logo, words or font files. Their pale grey and light blue are too weak for people who see badly, so ours are darker. The ending lies on the screen like a paper to sign |
