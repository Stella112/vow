import {
  Unsure, config, createWallet, isAddress, money, outcome, payPersonStep, paymentEnding, plan, planTogether, readBook, readRequest, record, savingEnding, swapEnding,
  type Half, type Money, type Outcome, type Plan, type Step,
} from "./chain.ts";
import { answerPartner, askPartner, askedOfMe, chosenPartner, joinSomebody, joinWallet, partnerLink, shareWith } from "./team.ts";
import { changeTogether, newKey, peopleAndApps, recoverHere, warnOfRecovery } from "./changes.ts";
import { askForThem, chosenHelper, helpSomebody, helping, newPhone, trustThem } from "./helper.ts";
import { isSwap } from "./fair.ts";
import { myDay } from "./dayscreen.ts";
import { loanDemo } from "./loan.ts";
import { balanceText, closeLoan, savingsScreen } from "./more.ts";
import { approve, createPasskey } from "./passkey.ts";
import type { Answer } from "../../../shared/approval.ts";
import { robThem, twoWallets, type Back } from "./robbery.ts";
import { beTheThief } from "./thief.ts";
import { inTime } from "../../../shared/again.ts";
import { flatLine, hush } from "./speech.ts";
import { receipt, seeHow } from "./steps.ts";
import { aloud, announce, button, earOnly, el, group, hidden, keep, lines, load, now, passkeyId, readScreen, reader, rememberStop, saved, show, talk, talkUnasked, why, withLinks, type Saved } from "./ui.ts";
import { amount, parseAmount } from "./words.ts";
import type { Ending } from "../../kit/ending.ts";

const SHOPS = import.meta.env.VITE_SHOPS_URL as string;
const REASONS: Record<number, string> = {
  702: "The approval was too old.",
  703: "The time limit was too long.",
  704: "The real ending was different from the one you approved.",
  705: "It uses an app or coin your wallet does not know.",
  706: "It asks for something your wallet never allows.",
  707: "An app changed its code since your wallet met it.",
  719: "More would have left than you approved.",
  720: "Your wallet's rules changed after you approved.",
  721: "This payment was already made.",
  708: "It would hand control of an app to somebody else.",
  801: "This price is much worse than the market.",
  802: "The market price could not be read just now, so the price could not be checked. Try again in a few minutes.",
  803: "Two sources of the market price do not agree right now, so the price could not be checked. Try again later.",
};

// ----- screens -----

function welcome() {
  const [helper, partner] = [chosenHelper(), chosenPartner()];
  const make = button("Create my wallet", async () => {
    if (!keep("test", "1")) return announce("This browser cannot remember your wallet, so none was made. Leave private browsing or allow site data.");
    make.disabled = true;
    announce("Your device will ask for your finger, face or screen lock.");
    try {
      const passkey = await createPasskey();
      announce("Making your wallet. This takes about 15 seconds.");
      const made = await createWallet(passkey.key, helper, partner);
      keep("vow", JSON.stringify({ ...made, passkey: btoa(String.fromCharCode(...passkey.id)), key: btoa(String.fromCharCode(...passkey.key)) } satisfies Saved));
      keep("partner", "");
      start();
    } catch (error) {
      make.disabled = false;
      announce(why(error));
    }
  }, true);
  const intro = "VOW tells you how a payment will end, before you say yes. If it ends any other way, it is cancelled.";
  const thief = "A thief attacks two wallets: an ordinary one, and VOW. The payments are real, with test money.";
  show("Pay with your eyes closed", el("p", { className: "tagline" }, "You approve how it ends."), el("p", {}, intro),
    el("div", { className: "two" },
      group("1. See a thief try",
        el("p", { className: "note" }, `${thief} It is read aloud. With a screen reader, tick the box at the top first.`),
        robButton()),
      group("2. Try it yourself",
        el("p", { className: "note" }, "You get 500 test dollars. There are no secret words to write down."),
        ...(partner ? [el("p", {}, "This wallet will have two owners. Both must approve every payment.")] : []),
        ...(helper ? [el("p", {}, "You chose who helps if you lose this phone.")] : []),
        make,
        ...(partner ? [button("Do not share it", () => { keep("partner", ""); welcome(); })] : []),
        ...(helper ? [button("Forget the helper I chose", () => { keep("trust", ""); welcome(); })] : []))),
    button("Hear this", () => talk(`You approve how it ends. ${intro} ${thief}`)),
    button("Share a wallet, or help somebody", withSomebody));
  document.querySelector("#main")!.prepend(el("p", { className: "chip" }, "A talking wallet"));
  withLinks();
}

