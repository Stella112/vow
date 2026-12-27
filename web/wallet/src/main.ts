import {
  Unsure, config, createWallet, money, outcome, paymentEnding, plan, readRequest, savingEnding,
  type Money, type Outcome, type Plan, type Step,
} from "./chain.ts";
import { approve, createPasskey, type Answer } from "./passkey.ts";
import { hush, speak } from "./speech.ts";
import { amount, parseAmount, type Ending } from "./words.ts";

const SHOPS = import.meta.env.VITE_SHOPS_URL as string;
const main = document.querySelector<HTMLElement>("#main")!;
const status = document.querySelector<HTMLElement>("#status")!;
const reader = document.querySelector<HTMLInputElement>("#reader")!;

// ----- what this browser remembers. Nothing here is secret. -----

/** `pass` lets the fee payer know a wallet it made. It cannot move money. */
interface Saved { wallet: string; passkey: string; pass: string }
const load = (key: string) => { try { return localStorage.getItem(key); } catch { return null; } };
const keep = (key: string, value: string) => { try { localStorage.setItem(key, value); return true; } catch { return false; } };
const saved = (): Saved | null => { const s = load("vow"); return s ? (JSON.parse(s) as Saved) : null; };
const passkeyId = (s: Saved) => Uint8Array.from(atob(s.passkey), (c) => c.charCodeAt(0));

// ----- small helpers -----

type Child = Node | string;
function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: object = {}, ...children: Child[]): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  Object.assign(node, props);
  node.append(...children);
  return node;
}
const button = (text: string, click: () => void, important = false) =>
  el("button", { type: "button", className: important ? "main" : "", onclick: click }, text);

function announce(text: string) {
  status.textContent = "";
  // A change after the screen has settled is read out by VoiceOver and TalkBack.
  setTimeout(() => (status.textContent = text), 150);
}
const voiceFailed = () => announce("The voice did not work. The words are on the screen.");
let voiceUsed = false;
/** From a "Hear" button. With a screen reader, that voice says it instead of ours. */
const talk = (text: string) => {
  if (reader.checked) return announce(text);
  voiceUsed = true;
  speak(text, voiceFailed);
};

let screenNumber = 0;
/** Shows a screen and moves focus to its heading. Returns a check for "still on this screen?". */
function show(title: string, ...children: Child[]) {
  hush();
  status.textContent = "";
  const mine = ++screenNumber;
  const heading = el("h1", { tabIndex: -1 }, title);
  main.replaceChildren(heading, ...children);
  document.title = `${title} - VOW`;
  heading.focus();
  return () => mine === screenNumber;
}

const why = (error: unknown) => {
  const e = error as Error;
  if (e.name === "NotAllowedError") return "The finger or face check was cancelled. Nothing was approved.";
  return e.message || "Something went wrong. Nothing was approved.";
};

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
};

// ----- screens -----

function welcome() {
  const make = button("Create my wallet", async () => {
    if (!keep("test", "1")) return announce("This browser cannot remember your wallet, so none was made. Leave private browsing or allow site data.");
    make.disabled = true;
    announce("Your device will ask for your finger, face or screen lock.");
    try {
      const passkey = await createPasskey();
      announce("Making your wallet. This takes about ten seconds.");
      const { wallet, pass } = await createWallet(passkey.key);
      keep("vow", JSON.stringify({ wallet, pass, passkey: btoa(String.fromCharCode(...passkey.id)) } satisfies Saved));
      start();
    } catch (error) {
      make.disabled = false;
      announce(why(error));
    }
  }, true);
  const intro = "You hear how a payment will end. You approve that ending with your finger or face. If anything else would happen, no money moves.";
  show("Welcome to VOW", el("p", {}, intro), button("Hear this", () => talk(intro)), make,
    el("p", { className: "note" }, "No secret words to write down. You get 500 test dollars."));
}

function balanceText(m: Money) {
  const parts = [`You have ${amount(m.inHand)} dollars.`, `You have ${amount(m.saved)} dollars in Demo Savings.`];
  if (m.owed > 0n) parts.push(`You owe ${amount(m.owed)} dollars.`);
  return parts.join(" ");
}

