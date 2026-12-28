// "Same scam. Two wallets." The same request from the scam shop goes to an ordinary wallet and to a
// VOW wallet, both for real on testnet. Every number and every verdict comes from Stellar afterwards.
// Both approvals are SIMULATED by our server's throwaway keys, and the screen says so.
import { config, dollars, money, paymentEnding, plan, record, robPair, takePair } from "./chain.ts";
import { replay, verdict, type Replay, type Side } from "./replay.ts";
import { PRICE, SCAM } from "../../../shared/scam.ts";
import { announce, button, el, saved, show, talk, talkUnasked, why, type Saved } from "./ui.ts";
import { amount } from "./words.ts";

type Back = (me: Saved | null) => void;
interface Robbery { ordinary: Side; vow: Side; sentence: string; tried?: string }

const TITLE = "Same scam. Two wallets.";
const NOTE = "Both wallets are ours, made for this demo with test money. No finger is used here: our server approves for both, with a simulated finger for VOW.";

export function twoWallets(back: Back) {
  const intro = "A shop asks for 50 dollars. Secretly, it also takes all the savings. An ordinary wallet and a VOW wallet both approve it, for real on Stellar's test network.";
  const rob = button("Rob them both", () => void robThem(back), true);
  show(TITLE, el("p", {}, intro), rob,
    el("p", { className: "note" }, "The result is read aloud. If you use a screen reader, tick the box at the top first."),
    button("Hear this", () => talk(intro)),
    el("p", { className: "note" }, NOTE),
    leave(back));
}

const leave = (back: Back) => (saved() ? button("Back to my wallet", () => back(saved())) : button("Try it with your own finger", () => back(null)));

async function robThem(back: Back) {
  const steps = el("ol", { className: "steps live" });
  const here = show(TITLE, el("p", { className: "sentence" }, "Robbing both wallets."), el("p", {}, "This takes about 20 seconds, because the payments are real."), steps, button("Stop watching", () => twoWallets(back)));
  // Said from the press itself: phones only let a page speak later if it has spoken from a press.
  talk("Robbing both wallets.");
  try {
    const done = await robbery((text) => {
      if (!here()) return;
      steps.append(el("li", {}, el("span", {}, text)));
      announce(text);
    });
    if (here()) results(done, back);
  } catch (error) {
    if (!here()) return;
    const text = `${why(error)} There is no result to show.`;
    show("That did not work", el("p", {}, text), button("Try again", () => twoWallets(back), true), leave(back));
    announce(text);
    talkUnasked(text);
  }
}

async function robbery(tell: (text: string) => void): Promise<Robbery> {
  const pair = await takePair();
  const [ordinaryHad, vowHad] = await Promise.all([dollars(pair.ordinary), money(pair.vow)]);
  if (ordinaryHad.inHand !== vowHad.inHand || ordinaryHad.saved !== vowHad.saved) throw new Error("The two wallets did not start equal, so this would not be fair. Nothing was sent.");
  tell(`Each wallet has ${amount(vowHad.inHand)} dollars in hand and ${amount(vowHad.saved)} in savings.`);
  // From here the VOW side is the same code as for every other payment.
  const p = await plan(pair.vow, SCAM as Parameters<typeof plan>[1], paymentEnding(SCAM as Parameters<typeof plan>[1], PRICE, vowHad));
  if (!p.finish || !p.payload) throw new Error("The practice run failed, so nothing was sent.");
  tell(`VOW will approve this ending: ${p.sentence}`);
  const { hash, answer } = await robPair(pair.id, p.payload);
  const vowHash = await p.finish(answer, false, pair.pass);
  tell("Both wallets approved, and both payments are sent. Waiting for Stellar.");
  const [one, two] = await Promise.all([record(hash), record(vowHash)]);
  if (!one || !two) throw new Error("Stellar did not say in time how the two payments ended.");
  const [ordinaryHas, vowHas] = await Promise.all([dollars(pair.ordinary, one.ledger), dollars(pair.vow, two.ledger)]);
  return {
    sentence: p.sentence, tried: p.tried,
    ordinary: { before: ordinaryHad, after: ordinaryHas, ok: one.ok, hash, story: replay(one.events, pair.ordinary, one.ok) },
    vow: { before: { inHand: vowHad.inHand, saved: vowHad.saved }, after: vowHas, ok: two.ok, hash: vowHash, story: replay(two.events, pair.vow, two.ok) },
  };
}

