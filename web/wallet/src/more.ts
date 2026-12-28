// Savings, loans and swapping. All of them only make a request. The ending is heard and approved like any other.
import { blendEnding, blendStep, closeEnding, config, loanEnding, money, readBook, readRecords, swapEnding, swapStep, toClose, type Money, type Step } from "./chain.ts";
import { growth } from "./day.ts";
import { announce, button, el, hidden, lines, show, talk, type Saved } from "./ui.ts";
import { about, amount, owing, parseAmount } from "./words.ts";
import type { Ending } from "../../kit/ending.ts";

type Ready = (me: Saved, step: Step | ((m: Money) => Step), ending: (m: Money) => Ending | Promise<Ending>, missing: (m: Money) => string | null) => Promise<void>;

export function balanceText(m: Money) {
  const parts = [`You have ${amount(m.inHand)} dollars.`, `You have ${amount(m.saved)} dollars in Demo Savings.`];
  if (m.lumens > 0n) parts.push(`You have ${about(m.lumens)} lumens.`);
  if (!m.blend) parts.push("Your Blend savings could not be read right now.");
  else if (m.blend.shares > 0n) parts.push(`You have about ${about(m.blend.worth)} lumens in Blend.`);
  if (m.blend?.owed) parts.push(`You owe about ${owing(m.blend.owed)} lumens to Blend.`);
  if (m.owed > 0n) parts.push(`You owe ${amount(m.owed)} dollars.`);
  return parts.join(" ");
}

function askAmount(title: string, note: string, label: string, next: (n: bigint) => void, cancel: () => void, wrong: (n: bigint) => string | null = () => null) {
  const input = el("input", { type: "text", id: "amount", inputMode: "decimal", autocomplete: "off" });
  input.setAttribute("aria-describedby", "note");
  const go = (e: Event) => {
    e.preventDefault();
    const n = parseAmount(input.value);
    const bad = n ? wrong(n) : "Type the amount as a number, for example 50.";
    if (n && !bad) return next(n);
    announce(bad!);
    input.focus();
  };
  show(title, el("form", { onsubmit: go }, el("label", { htmlFor: "amount" }, label), el("p", { id: "note", className: "note" }, note), input,
    el("button", { type: "submit", className: "main" }, "Next: hear the ending")), button("Cancel", cancel));
}

export function swapScreen(me: Saved, ready: Ready, cancel: () => void) {
  askAmount("Swap dollars for lumens", "The price can move. You will hear the least you end with. If the price gets worse than that, nothing happens. This is a demo swap with few lumens, so keep the amount small.",
    "How many dollars do you want to swap?",
    (n) => void ready(me, swapStep(n), (m) => swapEnding(n, m), (m) => (m.inHand < n ? "dollars" : null)), cancel);
}

const TITLE = "Savings and loans";
const LITTLE_MORE = "To close a loan, VOW sends a little more than you owe, because it grows every moment. Blend gives the rest back.";
/** `demo` puts 200 dollars in Demo Savings. */
export async function savingsScreen(me: Saved, ready: Ready, demo: () => void, home: () => void) {
  const again = () => void savingsScreen(me, ready, demo, home);
  const here = show(TITLE, el("p", {}, "Asking Stellar."), button("Back to my wallet", home));
  const both = await Promise.all([money(me.wallet), readBook(me.wallet)]).catch(() => null);
  if (!here()) return;
  if (!both) {
    const text = "Stellar could not be reached. Your savings are not known right now.";
    show(TITLE, el("p", { className: "alarm" }, text), button("Try again", again, true), button("Back to my wallet", home));
    return announce(text);
  }
  const [m, book] = both;
  const knows = (...all: string[]) => all.every((a) => book.apps.some(([at]) => at === a));
  const blend = knows(config.lumens, config.blendPool);
  const text = hidden() ? "Your savings and loans are hidden." : [
    `You have ${amount(m.saved)} dollars in Demo Savings.`,
    ...(!blend ? [] : !m.blend ? ["Blend could not be read right now, so what you have there is not known."]
      : [m.blend.shares > 0n ? `Your savings in Blend are worth about ${about(m.blend.worth)} lumens today.` : "You have no savings in Blend yet.",
        ...(m.blend.owed > 0n ? [`You owe about ${owing(m.blend.owed)} lumens to Blend.`] : [])]),
  ].join(" ");
  const swap = knows(config.lumens, config.swap, config.fairPrice) ? [button("Swap dollars for lumens", () => swapScreen(me, ready, again))] : [];
  const now = show(TITLE, el("p", { className: "sentence small" }, ...lines(text)), button("Hear this", () => (hidden() ? announce(text) : talk(text))),
    el("h2", {}, "Demo Savings"), el("p", { className: "note" }, "A small savings app of ours, to try things with."),
    button("Put 200 dollars in savings", demo),
    ...(blend && m.blend ? inBlend(me, ready, m, m.blend, again, () => now(), swap) : swap),
    button("Back to my wallet", home));
  announce(text);
}