/** Two people, before there is a wallet. */
function withSomebody() {
  show("With somebody else",
    group("One wallet for two people",
      el("p", { className: "note" }, "Both of you must approve every payment."),
      button("Share a wallet with somebody", () => void joinSomebody(back))),
    group("If somebody else loses a phone",
      el("p", { className: "note" }, "You can help them to get their wallet back."),
      button("Help somebody else who loses a phone", () => void helpSomebody(back))),
    group("If you lose this phone",
      el("p", {}, "A person you trust can help you, too. Ask for their helper link, and open it on this phone before you make your wallet. Without one, our test server plays that part.")),
    button("Back", () => start()));
}

/** Everything that needs no wallet. */
function demos(back: Back) {
  const link = (name: string, hash: string, note: string) => el("section", { className: "card go" }, el("a", { href: hash }, name), el("p", { className: "note" }, note));
  show("Demos", el("p", {}, "The payments are real, on Stellar's test network. Only the last one needs a wallet."),
    link("Same scam. Two wallets.", "/#two-wallets", "One thief, an ordinary wallet and VOW. Pick one of four scams."),
    link("Be the thief", "/#thief", "Write your own attack on a VOW wallet."),
    link("A loan that is still there", "/#loan", "Pay a loan back. The payment works, but a little is still owed. VOW can refuse that."),
    link("A tricked assistant", `${SHOPS}/assistant.html`, "A shop fools a scripted assistant. Your wallet still says how the payment ends. You need a wallet for this."),
    button("Back to VOW", () => back(saved())));
  withLinks();
}

const robButton = () => {
  const it = button("Rob them both", () => void robThem(back), true);
  it.classList.add("big");
  return it;
};

async function home(me: Saved) {
  const words = el("p", { className: "sentence" }, "Reading your balance.");
  let text = "";
  const paint = () => {
    words.replaceChildren(...lines(text === "" ? "Reading your balance." : earOnly() ? "Your balance is only for your earphones." : hidden() ? "Your balance is hidden." : text));
  };
  const hear = () => {
    if (!earOnly()) return hidden() ? announce("Your balance is hidden. Show it first.") : talk(text || "Still reading your balance.");
    const ask = "Are your earphones in? VOW cannot check that. Everybody near you can hear the balance if they are not.";
    show("Your earphones", el("p", {}, ask), button("They are in. Say my balance", () => talk(text || "Still reading your balance. Press again.", true), true), button("Back to my wallet", () => void home(me)));
    announce(ask);
  };
  const [alarm, asked, team] = [el("div"), el("div"), el("div")];
  const tile = (name: string, icon: string, open: () => void, important = false) => {
    const it = button(name, open, important);
    it.classList.add("tile", icon);
    return it;
  };
  const here = show("Your wallet", alarm, asked,
    el("section", { className: "card" }, words, button("Hear my balance", hear)),
    ...(load("tried") ? [] : [el("p", {}, "New here? Press Pay, and buy bread in the demo shop.")]),
    el("div", { className: "tiles" },
      tile("Pay", "pay", () => pay(me), true),
      tile("Read my day", "day", () => void myDay(me, () => void home(me))),
      tile("Savings and loans", "save", () => void savingsScreen(me, ready, () => void saving(me), () => void home(me))),
      tile("People and apps", "people", () => void peopleAndApps(me, back))),
    team,
  );
  words.classList.add("balance");
  withLinks();
  paint();
  try {
    const [m, book] = await Promise.all([money(me.wallet), readBook(me.wallet)]);
    if (!here()) return;
    // This phone is waiting to become the owner, or is not the owner any more.
    if (book.old) return oldWallet();
    if (!book.owners.includes(me.key)) return void newKey(me, book, back);
    if (book.owners.length > 1) {
      team.append(el("p", { className: "note" }, "You share this wallet. Both owners approve every payment."), ...(me.ticket ? [button("Link for my partner", () => partnerLink(me, back))] : []));
      void watch(me, book.owners.indexOf(me.key) === 1, asked, here);
    }
    text = balanceText(m);
    paint();
    const warning = warnOfRecovery(me, book, back);
    if (warning) alarm.append(warning.box);
    announce(`${warning ? `${warning.text} ` : ""}${words.textContent}`);
  } catch {
    if (here()) announce("Stellar could not be reached. Your balance is not known right now.");
  }
}

