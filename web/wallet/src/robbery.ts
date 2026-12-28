// "Same scam. Two wallets." The same request from a scam shop goes to an ordinary wallet and to a
// VOW wallet, both for real on testnet. Every number and every verdict comes from Stellar afterwards.
// Both approvals are SIMULATED by our server's throwaway keys, and the screen says so.
import { xdr } from "@stellar/stellar-sdk";
import { config, dollars, marketPrice, money, paymentEnding, plan, record, robPair, swapEnding, takePair, type Step } from "./chain.ts";
import { isSwap } from "./fair.ts";
import { lost, replay, verdict, type Dollars, type Side } from "./replay.ts";
import { PRICE, SCAMS, type ScamName } from "../../../shared/scam.ts";
import { flatLine } from "./speech.ts";
import { stepList, tell as told } from "./steps.ts";
import { beTheThief } from "./thief.ts";
import { announce, button, el, saved, show, talk, talkUnasked, why, type Saved } from "./ui.ts";
import { amount } from "./words.ts";

export type Back = (me: Saved | null) => void;
interface Robbery { scam: ScamName; ordinary: Side; vow: Side; sentence: string; tried?: string; /** The day, if this is not happening now. */ recorded?: string }

const TITLE = "Same scam. Two wallets.";
const LIES: Record<ScamName, { name: string; what: string; row: keyof Dollars }> = {
  savings: { name: "Empty the savings", what: "The shop asks for 50 dollars. Secretly, it also takes all the savings.", row: "saved" },
  borrow: { name: "Borrow in your name", what: "The shop asks for 50 dollars. Secretly, it also borrows 200 dollars in the owner's name.", row: "owed" },
  price: { name: "Swap at a terrible price", what: "The shop swaps 50 dollars for lumens. It gives only a tenth of what they are worth.", row: "inHand" },
  code: { name: "Switch the shop's code", what: "This shop was honest when VOW met it. Then its owner switched the code, and the address stayed the same. It still says 50 dollars, but takes 100 more.", row: "inHand" },
};
const ROWS: Record<keyof Dollars, string> = { inHand: "In hand", saved: "Savings", owed: "Debt" };
const SIMULATED = "The finger is simulated on this page.";
let picked: ScamName = "savings";

export function twoWallets(back: Back) {
  const intro = "One dishonest shop. An ordinary wallet and a VOW wallet both approve what it asks, for real, on Stellar's test network.";
  const choice = (id: ScamName) => el("label", { className: "check" }, el("input", { type: "radio", name: "scam", value: id, checked: id === picked, onchange: () => { picked = id; } }), el("span", {}, LIES[id].name));
  show(TITLE, el("p", {}, intro),
    button("Rob them both", () => void robThem(back), true),
    el("fieldset", {}, el("legend", {}, "Which scam?"), ...(Object.keys(LIES) as ScamName[]).map(choice)),
    button("Hear this", () => talk(`${intro} ${LIES[picked].what} Press "Rob them both".`)),
    button("Be the thief: write your own attack", () => beTheThief(back)),
    el("p", { className: "note" }, "The result is read aloud. If you use a screen reader, tick the box at the top first."),
    el("p", { className: "note" }, `${SIMULATED} Both wallets are ours, made for this demo with test money, and our server approves for both.`),
    leave(back));
}

export const leave = (back: Back) => (saved() ? button("Back to my wallet", () => back(saved())) : button("Now try it with your own finger", () => back(null)));

export async function robThem(back: Back) {
  const scam = picked;
  const steps = el("ol", { className: "steps live" });
  const now = el("p", { className: "sentence" }, "Robbing both wallets.");
  const here = show(TITLE, now, el("p", {}, LIES[scam].what), steps, el("p", { className: "note" }, `This takes about half a minute, because the payments are real. ${SIMULATED}`), button("Stop watching", () => twoWallets(back)));
  // Said from the press itself: phones only let a page speak later if it has spoken from a press.
  talk("Robbing both wallets.");
  try {
    const done = await robbery(scam, here, (text) => {
      if (!here()) return;
      steps.append(el("li", {}, el("span", {}, text)));
      announce(text);
    }, (text) => {
      if (!here() || now.textContent === text) return;
      now.textContent = text;
      announce(text);
    });
    if (here()) results(done, back);
  } catch (error) {
    if (!here()) return;
    const text = `${why(error)} There is no new result to show.`;
    show("That did not work", el("p", {}, text), button("Try again", () => twoWallets(back), true), button("See one that was recorded earlier", () => void earlier(back)), leave(back));
    announce(text);
    talkUnasked(text);
  }
}

