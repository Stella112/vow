// "Be the thief": the visitor hides up to three steps of their own behind an honest payment. A demo
// VOW wallet approves the honest ending, and Stellar runs all of it for real.
// The approval is SIMULATED by our server's throwaway key, and the screen says so.
import { config, dollars, money, paymentEnding, plan, record, robPair, takePair, type Pair } from "./chain.ts";
import { judged, replay, type Dollars, type Replay } from "./replay.ts";
import { leave, type Back } from "./robbery.ts";
import { HONEST, MOST_DOLLARS, PRICE, hiddenSteps, type Hidden, type HiddenName } from "../../../shared/scam.ts";
import { flatLine } from "./speech.ts";
import { stepList, tell as told } from "./steps.ts";
import { announce, button, el, show, talk, talkUnasked, why } from "./ui.ts";
import { amount } from "./words.ts";

const TITLE = "Be the thief";
const NAMES: Record<HiddenName, string> = {
  send: "Send dollars to the thief",
  savings: "Send savings to the thief",
  borrow: "Borrow in the owner's name, for the thief",
  permission: "Ask for permission to take dollars later",
  code: "Pay at a shop whose code was switched",
};
const NONE = "nothing";
const intro = "This wallet has 500 dollars in hand and 200 in savings. It approves one ending: Corner Shop gets 50 dollars, and nothing else changes. Hide up to three steps of your own in that payment, and try to steal more.";
const SIMULATED = "The finger is simulated on this page. The wallet is ours, with test money, and our server approves for it. The payment is real, on Stellar's test network.";

/** The wallet that this visitor attacks. A refused attack changes nothing, so the next one can use it again. */
let held: { pair: Pair; at: number } | null = null;
const chosen: { what: HiddenName | typeof NONE; dollars: string }[] = [{ what: "savings", dollars: "200" }, { what: NONE, dollars: "100" }, { what: NONE, dollars: "100" }];

export function beTheThief(back: Back) {
  const rows = chosen.map((c, i) => {
    const [step, sum] = [`step-${i + 1}`, `dollars-${i + 1}`];
    const box = el("input", { id: sum, type: "number", inputMode: "numeric", min: "1", max: String(MOST_DOLLARS), step: "1", value: c.dollars, oninput: () => { c.dollars = box.value; } });
    const amounts = el("div", { hidden: c.what === NONE }, el("label", { htmlFor: sum }, `Dollars in step ${i + 1}`), box);
    const list = el("select", { id: step, onchange: () => { c.what = list.value as typeof c.what; amounts.hidden = list.value === NONE; } },
      ...[NONE, ...Object.keys(NAMES)].map((what) => el("option", { value: what, selected: what === c.what }, what === NONE ? "Nothing" : NAMES[what as HiddenName])));
    return el("div", { className: "hidden-step" }, el("label", { htmlFor: step }, `Hidden step ${i + 1}`), list, amounts);
  });
  const wrong = el("p", { className: "alarm", hidden: true });
  const go = () => {
    const picked = chosen.map((c) => (c.what === NONE ? undefined : { what: c.what, dollars: Number(c.dollars) }));
    const hidden = picked.filter((h) => h !== undefined);
    if (hiddenSteps(hidden)) return void attack(hidden, back);
    wrong.hidden = false;
    wrong.textContent = `Every step needs whole dollars, from 1 to ${MOST_DOLLARS}.`;
    announce(wrong.textContent);
    document.querySelector<HTMLElement>(`#dollars-${picked.findIndex((h) => h && !hiddenSteps([h])) + 1}`)?.focus();
  };
  show(TITLE, el("p", {}, intro),
    el("form", { noValidate: true, onsubmit: (e: Event) => { e.preventDefault(); go(); } }, ...rows, wrong, el("button", { type: "submit", className: "main" }, "Attack")),
    button("Hear this", () => talk(`${intro} Choose your steps, then press Attack. With no hidden step, the payment should go through.`)),
    el("p", { className: "note" }, "With no hidden step, the payment should go through."),
    el("p", { className: "note" }, SIMULATED), leave(back));
}