/** While a shared wallet is on the screen: does the other owner ask for something? */
async function watch(me: Saved, second: boolean, place: HTMLElement, here: () => boolean) {
  for (let shown = ""; here(); await new Promise((r) => setTimeout(r, 4_000))) {
    const ask = await askedOfMe(me, second);
    if (!here() || (ask?.id ?? "") === shown) continue;
    shown = ask?.id ?? "";
    place.replaceChildren();
    if (!ask) continue;
    const text = "Your partner asks you to approve something.";
    place.append(el("p", { className: "alarm" }, text), button("Hear what your partner asks", () => void partnerAsks(me, ask.id, ask.half), true));
    announce(text);
    talkUnasked(text);
  }
}

/** This phone checks the other owner's request from the start. */
async function partnerAsks(me: Saved, id: string, half: Half) {
  if (half.f === "propose") return changeTogether(me, id, half, back);
  const here = show("Checking the payment", el("p", {}, "This phone makes its own practice run. No money moves."), button("Cancel", () => void home(me)));
  try {
    const p = await planTogether(me.wallet, half);
    if (here()) decide(me, p, () => void home(me), id);
  } catch (error) {
    if (here()) problem(me, why(error));
  }
}

function oldWallet() {
  const text = "This test wallet was made before an update of VOW, and it cannot be used any more. Its test dollars are worth nothing. You can make a new wallet.";
  show("Your wallet is too old", el("p", {}, text), button("Hear this", () => talk(text)),
    button("Make a new wallet", () => { keep("vow", "null"); start(); }, true));
  announce(text);
}

const back = (me: Saved | null) => (me ? void home(me) : start());

function pay(me: Saved) {
  show("Pay",
    group("In a demo shop",
      el("a", { className: "button main", href: `${SHOPS}/honest.html` }, "Go to the honest shop"),
      el("p", { className: "note under" }, "Bread for 50 test dollars. It takes the right price."),
      el("a", { className: "button", href: `${SHOPS}/scam.html` }, "Go to the scam shop"),
      el("p", { className: "note under" }, "It says 50 dollars, and then tries to steal. See what your wallet does.")),
    group("To a person",
      button("Pay a person", () => payPerson(me)),
      el("p", { className: "note under" }, "You need their Stellar address.")),
    button("Back to my wallet", () => void home(me)));
}

function payPerson(me: Saved) {
  const to = el("input", { type: "text", id: "to", autocomplete: "off", spellcheck: false });
  const price = el("input", { type: "text", id: "price", inputMode: "decimal", autocomplete: "off" });
  const next = () => {
    const [who, n] = [to.value.trim(), parseAmount(price.value)];
    const wrong = !isAddress(who) ? to : !n ? price : null;
    if (wrong) {
      announce(wrong === to ? "That is not a Stellar address." : "Type the amount as a number, for example 50.");
      wrong.focus();
      return;
    }
    const step = payPersonStep(who, n!);
    void ready(me, step, (m) => paymentEnding(step, n!, m), short(n!));
  };
  show("Pay a person", el("form", { onsubmit: (e: Event) => { e.preventDefault(); next(); } },
    el("label", { htmlFor: "to" }, "Their Stellar address"), to,
    el("label", { htmlFor: "price" }, "How much, in dollars?"), price,
    el("button", { type: "submit", className: "main" }, "Next: hear the ending")),
  button("Cancel", () => pay(me)));
}