/** The amount is worked out from what is owed at that moment, so asking again always gives the right one. */
export function closeLoan(me: Saved, ready: Ready) {
  void ready(me, (m) => blendStep(me.wallet, "repay", toClose(m)), closeEnding, (m) => (m.lumens < toClose(m) ? "lumens" : null));
}

/** `swap` is the button that gets lumens, and those come before everything else in Blend. */
function inBlend(me: Saved, ready: Ready, m: Money, { worth, owed }: NonNullable<Money["blend"]>, again: () => void, here: () => boolean, swap: HTMLElement[]) {
  const units = "Blend counts shares, so the ending you hear speaks of units.";
  const gone = (n: bigint) => (x: Money) => (x.lumens < n ? "lumens" : null);
  const save = () => askAmount("Save lumens in Blend", units, "How many lumens do you want to save?",
    (n) => void ready(me, blendStep(me.wallet, "save", n), (x) => blendEnding("save", n, x), gone(n)), again);
  const take = () => askAmount("Take lumens out of Blend", units, "How many lumens do you want to take out?",
    (n) => void ready(me, blendStep(me.wallet, "take", n), (x) => blendEnding("take", n, x), (x) => ((x.blend?.worth ?? 0n) < n ? "savings in Blend" : null)), again);
  const grown = button("How much has it grown?", async () => {
    if (hidden()) return announce("Your balance is hidden. Show it first.");
    announce("Reading the last 7 days from Stellar. This can take 20 seconds or more.");
    const more = await readBook(me.wallet).then((book) => readRecords(me.wallet, [...book.coins.keys()], () => {})).then((r) => growth(r, config.blendPool, config.lumens, worth)).catch(() => null);
    if (!here()) return;
    announce(more === null ? "I could not read everything, so I cannot say how much it has grown."
      : more > 0n ? `It has grown by ${amount(more)} lumens since you put it in. It can grow faster or slower, or stop.`
      : "It has not grown yet.");
  });
  // Blend itself allows more. A loan grows, so there must be room before it reaches the savings behind it.
  const room = worth / 2n - owed;
  const borrow = () => askAmount("Borrow lumens from Blend", `You can borrow up to half of what your savings there are worth. ${units}`, "How many lumens do you want to borrow?",
    (n) => void ready(me, blendStep(me.wallet, "borrow", n), (x) => loanEnding("borrow", n, x), () => null), again,
    (n) => (n > room ? "That is more than half of your savings there. Borrow less, or save more first." : null));
  const close = () => closeLoan(me, ready);
  const part = (n: bigint) => void ready(me, blendStep(me.wallet, "repay", n), (x) => loanEnding("repay", n, x), gone(n));
  const payBack = () => askAmount("Pay back some", units, "How many lumens do you want to pay back?", (n) => {
    // A little left over is easy to miss, above all for somebody who cannot see it.
    if (n < owed - owed / 100n) return part(n);
    const text = n < owed ? `You owe about ${owing(owed)} lumens. After this, the loan would still be open, with about ${owing(owed - n)} lumens left. That grows again.`
      : `You owe about ${owing(owed)} lumens. That is your whole loan. ${LITTLE_MORE}`;
    show(n < owed ? "Your loan would stay open" : "Your whole loan", el("p", {}, text), button("Close my loan", close, true),
      ...(n < owed ? [button(`Pay back ${amount(n)} all the same`, () => part(n))] : []), button("Cancel", again));
    announce(text);
  }, again);
  return [
    ...(owed > 0n || room > 0n ? [
      el("h2", {}, "Your loan"),
      el("p", { className: "note" }, "A loan costs interest every moment. If you owe too much compared with your savings there, Blend can sell those savings to pay it."),
      ...(owed > 0n ? [el("p", { className: "note" }, LITTLE_MORE), button("Close my loan", close, true), button("Pay back some", payBack)] : []),
      ...(room > 0n ? [button("Borrow lumens from Blend", borrow)] : []),
    ] : []),
    el("h2", {}, "Savings that earn interest (Blend)"),
    el("p", { className: "note" }, "Blend is a real lending app that VOW did not make. This is its test version. It works with lumens, Stellar's own coin, and not with dollars."),
    ...(m.lumens > 0n ? [button("Save lumens in Blend", save)] : [el("p", {}, "You have no lumens to save. Swap some dollars for lumens first.")]),
    ...(worth > 0n ? [button("Take lumens out of Blend", take), grown] : []),
    ...swap,
  ];
}
