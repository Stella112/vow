// "The payment worked. The loan is still there." One wallet pays 100 lumens back to Blend's real test
// pool, approved in two ways. Every number and every verdict comes from Stellar afterwards.
// The approvals are SIMULATED by our server's throwaway key, and the screen says so.
import type { xdr } from "@stellar/stellar-sdk";
import { blendSince, blendStep, config, money, payBack, plan, record, repayEnding, takeLoan } from "./chain.ts";
import { replay } from "./replay.ts";
import { leave, type Back } from "./robbery.ts";
import { flatLine } from "./speech.ts";
import { receipt } from "./steps.ts";
import { announce, button, el, show, talk, talkUnasked, why } from "./ui.ts";
import { amount, owing } from "./words.ts";
import { BORROWED } from "../../../shared/blend.ts";

interface Try { wallet: string; sentence: string; names: Map<string, string>; before: Owed; after: Owed; ok: boolean; refused?: number; hash: string; found: { ok: boolean; events: xdr.DiagnosticEvent[] } }
/** Shares of the loan, and what they are worth. Only the shares stay the same while the loan grows. */
interface Owed { loan: bigint; owed: bigint }

const TITLE = "The payment worked. The loan is still there.";
const SIMULATED = "The finger is simulated on this page.";
const lumens = (n: bigint) => `${owing(n)} lumens`;

export function loanDemo(back: Back) {
  const intro = `A wallet borrowed ${amount(BORROWED)} lumens from Blend, a lending app on Stellar's test network that is not ours. Now it pays ${amount(BORROWED)} back. A loan grows every moment, so that is not quite enough.`;
  const two = "This page sends that payment twice, for real. Once it is approved with only a spending limit. Once it is approved with the words: the loan ends at 0.";
  show(TITLE, el("p", {}, intro), el("p", {}, two),
    button("Pay it back, twice", () => void payTwice(back), true),
    button("Hear this", () => talk(`${intro} ${two}`)),
    el("p", { className: "note" }, "The result is read aloud. If you use a screen reader, tick the box at the top first."),
    el("p", { className: "note" }, `${SIMULATED} The wallet is ours, made for this demo with test money, and our server approves for it.`),
    leave(back));
}

async function payTwice(back: Back) {
  const steps = el("ol", { className: "steps live" });
  const now = el("p", { className: "sentence" }, "Paying it back, twice.");
  const here = show(TITLE, now, steps, el("p", { className: "note" }, `This takes about half a minute, because the payments are real. ${SIMULATED}`), button("Stop watching", () => loanDemo(back)));
  talk("Paying it back, twice.");
  const tell = (text: string) => { if (here()) { steps.append(el("li", {}, el("span", {}, text))); announce(text); } };
  try {
    const wallet = await takeLoan((done, of) => {
      const text = `Preparing a new loan. ${done} of ${of} steps are done.`;
      if (here() && now.textContent !== text) announce(now.textContent = text);
    }, here);
    now.textContent = "Paying it back, twice.";
    // The refused one goes first. It changes nothing, so both start from the same loan.
    const closes = await pay(wallet, true, tell);
    const limit = await pay(wallet, false, tell);
    if (here()) results(limit, closes, back);
  } catch (error) {
    if (!here()) return;
    const text = `${why(error)} There is no new result to show.`;
    show("That did not work", el("p", {}, text), button("Try again", () => loanDemo(back), true), el("h2", {}, "Recorded earlier"), ...await recorded(), leave(back));
    announce(text);
    talkUnasked(text);
  }
}

/** The same code as for every other payment of a VOW wallet. Only the finger is our server's. */
async function pay(wallet: { id: string; vow: string; pass: string }, closes: boolean, tell: (text: string) => void): Promise<Try> {
  const had = await money(wallet.vow);
  if (!had.blend?.loan) throw new Error("Blend could not be read, so nothing was sent.");
  if (closes) tell(`The wallet owes ${lumens(had.blend.owed)} to Blend.`);
  const p = await plan(wallet.vow, blendStep(wallet.vow, "repay", BORROWED), repayEnding(BORROWED, had, closes));
  if (!p.finish || !p.unsigned) throw new Error("The practice run failed, so nothing was sent.");
  tell(`${closes ? "First, with the loan in the ending" : "Then, with only a spending limit"}: ${p.sentence}`);
  const hash = await p.finish(await payBack(wallet.id, p.unsigned), false, wallet.pass);
  tell("Approved and sent. Waiting for Stellar.");
  const found = await record(hash);
  if (!found) throw new Error("Stellar did not say in time how the payment ended.");
  const after = await blendSince(wallet.vow, found.ledger);
  tell(found.ok ? "It was paid." : "It was undone.");
  return { wallet: wallet.vow, sentence: p.sentence, names: p.names, before: had.blend, after, ok: found.ok, refused: replay(found.events, wallet.vow, found.ok).refused, hash, found };
}