async function saving(me: Saved) {
  const n = 2_000_000_000n;
  const step: Step = { to: config.savings, f: "deposit", args: [{ address: "WALLET" }, { i128: String(n) }] };
  await ready(me, step, (m) => savingEnding(n, m), short(n));
}

/** The shop sent only a call. What it should cost comes from the owner, never from the shop. */
function request(me: Saved, step: Step) {
  const swap = isSwap(step);
  const input = el("input", { type: "text", id: "price", inputMode: "decimal", autocomplete: "off" });
  input.setAttribute("aria-describedby", "price-help");
  const next = () => {
    const n = parseAmount(input.value);
    if (!n) {
      announce("Type the price as a number, for example 50.");
      input.focus();
      return;
    }
    void ready(me, step, (m) => (swap ? swapEnding(n, m, step.to) : paymentEnding(step, n, m)), short(n));
  };
  const form = el("form", { onsubmit: (e: Event) => { e.preventDefault(); next(); } },
    el("label", { htmlFor: "price" }, swap ? "How many dollars did you agree to swap?" : "What price did you agree to, in dollars?"),
    el("p", { id: "price-help", className: "note" }, swap ? "You will hear the least you get back for them." : "Type the price you agreed to in the shop. The shop cannot fill it in for you."),
    input,
    el("button", { type: "submit", className: "main" }, "Next: hear the ending"));
  show(swap ? "A shop wants to swap" : "A shop wants a payment", form, button("Cancel", () => cancelled(me)));
}

function cancelled(me: Saved) {
  void home(me);
  announce("Cancelled. Nothing was paid.");
}

const short = (n: bigint) => (m: Money) => (m.inHand < n ? "dollars" : null);

async function ready(me: Saved, step: Step | ((m: Money) => Step), ending: (m: Money) => Ending | Promise<Ending>, missing: (m: Money) => string | null) {
  const here = show("Checking the payment", el("p", {}, "A practice run is being made. No money moves."), button("Cancel", () => cancelled(me)));
  let p: Plan;
  try {
    const m = await money(me.wallet);
    const less = missing(m);
    if (less) throw new Error(`You do not have enough ${less}.${hidden() || less !== "dollars" ? "" : ` You have ${amount(m.inHand)} dollars.`}`);
    p = await plan(me.wallet, typeof step === "function" ? step(m) : step, await ending(m));
  } catch (error) {
    if (here()) problem(me, why(error));
    return;
  }
  if (here()) decide(me, p, () => void ready(me, step, ending, missing));
}