async function robbery(scam: ScamName, here: () => boolean, tell: (text: string) => void, wait: (text: string) => void): Promise<Robbery> {
  const pair = await takePair((done, of) => wait(`Preparing two new wallets. ${done} of ${of} steps are done.`), here);
  wait("Robbing both wallets.");
  const [ordinaryHad, vowHad] = await Promise.all([dollars(pair.ordinary), money(pair.vow)]);
  const same = (["inHand", "saved", "owed"] as const).every((k) => ordinaryHad[k] === vowHad[k]);
  if (!same) throw new Error("The two wallets did not start equal, so this would not be fair. Nothing was sent.");
  tell(`Each wallet has ${amount(vowHad.inHand)} dollars in hand and ${amount(vowHad.saved)} in savings.`);
  // From here the VOW side is the same code as for every other payment.
  const step: Step = SCAMS[scam];
  const swap = isSwap(step);
  // The owner is promised what the shop itself offers, like in every other swap.
  const honest: Step = swap ? { ...step, to: config.swap } : { to: config.honestShop, f: "checkout", args: step.args.slice(0, 3) };
  const [ending, rate] = await Promise.all([swap ? swapEnding(PRICE, vowHad, step.to) : paymentEnding(step, PRICE, vowHad), swap ? marketPrice() : undefined]);
  const p = await plan(pair.vow, step, ending, { like: honest });
  if (!p.finish || !p.unsigned) throw new Error("The practice run failed, so nothing was sent.");
  tell(`VOW will approve this ending: ${p.sentence}`);
  const { hash, answer } = await robPair(pair.id, { scam }, p.unsigned);
  tell("Both wallets approved.");
  const vowHash = await p.finish(answer, false, pair.pass);
  tell("Both payments are sent. Waiting for Stellar.");
  const [one, two] = await Promise.all([record(hash), record(vowHash)]);
  if (!one || !two) throw new Error("Stellar did not say in time how the two payments ended.");
  const [ordinaryHas, vowHas] = await Promise.all([dollars(pair.ordinary, one.ledger), dollars(pair.vow, two.ledger)]);
  return {
    scam, sentence: p.sentence, tried: p.tried,
    ordinary: { before: ordinaryHad, after: ordinaryHas, ok: one.ok, rate, hash, story: replay(one.events, pair.ordinary, one.ok) },
    vow: { before: { inHand: vowHad.inHand, saved: vowHad.saved, owed: vowHad.owed }, after: vowHas, ok: two.ok, rate, hash: vowHash, story: replay(two.events, pair.vow, two.ok) },
  };
}

/** One real robbery from an earlier day, for when Stellar or our server does not answer. */
async function earlier(back: Back) {
  const { default: r } = await import("./recorded.json");
  const n = (d: Record<keyof Dollars, string>): Dollars => ({ inHand: BigInt(d.inHand), saved: BigInt(d.saved), owed: BigInt(d.owed) });
  const side = (s: typeof r.vow): Side => ({ before: n(s.before), after: n(s.after), ok: s.ok, hash: s.hash, story: replay(s.events.map((e) => xdr.DiagnosticEvent.fromXdr(e, "base64")), s.address, s.ok) });
  results({ scam: r.scam as ScamName, sentence: r.sentence, tried: r.tried, recorded: r.date, ordinary: side(r.ordinary), vow: side(r.vow) }, back);
}

