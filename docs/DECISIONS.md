# Decisions

All made on 27 December 2026.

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
| "Your savings end at 200 or more, and fall by at most 0" instead of "may fall to 200" | Clearer when the owner is putting money in |
| The page asks the contract whether a payment number was used | The only honest answer after a lost connection |
| Time limits are counted from Stellar's clock | A phone's clock can be wrong |
| The fee payer knows its own wallets by a mark it gave them | Checking only the code let strangers' copies in |
| Our voice says the result by itself only if the owner has already used it | Otherwise it would talk over VoiceOver or TalkBack |
| The code trick in the page is refused in the practice run, so it has no Stellar record | The deploy script has one, sent on purpose |
| Fee payer bundled as `_worker.js` | Can be put online by drag and drop, with nothing to install |
