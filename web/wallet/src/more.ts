// Swapping, and saving in Blend. Both only make a request. The ending is heard and approved like any other.
import { blendEnding, blendStep, config, money, readBook, readRecords, swapEnding, swapStep, type Money, type Step } from "./chain.ts";
import { growth } from "./day.ts";
import { announce, button, el, show, type Saved } from "./ui.ts";
import { about, amount, parseAmount, type Ending } from "./words.ts";

type Ready = (me: Saved, step: Step, ending: (m: Money) => Ending | Promise<Ending>, missing: (m: Money) => string | null) => Promise<void>;

export function balanceText(m: Money) {
  const parts = [`You have ${amount(m.inHand)} dollars.`, `You have ${amount(m.saved)} dollars in Demo Savings.`];
  if (m.lumens > 0n) parts.push(`You have ${about(m.lumens)} lumens.`);
  if (!m.blend) parts.push("Your Blend savings could not be read right now.");
  else if (m.blend.shares > 0n) parts.push(`You have about ${about(m.blend.worth)} lumens in Blend.`);
  if (m.owed > 0n) parts.push(`You owe ${amount(m.owed)} dollars.`);
  return parts.join(" ");
}

function askAmount(title: string, note: string, label: string, next: (n: bigint) => void, cancel: () => void) {
  const input = el("input", { type: "text", id: "amount", inputMode: "decimal", autocomplete: "off" });
  input.setAttribute("aria-describedby", "note");
  const go = (e: Event) => {
    e.preventDefault();
    const n = parseAmount(input.value);
    if (n) return next(n);
    announce("Type the amount as a number, for example 50.");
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

const BLEND = "Savings that earn interest (Blend)";
export async function blendScreen(me: Saved, ready: Ready, cancel: () => void) {
  const here = show(BLEND, el("p", {}, "Asking Blend."), button("Back to my wallet", cancel));
  const m = await money(me.wallet).catch(() => null);
  if (!here()) return;
  if (!m?.blend) {
    show(BLEND, el("p", { className: "alarm" }, "Blend could not be read right now. Your savings there are not known at this moment."), button("Back to my wallet", cancel, true));
    return announce("Blend could not be read right now.");
  }
  const { shares, worth } = m.blend;
  const text = "Blend is a lending app that VOW did not make. This is its test pool. It counts your savings in shares, not in lumens.";
  const save = () => askAmount("Save lumens in Blend", "Blend counts shares, so the ending you hear speaks of units.", "How many lumens do you want to save?",
    (n) => void ready(me, blendStep(me.wallet, "save", n), (x) => blendEnding("save", n, x), (x) => (x.lumens < n ? "lumens" : null)), cancel);
  const take = () => askAmount("Take lumens out of Blend", "Blend counts shares, so the ending you hear speaks of units.", "How many lumens do you want to take out?",
    (n) => void ready(me, blendStep(me.wallet, "take", n), (x) => blendEnding("take", n, x), (x) => ((x.blend?.worth ?? 0n) < n ? "savings in Blend" : null)), cancel);
  const grown = button("How much has it grown?", async () => {
    announce("Reading the last 7 days from Stellar. This takes 10 to 20 seconds.");
    const more = await readBook(me.wallet).then((book) => readRecords(me.wallet, [...book.coins.keys()], () => {})).then((r) => growth(r, config.blendPool, config.lumens, worth)).catch(() => null);
    if (!now()) return;
    announce(more === null ? "I could not read everything, so I cannot say how much it has grown."
      : more > 0n ? `It has grown by ${amount(more)} lumens since you put it in. It can grow faster or slower, or stop.`
      : "It has not grown yet.");
  });
  const now = show(BLEND, el("p", { className: "sentence" }, shares > 0n ? `Your savings are worth about ${about(worth)} lumens today.` : "You have no savings here yet."), el("p", {}, text),
    ...(m.lumens > 0n ? [button("Save lumens in Blend", save, true)] : [el("p", {}, "You have no lumens to save. Swap some dollars for lumens first.")]),
    ...(shares > 0n && worth > 0n ? [button("Take lumens out of Blend", take), grown] : []),
    button("Back to my wallet", cancel));
  announce(text);
}