async function home(me: Saved) {
  const words = el("p", { className: "sentence" }, "Reading your balance.");
  const hidden = () => load("hide") === "yes";
  let text = "";
  const paint = () => {
    words.textContent = text === "" ? "Reading your balance." : hidden() ? "Your balance is hidden." : text;
    hide.textContent = hidden() ? "Show my balance" : "Hide my balance";
  };
  const hide = button("Hide my balance", () => { keep("hide", hidden() ? "no" : "yes"); hush(); paint(); announce(words.textContent!); });
  const here = show("Your wallet", words,
    button("Hear my balance", () => (hidden() ? announce("Your balance is hidden. Show it first.") : talk(text || "Still reading your balance.")), true),
    hide,
    el("h2", {}, "Try it"),
    el("a", { className: "button", href: `${SHOPS}/honest.html` }, "Go to the honest shop"),
    el("a", { className: "button", href: `${SHOPS}/scam.html` }, "Go to the scam shop"),
    button("Put 200 dollars in savings", () => void saving(me)),
  );
  try {
    const m = await money(me.wallet);
    if (!here()) return;
    text = balanceText(m);
    paint();
    announce(words.textContent!);
  } catch {
    if (here()) announce("Stellar could not be reached. Your balance is not known right now.");
  }
}

async function saving(me: Saved) {
  const n = 2_000_000_000n;
  const step: Step = { to: config.savings, f: "deposit", args: [{ address: "WALLET" }, { i128: String(n) }] };
  await ready(me, step, (m) => savingEnding(n, m), n);
}

/** The shop sent only a call. What it should cost comes from the owner, never from the shop. */
function request(me: Saved, step: Step) {
  const input = el("input", { type: "text", id: "price", inputMode: "decimal", autocomplete: "off" });
  input.setAttribute("aria-describedby", "price-help");
  const next = () => {
    const n = parseAmount(input.value);
    if (!n) {
      announce("Type the price as a number, for example 50.");
      input.focus();
      return;
    }
    void ready(me, step, (m) => paymentEnding(step, n, m), n);
  };
  const form = el("form", { onsubmit: (e: Event) => { e.preventDefault(); next(); } },
    el("label", { htmlFor: "price" }, "What price did you agree to, in dollars?"),
    el("p", { id: "price-help", className: "note" }, "The shop does not tell the wallet the price. You do."),
    input,
    el("button", { type: "submit", className: "main" }, "Next: hear the ending"));
  show("A shop wants a payment", form, button("Cancel", () => cancelled(me)));
}

function cancelled(me: Saved) {
  void home(me);
  announce("Cancelled. Nothing was paid.");
}

async function ready(me: Saved, step: Step, ending: (m: Money) => Ending, needs: bigint) {
  const here = show("Checking the payment", el("p", {}, "A practice run is being made. No money moves."), button("Cancel", () => cancelled(me)));
  let p: Plan;
  try {
    const m = await money(me.wallet);
    if (m.inHand < needs) throw new Error(`You do not have enough. You have ${amount(m.inHand)} dollars.`);
    p = await plan(me.wallet, step, ending(m));
  } catch (error) {
    if (here()) problem(me, why(error));
    return;
  }
  if (!here()) return;
  if (p.practice === "blocked") return p.reason ? refusedEarly(me, p) : problem(me, "The shop or app failed in the practice run, so nothing was sent.");

  const warning = "Warning. In the practice run, this did not end the way the sentence says. If you approve, the wallet checks the real ending and undoes it if it is different.";
  const all = p.practice === "different" ? `${warning} The ending you would approve: ${p.sentence}` : p.sentence;
  const yes = button(p.practice === "different" ? "Approve this ending anyway" : "Approve this ending", async () => {
    hush();
    if (performance.now() > p.staleAt) {
      announce("This request is too old. Hear it again.");
      return void ready(me, step, ending, needs);
    }
    yes.disabled = true;
    try {
      // Called straight from the tap, as iPhone and iPad require.
      const answer = await approve(passkeyId(me), p.payload!);
      // Cancelled while the finger check was open: the answer is thrown away.
      if (stay()) void follow(me, p, answer);
    } catch (error) {
      if (!stay()) return;
      yes.disabled = false;
      announce(why(error));
    }
  }, true);
  const stay = show(p.practice === "different" ? "Be careful" : "How this will end",
    ...(p.practice === "different" ? [el("p", { className: "alarm" }, warning), el("h2", {}, "The ending you would approve")] : []),
    el("p", { className: "sentence", id: "sentence" }, p.sentence),
    button("Hear the ending", () => talk(all)),
    yes,
    button("Cancel", () => cancelled(me)),
    button("Repeat", () => talk(all)),
  );
  announce(all);
}