/** The ending is heard here, and approved or not. `asked` is the partner's request, if this phone is the second one. */
function decide(me: Saved, p: Plan, again: () => void, asked = "") {
  const no = () => {
    if (asked) void answerPartner(me, asked, { no: true });
    cancelled(me);
  };
  if (p.practice === "blocked") return p.reason ? refusedEarly(me, p) : problem(me, "The other side failed in the practice run, so nothing was sent. A person must be able to hold this test coin.");

  const warning = `Warning. In a practice run, this payment tried to ${p.tried}. If you approve, your wallet checks the real ending. If it is not the ending below, all of it is undone.`;
  const odd = p.practice === "different";
  // These are the page's words, so they stay apart from the wallet contract's sentence.
  const checked = p.priced && p.practice === "same" ? "Price checked against two sources." : "";
  const closes = p.closes && p.practice === "same" ? "This closes your loan." : "";
  const all = odd ? `${warning} The ending you would approve: ${p.sentence}` : `${closes} ${p.sentence} ${checked}`.trim();
  const yes = button(odd ? "Approve this ending anyway" : "Approve this ending", async () => {
    hush();
    if (performance.now() > p.staleAt) {
      announce("This request is too old. Hear it again.");
      return again();
    }
    yes.disabled = true;
    try {
      // Called straight from the tap, as iPhone and iPad require.
      const answer = await approve(passkeyId(me), p.payload!);
      // Cancelled while the finger check was open: the answer is thrown away.
      if (!stay()) return;
      const second = p.owners.indexOf(me.key) === 1;
      if (p.half) {
        const half = p.half(answer, second);
        return void askPartner(me, half, async (hash) => {
          waiting()("Your partner approved, and it is sent. Stellar runs the payment, and your wallet compares the ending.");
          await result(me, p, await outcome(me.wallet, p, hash), hash);
        }, back);
      }
      void follow(me, p, answer, second, asked);
    } catch (error) {
      if (!stay()) return;
      yes.disabled = false;
      announce(why(error));
    }
  }, !odd);
  const fix = odd ? rightAmount(me, p) : [];
  const cancel = button("Cancel", no, odd && !fix.length);
  const stay = show(odd ? "Be careful" : "How this will end",
    ...(odd ? [el("p", { className: "alarm" }, ...lines(warning)), el("h2", {}, "The ending you would approve")] : []),
    ...(closes ? [el("p", {}, `${closes} That is the page's summary. Your wallet contract says:`)] : []),
    el("p", { className: "sentence", id: "sentence" }, ...lines(p.sentence)),
    ...(checked ? [el("p", {}, `${checked} They are Reflector and Chainlink.`)] : []),
    button("Hear the ending", () => talk(all)),
    // The safe choice comes first when something is wrong.
    ...(odd ? [...fix, cancel, yes] : [yes, cancel]),
  );
  announce(all);
}

/** A loan that did not close is mostly a loan that grew. */
const rightAmount = (me: Saved, p: Plan) => (p.closes ? [button("Close my loan with the right amount", () => closeLoan(me, ready), true)] : []);

/** What is really happening, one line at a time. */
function waiting() {
  now.busy = true;
  const steps = el("ol", { className: "steps live" });
  show("Waiting for Stellar", el("p", {}, "You approved. It cannot be cancelled now. Keep this page open."), steps);
  return (text: string) => { steps.append(el("li", {}, el("span", {}, text))); announce(text); };
}

async function follow(me: Saved, p: Plan, answer: Answer, second: boolean, asked: string) {
  const tell = waiting();
  tell("Approved. One last practice run, now with your approval.");
  let hash: string | undefined;
  try {
    hash = await p.finish!(answer, second, me.pass);
    if (asked) void answerPartner(me, asked, { hash });
    tell("Sent. Stellar runs the payment, and your wallet compares the ending.");
  } catch (error) {
    if (!(error instanceof Unsure)) {
      now.busy = false;
      return problem(me, why(error));
    }
  }
  await result(me, p, await outcome(me.wallet, p, hash), hash);
}

async function lookAgain(me: Saved, p: Plan, hash?: string) {
  waiting()("Asking Stellar again.");
  await result(me, p, await outcome(me.wallet, p, hash), hash);
}

/** The end of a payment: a title, the short truth, and what it means for the owner. */
function ending(me: Saved, end: Outcome, title: string, short: string, rest: string, ...links: Node[]) {
  const text = [`${title}.`, short, rest].filter(Boolean).join(" ");
  keep("tried", "1");
  show(title, ...(short ? [el("p", { className: `sentence ${end}` }, short)] : []), ...(rest ? [el("p", { className: "said" }, ...lines(rest))] : []),
    ...links.filter((l) => l instanceof HTMLButtonElement),
    button("Hear this", () => talk(text)),
    ...links.filter((l) => !(l instanceof HTMLButtonElement)),
    button("Back to my wallet", () => void home(me), end !== "unknown"));
  document.querySelector("#main h1")!.classList.add(end);
  flatLine(end === "stopped");
  announce(text);
  talkUnasked(text);
}