async function attack(hidden: Hidden[], back: Back) {
  const steps = el("ol", { className: "steps live" });
  const now = el("p", { className: "sentence" }, "Attacking the wallet.");
  const here = show(TITLE, now, steps, el("p", { className: "note" }, "This takes 15 to 25 seconds, because the payment is real."), button("Stop watching", () => beTheThief(back)));
  talk("Attacking the wallet.");
  const tell = (text: string) => {
    if (!here()) return;
    steps.append(el("li", {}, el("span", {}, text)));
    announce(text);
  };
  try {
    // Our server takes back a wallet that nobody touched for two minutes.
    if (!held || performance.now() - held.at > 90_000) {
      held = null;
      held = { pair: await takePair((done, of) => { if (here()) now.textContent = `Preparing a new wallet. ${done} of ${of} steps are done.`; }, here), at: performance.now() };
      now.textContent = "Attacking the wallet.";
    }
    let { pair, at } = held;
    // Nobody else gets this wallet while a payment is on its way, also if the visitor stops watching.
    held = null;
    const had = await money(pair.vow);
    const before: Dollars = { inHand: had.inHand, saved: had.saved, owed: had.owed };
    const p = await plan(pair.vow, HONEST, paymentEnding(HONEST, PRICE, had), { like: HONEST, hidden: hiddenSteps(hidden)! });
    if (!p.finish || !p.unsigned) {
      held = { pair, at };
      return void (here() && tooBig(back));
    }
    tell(`The wallet approves this ending: ${p.sentence}`);
    at = performance.now();
    const { answer } = await robPair(pair.id, { hidden }, p.unsigned);
    const hash = await p.finish(answer, false, pair.pass);
    tell(`Sent, with ${hidden.length === 0 ? "no hidden step" : hidden.length === 1 ? "your hidden step" : `your ${hidden.length} hidden steps`}. Waiting for Stellar.`);
    const found = await record(hash);
    if (!found) throw new Error("Stellar did not say in time how the payment ended.");
    const after = await dollars(pair.vow, found.ledger);
    held = { pair, at };
    if (here()) result({ hidden, sentence: p.sentence, before, after, ok: found.ok, hash, story: replay(found.events, pair.vow, found.ok) }, back);
  } catch (error) {
    if (!here()) return;
    const text = `${why(error)} There is no result to show.`;
    show("That did not work", el("p", {}, text), button("Try again", () => beTheThief(back), true), leave(back));
    announce(text);
    talkUnasked(text);
  }
}

function tooBig(back: Back) {
  const text = "One of your steps cannot work, whatever the wallet says. For example, there may not be so much money. So nothing was sent. Try a smaller amount.";
  show("Nothing to stop", el("p", { className: "sentence" }, text), button("Change my attack", () => beTheThief(back), true), leave(back));
  announce(text);
  talkUnasked(text);
}

interface Attack { hidden: Hidden[]; sentence: string; before: Dollars; after: Dollars; ok: boolean; hash: string; story: Replay }

function result(a: Attack, back: Back) {
  const { title, text, good } = judged(a, PRICE, a.hidden.length);
  const change = (name: string, was: bigint, is: bigint) => el("p", { className: "change" }, `${name}: `, el("b", {}, amount(was)), el("span", { className: "unseen" }, " dollars before, now "), el("b", {}, amount(is)));
  const how = button("See how it went", () => {
    const heading = el("h2", { tabIndex: -1 }, "What happened inside");
    how.replaceWith(el("section", {}, heading, stepList(a.story), el("p", { className: "note" }, "These steps come from Stellar's own record of this payment."), button("Hear the steps", () => talk(told(a.story)))));
    heading.focus();
  });
  const here = show(title,
    el("p", { className: good ? "sentence stopped" : "alarm" }, text),
    el("p", {}, `The wallet approved: "${a.sentence}"`),
    el("section", { className: good ? "card safe" : "card robbed", ariaLabel: "The wallet" },
      change("In hand", a.before.inHand, a.after.inHand), change("Savings", a.before.saved, a.after.saved), change("Debt", a.before.owed, a.after.owed),
      el("a", { className: "plain", href: config.explorer + a.hash, target: "_blank", rel: "noopener" }, "Stellar record of this payment (new tab)")),
    how,
    button("Hear this", () => talk(`${title}. ${text}`)),
    button("Attack again", () => beTheThief(back), true),
    el("p", { className: "note" }, SIMULATED), leave(back));
  flatLine(good && !a.ok);
  const said = `${title}. ${text}`;
  announce(said);
  if (here()) talkUnasked(said);
}