/** "200 dollars before, now 0". The arrow is drawn by the style sheet, so that nobody hears it. */
const change = (name: string, was: bigint, is: bigint, worse: boolean, big: boolean) =>
  el("p", { className: big ? "change big" : "change" }, `${name}: `, el("b", {}, amount(was)), el("span", { className: "unseen" }, " dollars before, now "), el("b", { className: worse ? "less" : "" }, amount(is)));

function card(title: string, side: Side, row: keyof Dollars, approved: string, link: string) {
  const { good, text } = verdict(side, PRICE);
  const { before, after } = side;
  // The money that this scam is after comes first and big. A debt is shown only where there could be one.
  const rows = [row, ...(["saved", "inHand", "owed"] as const).filter((k) => k !== row && (k !== "owed" || before.owed + after.owed > 0n))];
  return el("section", { className: good ? "card safe" : "card robbed", ariaLabel: title },
    el("h2", {}, title), el("p", {}, approved),
    ...rows.map((k) => change(ROWS[k], before[k], after[k], k === "owed" ? after[k] > before[k] : after[k] < before[k], k === row)),
    el("p", { className: good ? "stopped verdict" : "alarm verdict" }, text),
    el("a", { className: "plain", href: config.explorer + side.hash, target: "_blank", rel: "noopener" }, link));
}

function results(r: Robbery, back: Back) {
  const [one, two] = [verdict(r.ordinary, PRICE), verdict(r.vow, PRICE)];
  const { row, what } = LIES[r.scam];
  const title = !one.good && lost(r.ordinary, PRICE) > 0n && two.good ? "One wallet was robbed" : "Here is what happened";
  const loss = (s: Side) => { const n = lost(s, PRICE); return n === 0n ? "nothing" : `${amount(n)} dollars`; };
  const when = r.recorded ? `Recorded earlier, on ${r.recorded}. This is not happening now.` : "";
  const text = [when, `The ordinary wallet lost ${loss(r.ordinary)}. VOW lost ${loss(r.vow)}.`].filter(Boolean).join(" ");
  const how = button("See how it was stopped", () => { how.replaceWith(steps(r)); document.querySelector<HTMLElement>("#how")!.focus(); }, true);
  const here = show(title,
    ...(when ? [el("p", { className: "alarm" }, when)] : []),
    el("p", {}, what),
    el("div", { className: "two" },
      card("An ordinary wallet", r.ordinary, row, "It approved what the shop asked.", "Stellar record of the ordinary wallet (new tab)"),
      card("VOW", r.vow, row, "It approved how the payment must end.", "Stellar record of the VOW wallet (new tab)")),
    how,
    button("Hear this", () => talk(text)),
    button(r.recorded ? "Try it for real" : "Rob two new wallets", () => twoWallets(back)),
    button("Be the thief: write your own attack", () => beTheThief(back)),
    el("p", { className: "simulated" }, SIMULATED),
    leave(back),
    el("p", { className: "note" }, "Our server holds the throwaway keys of both wallets. Some ordinary wallets show a warning first. This one approves."),
    el("p", { className: "note" }, r.tried ? `VOW would have warned you too. Its practice run saw that the shop tried to ${r.tried}. We sent it anyway, to show that Stellar undoes it.`
      : "Normally VOW refuses this in its practice run already, and sends nothing. We sent it anyway, to show that Stellar undoes it too."));
  flatLine(two.good);
  // For screen readers. Everybody else sees it in the two cards, and "Read everything" reads those.
  announce(text, true);
  if (here()) talkUnasked(text);
}

function steps(r: Robbery) {
  const said = `In the ordinary wallet: ${told(r.ordinary.story)} In the VOW wallet, the approved ending was: ${r.sentence} ${told(r.vow.story)}`;
  return el("section", {},
    el("h2", { id: "how", tabIndex: -1 }, "What happened inside"),
    el("h3", {}, "The ordinary wallet"), stepList(r.ordinary.story),
    el("h3", {}, "The VOW wallet"), stepList(r.vow.story),
    el("p", { className: "note" }, `The ending that VOW approved: "${r.sentence}"`),
    el("p", { className: "note" }, "These steps come from Stellar's own record of the two payments."),
    button("Hear the steps", () => talk(said)));
}