function refusedEarly(me: Saved, p: Plan) {
  rememberStop(me.wallet, REASONS[p.reason ?? 0] ?? "The practice run did not work.");
  ending(me, "stopped", "Stopped", "Your money is safe.", `${REASONS[p.reason ?? 0] ?? "The practice run did not work."} Your wallet refused it in a practice run, so nothing was sent and there is no Stellar record.`,
    ...rightAmount(me, p), seeHow(me.wallet, { events: p.events, reason: p.reason }));
}

const ENDS: Record<Outcome, [title: string, short: string]> = {
  paid: ["Paid", ""],
  stopped: ["Stopped", "Your money is safe."],
  unmade: ["Not paid", "It is now too late for this payment. Your money is safe."],
  unknown: ["Not known yet", "Stellar has not answered. This payment may still happen. Do not pay again yet. Check again in five minutes."],
};

async function result(me: Saved, p: Plan, end: Outcome, hash?: string) {
  const [title, short] = ENDS[end];
  const tried = p.tried ? `In the practice run, this payment tried to ${p.tried}.` : "";
  if (end === "stopped") rememberStop(me.wallet, tried || "It would not have ended the way you approved.", hash);
  // Fresh from Stellar, so that the owner hears that the money is really still there.
  const [m, found] = await Promise.all([
    end === "unknown" || hidden() ? null : inTime(money(me.wallet), 5_000).catch(() => null),
    hash && end !== "unknown" ? inTime(record(hash), 5_000).catch(() => null) : null,
  ]);
  now.busy = false;
  const why = end !== "stopped" ? [] : [tried ? `${tried} That is not what you approved, so all of it was undone.` : "All of it was undone."];
  ending(me, end, title, short, [...why, ...(m ? [balanceText(m)] : [])].join(" "),
    ...(end === "unknown" ? [button("Check again", () => void lookAgain(me, p, hash), true)] : []),
    ...(end === "stopped" ? rightAmount(me, p) : []),
    ...(end === "stopped" && hash ? [seeHow(me.wallet, { hash, reason: p.reason })] : []),
    ...(hash && end !== "unknown" ? [bill(me, p, found)] : []),
    ...(hash ? [el("a", { className: "plain", href: config.explorer + hash, target: "_blank", rel: "noopener" }, "Open the Stellar record (new tab)")] : []));
}

/** The receipt shows how much is left, so it waits for a press if the balance is hidden. */
function bill(me: Saved, p: Plan, found: Awaited<ReturnType<typeof record>>) {
  const place = el("div");
  const fill = () => place.replaceChildren(receipt(me.wallet, found, p.names));
  if (!hidden()) fill();
  else place.append(el("p", { className: "note" }, "Your balance is hidden. The receipt would show it."), button("Show the receipt this once", () => {
    fill();
    announce("The receipt is on the screen.");
    const heading = place.querySelector("h2");
    if (heading) Object.assign(heading, { tabIndex: -1 }).focus();
  }));
  return place;
}

function problem(me: Saved | null, text: string) {
  show("That did not work", el("p", { className: "alarm" }, text), el("p", {}, "Nothing was paid."),
    button("Back to my wallet", () => (me ? void home(me) : welcome()), true));
  announce(text);
}

// ----- start -----