/** "200 dollars before, now 0". The arrow is drawn by the style sheet, so that nobody hears it. */
const change = (name: string, was: bigint, is: bigint, big = false) =>
  el("p", { className: big ? "change big" : "change" }, `${name}: `, el("b", {}, amount(was)), el("span", { className: "unseen" }, " dollars before, now "), el("b", { className: is < was ? "less" : "" }, amount(is)));

function card(id: string, title: string, side: Side, approved: string, link: string) {
  const { good, text } = verdict(side);
  return el("section", { className: good ? "card safe" : "card robbed", ariaLabel: title },
    el("h2", { id }, title), el("p", {}, approved),
    change("Savings", side.before.saved, side.after.saved, true),
    change("In hand", side.before.inHand, side.after.inHand),
    el("p", { className: good ? "stopped verdict" : "alarm verdict" }, text),
    el("a", { className: "plain", href: config.explorer + side.hash, target: "_blank", rel: "noopener" }, link));
}

function results(r: Robbery, back: Back) {
  const [one, two] = [verdict(r.ordinary), verdict(r.vow)];
  const title = !one.good && r.ordinary.ok && two.good ? "One wallet was robbed" : "Here is what happened";
  const spoken = (name: string, s: Side, v: { text: string }) => `${name} approved the scam. ${v.text} Its savings were ${amount(s.before.saved)} dollars, and now they are ${amount(s.after.saved)}.`;
  const text = `${spoken("The ordinary wallet", r.ordinary, one)} ${spoken("The VOW wallet", r.vow, two)}`;
  const how = button("See how", () => { how.replaceWith(steps(r)); document.querySelector<HTMLElement>("#how")!.focus(); });
  show(title,
    el("div", { className: "two" },
      card("ordinary", "An ordinary wallet", r.ordinary, "It approved what the shop asked.", "Stellar record of the ordinary wallet (new tab)"),
      card("vow", "VOW", r.vow, "It approved how the payment must end.", "Stellar record of the VOW wallet (new tab)")),
    how,
    button("Hear this", () => talk(text)),
    leave(back),
    button("Rob two new wallets", () => void robThem(back)),
    el("p", { className: "note" }, `${NOTE} Some ordinary wallets show a warning first. This one approves.`),
    ...(r.tried ? [el("p", { className: "note" }, `VOW would have warned you too. Its practice run saw that the shop tried to ${r.tried}. We sent it anyway, to show that Stellar undoes it.`)] : []));
  // For screen readers. Everybody else sees it in the two cards, and "Read everything" reads those.
  announce(text, true);
  talkUnasked(text);
}

function steps(r: Robbery) {
  const list = (id: string, title: string, { moments }: Replay) => [
    el("h3", { id }, title),
    moments.length ? el("ol", { className: "steps" }, ...moments.map((m) => el("li", { className: m.what }, el("span", {}, m.text))))
      : el("p", {}, "Stellar's server did not give the steps this time. The record above still shows the payment."),
  ];
  const said = [`In the ordinary wallet: ${r.ordinary.story.moments.map((m) => m.text).join(" ")}`, `In the VOW wallet, the approved ending was: ${r.sentence} ${r.vow.story.moments.map((m) => m.text).join(" ")}`].join(" ");
  return el("section", {},
    el("h2", { id: "how", tabIndex: -1 }, "What happened inside"),
    ...list("how-ordinary", "The ordinary wallet", r.ordinary.story),
    ...list("how-vow", "The VOW wallet", r.vow.story),
    el("p", { className: "note" }, `The ending that VOW approved: "${r.sentence}"`),
    el("p", { className: "note" }, "These steps come from Stellar's own record of the two payments."),
    button("Hear the steps", () => talk(said)));
}