/** True from the yes until the end is known. Nothing may cover this screen. */
let busy = false;

function waiting() {
  busy = true;
  show("Waiting for Stellar", el("p", {}, "You approved. It cannot be cancelled now. Keep this page open."));
}

async function follow(me: Saved, p: Plan, answer: Answer) {
  waiting();
  announce("Approved. Waiting for Stellar.");
  let hash: string | undefined;
  try {
    hash = await p.finish!(answer, me.pass);
  } catch (error) {
    if (!(error instanceof Unsure)) {
      busy = false;
      return problem(me, why(error));
    }
  }
  result(me, p, await outcome(me.wallet, p, hash), hash);
}

async function lookAgain(me: Saved, p: Plan, hash?: string) {
  waiting();
  announce("Asking Stellar again.");
  result(me, p, await outcome(me.wallet, p, hash), hash);
}

function refusedEarly(me: Saved, p: Plan) {
  const text = "Stopped. Your money is safe.";
  show("Stopped", el("p", { className: "sentence stopped" }, text),
    el("p", {}, `${REASONS[p.reason ?? 0] ?? "The practice run did not work."} The wallet refused it in the practice run, so nothing was sent and there is no Stellar record.`),
    button("Hear this", () => talk(text)), button("Back to my wallet", () => void home(me), true));
  announce(text);
}

const ENDS: Record<Outcome, [title: string, text: string]> = {
  paid: ["Paid", "Paid."],
  stopped: ["Stopped", "Stopped. Your money is safe."],
  unmade: ["Not paid", "This payment was not made, and it is now too late for it. Your money is safe."],
  unknown: ["Not known yet", "Stellar has not answered. This payment may still happen. Do not pay again yet. Check again in five minutes."],
};

function result(me: Saved, p: Plan, end: Outcome, hash?: string) {
  busy = false;
  const [title, text] = ENDS[end];
  show(title,
    el("p", { className: `sentence ${end}` }, text),
    ...(end === "stopped" ? [el("p", {}, `${REASONS[p.reason ?? 0] ?? "Stellar undid the whole payment."} Everything was undone.`)] : []),
    ...(end === "unknown" ? [button("Check again", () => void lookAgain(me, p, hash), true)] : []),
    button("Hear this", () => talk(text)),
    ...(hash ? [el("a", { className: "plain", href: config.explorer + hash, target: "_blank", rel: "noopener" }, "Open the Stellar record (new tab)")] : []),
    button("Back to my wallet", () => void home(me), end !== "unknown"));
  announce(text);
  // Only for somebody who already chose our voice, so that it never talks over a screen reader.
  if (voiceUsed && !reader.checked) speak(text, voiceFailed);
}

function problem(me: Saved | null, text: string) {
  show("That did not work", el("p", { className: "alarm" }, text), el("p", {}, "Nothing was paid."),
    button("Back to my wallet", () => (me ? void home(me) : welcome()), true));
  announce(text);
}

// ----- start -----

/** A request arrives after the #, which browsers do not send to any server. */
let waitingRequest = "";
function takeRequest() {
  const found = /^#request=([\w-]{1,4000})$/.exec(location.hash);
  if (location.hash) history.replaceState(null, "", location.pathname);
  if (found) waitingRequest = found[1]!;
}

function start() {
  const me = saved();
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
  keep("reader", reader.checked ? "yes" : "no");
  hush();
  announce(reader.checked ? "Our voice is off." : "Our voice is on.");
});
addEventListener("hashchange", () => {
  takeRequest();
  if (busy) waitingRequest = "";
  else if (waitingRequest) start();
});
addEventListener("beforeunload", (e) => { if (busy) e.preventDefault(); });
if (!("PublicKeyCredential" in window)) {
  show("This browser cannot be used", el("p", {}, "VOW needs passkeys. Try Safari or Chrome on a phone with a screen lock."));
} else {
  takeRequest();
  start();
}