/** A request arrives after the #, which browsers do not send to any server. */
/** Opened from a link to one of the demo pages. */
let demo: ((back: Back) => void) | null = null;
let waitingRequest = "";
let recoveryLink: [wallet: string, code: string] | null = null;
/** Links between an owner and the person or device that helps after a lost phone. */
let helpLink: (() => void) | null = null;
const HELP = /^#(?:trust=(G[A-Z2-7]{55})|partner=([\w-]{87})\.([0-9a-f]{64})|team=(C[A-Z2-7]{55})\.([0-9a-f]{64})\.([0-9a-f]{64})|(helping|newphone|approve)=(C[A-Z2-7]{55})\.([0-9a-f]{64})\.([\w-]{87})(?:\.([\w-]{87}))?)$/;
function readHelpLink(link: RegExpExecArray): (() => void) | null {
  const [, helper, partner, mark, shared, sharedPass, ticket, what, wallet, pass, lost, key] = link;
  const taken = "This phone already has a wallet. Open the link on a phone without one.";
  if (partner) return () => (saved() ? problem(saved(), taken) : void shareWith(partner, mark!, back));
  if (shared) return () => (saved() ? problem(saved(), taken) : void joinWallet(shared, sharedPass!, ticket!, back));
  if (helper) return () => (saved() ? problem(saved(), "This phone already has a wallet. A helper is chosen before the wallet is made.") : void trustThem(helper, back));
  if (what === "helping") return () => void helping(wallet!, pass!, lost!, back);
  if (what === "approve") return key ? () => void askForThem(wallet!, pass!, lost!, key, back) : null;
  return () => (saved() ? problem(saved(), "This phone already has a wallet. Open the link on the new phone.") : newPhone(wallet!, pass!, lost!, back));
}
function takeRequest() {
  const found = /^#request=([\w-]{1,4000})$/.exec(location.hash);
  if (location.hash === "#two-wallets") demo = twoWallets;
  if (location.hash === "#thief") demo = beTheThief;
  if (location.hash === "#loan") demo = loanDemo;
  if (location.hash === "#demos") demo = demos;
  const lost = /^#recover=(C[A-Z2-7]{55})\.([0-9a-f]{64})$/.exec(location.hash);
  const help = HELP.exec(location.hash);
  if (location.hash) history.replaceState(null, "", location.pathname);
  if (found) waitingRequest = found[1]!;
  if (help) helpLink = readHelpLink(help);
  if (lost) recoveryLink = [lost[1]!, lost[2]!];
}

function start() {
  if (demo) {
    const open = demo;
    demo = null;
    return open(back);
  }
  if (!("PublicKeyCredential" in window)) {
    return void show("This browser cannot be used", el("p", {}, "VOW needs passkeys. Try Safari or Chrome on a phone with a screen lock."), robButton());
  }
  const me = saved();
  if (helpLink) {
    const open = helpLink;
    helpLink = null;
    return open();
  }
  if (recoveryLink) {
    const link = recoveryLink;
    recoveryLink = null;
    return me ? problem(me, "This phone already has a wallet. Open the recovery link on the new phone.") : recoverHere(...link, back);
  }
  if (!me) {
    welcome();
    if (waitingRequest) announce("Create your wallet first. The shop's request will wait.");
    return;
  }
  if (!waitingRequest) return void home(me);
  const text = waitingRequest;
  waitingRequest = "";
  try {
    request(me, readRequest(atob(text.replace(/-/g, "+").replace(/_/g, "/"))));
  } catch {
    problem(me, "This is not a request the wallet understands.");
  }
}

reader.checked = load("reader") === "yes";
reader.addEventListener("change", () => {
  if (reader.checked) aloud.checked = false;
  keep("reader", reader.checked ? "yes" : "no");
  keep("aloud", aloud.checked ? "yes" : "no");
  hush();
  announce(reader.checked ? "Our voice is off." : "Our voice is on.");
});
aloud.checked = load("aloud") === "yes";
aloud.addEventListener("change", () => {
  if (aloud.checked) reader.checked = false;
  keep("aloud", aloud.checked ? "yes" : "no");
  keep("reader", reader.checked ? "yes" : "no");
  hush();
  if (aloud.checked) readScreen();
});
addEventListener("hashchange", () => {
  takeRequest();
  if (now.busy) [waitingRequest, recoveryLink, helpLink, demo] = ["", null, null, null];
  else if (waitingRequest || recoveryLink || helpLink || demo) start();
});
addEventListener("beforeunload", (e) => { if (now.busy) e.preventDefault(); });
takeRequest();
start();