/** Worked out from Stellar's answer and from the loan before and after. If it does not go as planned, it says that. */
function verdict({ ok, refused, before, after }: Try): { good: boolean; text: string } {
  if (ok) return after.loan ? { good: false, text: `Paid. But ${lumens(after.owed)} are still owed, and that grows.` } : { good: true, text: "Paid. Nothing is left of the loan." };
  if (after.loan !== before.loan) return { good: false, text: "The payment failed, but the loan changed." };
  return refused === 704 ? { good: true, text: "Stopped by the wallet contract. Nothing was paid." } : { good: false, text: "The payment failed for another reason. Nothing was paid." };
}

function card(title: string, t: Try, link: string) {
  const { good, text } = verdict(t);
  return el("section", { className: good ? "card safe" : "card robbed", ariaLabel: title }, el("h2", {}, title), el("p", {}, `The ending: "${t.sentence}"`),
    el("p", { className: "change big" }, "Loan: ", el("b", {}, owing(t.before.owed)), el("span", { className: "unseen" }, " lumens before, now "), el("b", {}, owing(t.after.owed))),
    el("p", { className: good ? "stopped verdict" : "alarm verdict" }, text),
    el("a", { className: "plain", href: config.explorer + t.hash, target: "_blank", rel: "noopener" }, link));
}

/** Two more endings of the same kind, from an earlier day. */
async function recorded() {
  const { default: proof } = await import("../../../deployments/loan.json");
  const row = (name: string, text: string) => {
    const r = proof.results.find((x) => x.name.startsWith(name))!;
    return el("p", {}, `${text} `, el("a", { className: "plain", href: r.link, target: "_blank", rel: "noopener" }, `${name.startsWith("Close the loan, but") ? "Stellar record of the theft" : "Stellar record of the closed loan"} (new tab)`));
  };
  return [
    el("p", { className: "note" }, `These two were recorded on ${proof.when.slice(0, 10)}. They are not happening now.`),
    row("Close the loan, approved", 'A little more than the debt was sent, approved as "the loan ends at 0". It was paid. The loan is at 0, and Blend gave the rest back.'),
    row("Close the loan, but", "The same, but the request also sent the savings to a thief. The wallet contract refused it."),
  ];
}

async function results(limit: Try, closes: Try, back: Back) {
  const as = [verdict(limit), verdict(closes)];
  const shown = limit.ok && limit.after.loan > 0n && as[1]!.good && !closes.ok;
  const text = `With only a spending limit: ${as[0]!.text} With "the loan ends at 0": ${as[1]!.text}`;
  const receipts = button("Compare the two receipts", () => {
    const heading = el("h2", { tabIndex: -1 }, "The two receipts");
    receipts.replaceWith(heading, el("h3", {}, "Only a spending limit"), receipt(limit.wallet, limit.found, limit.names), el("h3", {}, "The loan ends at 0"), receipt(closes.wallet, closes.found, closes.names));
    heading.focus();
  });
  const more = await recorded();
  const here = show(shown ? TITLE : "Here is what happened",
    el("p", {}, `Both times it was the same payment: ${amount(BORROWED)} lumens back to Blend. Only the approved ending was different.`),
    el("div", { className: "two" }, card("Only a spending limit", limit, "Stellar record of the spending limit (new tab)"), card("The loan ends at 0", closes, "Stellar record of the ending (new tab)")),
    receipts,
    button("Hear this", () => talk(text)),
    button("Try it again with a new loan", () => loanDemo(back)),
    el("h2", {}, "And closing it for good"), ...more,
    el("p", { className: "sentence" }, SIMULATED),
    leave(back),
    el("p", { className: "note" }, "Both payments are from the same VOW wallet. The refused one was sent first, because it changes nothing. We did not test another company's wallet here."),
    el("p", { className: "note" }, "What is owed was read from Blend before and after each payment. In your own wallet, VOW would have warned you in the practice run."));
  flatLine(as[1]!.good);
  announce(text, true);
  if (here()) talkUnasked(text);
}
