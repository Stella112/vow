# VOW

**Pay with your eyes closed.**<br>
**You approve how it ends.**

**In one line:** VOW is a talking wallet. You hear how a payment will end, you approve that ending, and anything else is cancelled.

**Where it stands:** it works on Stellar's test network, online at https://vow-wallet.duckdns.org. All tests so far used a simulated passkey. No real phone test, real screen reader test or blind person's test has been recorded yet. Test money only. Not audited.

## The problem

People approve payments they cannot see or understand.

- **Blind people** often need someone else to read a payment for them, and that person can lie. One blind Nigerian asked, "How do I sign what I cannot see?" ([Vanguard, January 2026](https://www.vanguardngr.com/?p=2795221)). TechCabal puts the number of blind people in Nigeria at [more than 7 million](https://techcabal.com/2025/10/06/uba-braille-account-opening-forms/).
- **People who cannot read well** face the same problem.
- **Crypto users** press approve on code they cannot read.
- **Companies** do too. On 1 April 2026, attackers took about $285 million from Drift after its approvers signed requests that looked routine but carried hidden permissions ([TRM Labs](https://www.trmlabs.com/es/resources/blog/north-korean-hackers-attack-drift-protocol-in-285-million-heist)).

**Why it is still not fixed:** many wallets show a warning or a preview. A preview is only a guess. It does not stop the payment if something different happens.

**A spending limit is not enough either.** It says how much may leave. VOW says how it must end. You borrow 100 and pay 100 back, but the loan has grown a little. With a limit the payment works, and the loan is still there. With "the loan ends at 0" that payment is cancelled, and VOW offers the right amount.

## The solution

You do not approve the code. You approve the ending.

> "Ada gets 50 dollars. You pay at most 50 dollars and keep at least 450. Nothing else changes."

Stellar makes the payment, the wallet contract checks the ending, and everything is cancelled if the ending is different.

## Example

Bisi is blind. She wants to pay a shop $50.

1. The shop sends its request to VOW. Bisi types the price she agreed to.
2. VOW does a practice run.
3. The wallet contract writes the sentence, and the phone reads it aloud.
4. Bisi approves with her finger or face.
5. Stellar pays the shop, and the wallet contract checks the ending.
6. The phone says, "Paid", and what she has left.

If the shop secretly tries to empty her savings, the ending is different. Everything is cancelled, and the phone says, "Stopped. Your money is safe", what the payment tried to do, and what she still has.

## Who it is for

- Blind people and people with low vision
- People who cannot read well
- Crypto users who press approve on code
- Two people who share one wallet, such as a couple or a small team. Both must approve every payment, each on their own phone

## What is in the product

| Part | What it does |
|---|---|
| Talking wallet page | Opens in a phone browser, reads the ending, takes the approval |
| Wallet contract | Holds the money and enforces the ending |
| Reader contract | Reads your savings and loans in Blend |
| Honest shop | Shows a normal payment |
| Scam shop | Lets a judge pick a trick and try to steal |
| Demo swap | Swaps dollars for lumens at the market's price |
| Price check | Undoes a swap that is much worse than the market, from two price feeds |
| Receipt | After each payment: what you approved, next to what happened, read from Stellar |
| File for developers | `web/kit/ending.ts`: says how a payment must end. Our own page uses it |
| Family recovery | Two of three helpers must sign to ask for a new key. A contract and a proof, without pages yet |
| Link for assistants | An AI assistant can ask for a payment with a link. It can never approve one |
| Fee payer | Pays the network fee, so the user needs no XLM |

## Screens

1. **Welcome:** see a thief try, or create the wallet with a finger or face. No secret words to write down.
2. **Home:** your balance, any warning, and four choices.
   - **Pay:** one of the demo shops, or a person.
   - **Read my day:** what came in, what went out and what was stopped. It says so if something could not be read.
   - **Savings and loans:** save, borrow, **pay back some** and **close my loan** in Blend's own test pool. Swap dollars for lumens at a price that two feeds check.
   - **People and apps:** add a name or an app, and hear it before it counts. You are warned if a name sounds like one you already know. A lost phone and a hidden balance are here too.
3. **Request:** hear the ending. Buttons to hear it as often as you like, to approve and to cancel. If something looks wrong, "Cancel" is the first and strongest button.
4. **Result:** "Paid" or "Stopped", the receipt, and a link to the Stellar record.
5. **Share a wallet:** two phones, one wallet. The second phone checks the whole request again before it speaks it.
6. **Three pages for judges, no wallet needed, under "All demos":** "Same scam. Two wallets.", "Be the thief", and "The payment worked. The loan is still there."

All screens have big touch areas, large text and strong contrast, and are built for VoiceOver and TalkBack. **Read everything to me** is for people who see the screen but do not read: it speaks every screen, and the first press on a button only says what the button does.

## How the contract works

**The ending has four parts:**

- the most you can pay, and the least you must keep, of each coin
- what each payee must receive
- how far your savings may fall, or your debt may rise, in each app
- the time it stops being valid, at most five minutes away

**What happens when you approve:**

1. It checks the passkey: right website, unlocked phone, and this exact ending.
2. It lists every coin and app the request can touch. Stellar shows only the calls that need the wallet's approval, not everything that runs. So VOW also allows only known apps and checks the result.
3. It refuses unknown apps, buttons it was not told about, and any app whose code has changed.
4. It records your coins, savings, debts and who controls each of those apps.
5. It runs the request.
6. It checks everything again. Nothing it recorded may have got worse, unless the ending says so.
7. If one check fails, the whole thing is undone.

**The contract writes the sentence itself**, from the same ending that you sign. A shop's website cannot change the words. An unknown payee is read as "SOMEBODY NEW" with a code.

## Why it needs Stellar

- A wallet can be a contract with its own rules.
- Stellar can check the signature a phone's passkey makes.
- The wallet's approval names each exact call made with its permission.
- Everything in one transaction succeeds together or fails together.
- Someone else can pay the network fee.

## What was tested

With Stellar's own test tools on a computer, against the built contracts, with a simulated passkey. **All 79 tests of the wallet pass, and 9 each for the price check and the family recovery.**

| Attack | Result |
|---|---|
| Savings sent to a thief | Refused |
| Loan taken in the owner's name | Refused |
| Unclaimed rewards sent away | Refused |
| Permission hidden behind a strange name | Refused |
| Same payee written twice but paid once | Refused |
| Payee receives less than promised | Refused |
| App changed its code | Refused |
| Finger given on another website | Refused |
| Phone not unlocked | Refused |
| Finger given for a different ending | Refused |
| Somebody else's phone | Refused |
| A yes that lasts a whole day | Refused |
| Salary lands, hidden step takes it | Refused |
| Same payment approved twice by mistake | Refused |
| App's shared code swapped by its owner | Refused |
| Swap price falls too far after the yes | Refused |
| Swap offered at a tenth of the market price | Refused |
| One of three helpers asks for a new key alone | Refused |
| Swap price falls a little, inside the limit | Went through |
| Only one of two owners approves | Refused |
| One owner approves twice | Refused |
| The second owner approves a different ending | Refused |
| Both owners approve | Went through |
| A loan paid back with too little, approved as "ends at 0", on the test network | Refused |
| Honest payment | Went through |
| Owner takes out her own savings | Went through |

**Random attacks:** 20,000 random requests were sent. 1,242 went through, and none broke the approved ending. The passkey check was on, and half of the wallets had two owners.

**On Stellar's test network:** an honest payment, saving in Blend and a swap went through. Eight attacks and one swap with a halved price were refused by the wallet contract, and a swap at a tenth of the market price by the price check. In a wallet with two owners, both together paid, and each one alone was refused. Three of the attacks were on Blend's own test pool. There, a loan was also closed at exactly 0, and a payment that would have left a little of it was refused. The links are in [PROOF.md](PROOF.md).

**Cost:** an honest payment reserved about 8.4 million of the 400 million units of work Stellar allows.

## Problems and how we solve them

| Problem | Fix | Status |
|---|---|---|
| Website lies about the payment | The contract writes the sentence | Works on the test network |
| Savings kept in other apps | Reader contract checks them | Works on the test network, with real Blend |
| Unknown app | Refused | Tested |
| A loan looks paid but is not | The ending says "0", or the payment is cancelled | Works on the test network, with real Blend |
| Prices move during a swap | The ending says "at least" | Works on the test network |
| A shop offers a terrible price | Two price feeds are asked, and the swap is undone | Works on the test network |
| One dishonest helper | Two of three helpers must sign | Contract and proof on the test network, no pages |
| Adding a bad app or name | Read aloud, then a 24-hour wait with cancel | Works on the test network |
| Two people with similar names | Says if this is a new person, and warns about similar names | Works on the test network |
| Lost phone | A trusted person or second device asks for a new key, with a three-day wait the old phone can cancel | Works on the test network, tested with a 20-second wait |
| One person in a team approves something bad | Both owners must approve, and each phone checks the ending itself | Works on the test network |
| Someone nearby hears the balance | Earphones or hidden balance | Works in the page |
| Real websites | Any site can send a payment request with a plain link | Works for direct payments. Other apps must be added to the wallet first |

## What it cannot do

- A phone that is already hacked could say a false sentence. So could a changed copy of VOW's own page.
- If you approve a payment to a scammer by your own choice, VOW cannot know.
- Each new app must be described to the wallet first.
- It cannot promise that nothing else on the blockchain changed. It promises that your approved ending is not broken.
- The ending of a payment says how much you keep, even when your balance is hidden. Use earphones for that too.
- If you choose nobody to help with a lost phone, our own test server plays that part.
- A shared wallet has two owners, not more. The second one is chosen before the wallet is made.
- A refused payment can still cost a network fee, which our fee payer pays.
- "Read my day" knows only the last 7 days or so.
- The price check allows about 2 percent. One of its two prices can be a day old, and the owners of the feeds can change them.

## Who else is close

- [Agent Card](https://github.com/402md/agentcard): a spending limit for AI agents on Stellar. It says how much may leave. VOW says how it must end.
- [Dialtone](https://github.com/edycutjong/dialtone): lets an older parent pay by talking, and makes every new payee wait. VOW checks how each payment ends.
- [Truepane](https://github.com/enzoblain/Truepane): checks the payee and amount shown in the browser's payment box. VOW also covers swaps, savings and loans, and speaks.
- [Leash by scottof](https://github.com/scottof/leash): checks the result for an AI agent looking after a loan. VOW is for people paying.
- [Previa](https://github.com/Expat-Q/Previa): screens payments made by AI agents.
- **Other blockchains:** Stacks has a similar built-in check, and Solana has Lighthouse. VOW does not claim to be the first in the world.

## What the judge will do

1. Close their eyes and hear the ending.
2. Approve, and the honest payment goes through.
3. Open the scam shop and pick a trick.
4. Hear "Stopped. Your money is safe."
5. Open the Stellar record and see it happened.

## 30-second pitch

> Everybody signs things they cannot see. Blind people do it at the bank. Crypto users do it on every website. VOW does not ask you to read the code. It tells you how the payment will end, in one sentence written by the wallet itself. You approve that sentence. If the result breaks it, the payment is cancelled. Close your eyes and try to get robbed.
