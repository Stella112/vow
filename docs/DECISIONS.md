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
