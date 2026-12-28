// "People and apps" and "Lost phone". A change is heard first, then approved, then it waits.
import {
  KNOWN, Unsure, askRecovery, changeIn, config, isAddress, planCall, readBook, sayChange, sendOpen, settled,
  type Book, type Call, type Half,
} from "./chain.ts";
import { answerPartner, askPartner } from "./team.ts";
import { askThem, helpSomebody, tellHelper } from "./helper.ts";
import { soundsLike } from "./names.ts";
import { approve, createPasskey } from "./passkey.ts";
import { hush } from "./speech.ts";
import { announce, button, earOnly, el, hidden, keep, lines, now, passkeyId, saved, show, talk, talkUnasked, why, type Saved } from "./ui.ts";
import type { Change } from "./words.ts";

type Back = (me: Saved | null) => void;

function duration(seconds: number): string {
  const [n, unit] = seconds % 86_400 === 0 ? [seconds / 86_400, "day"] : [seconds, "second"];
  return `${n} ${unit}${n === 1 ? "" : "s"}`;
}
const when = (seconds: number) => new Date(seconds * 1000).toLocaleString("en-GB", { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });

function failed(text: string, again: () => void) {
  now.busy = false;
  show("That did not work", el("p", { className: "alarm" }, text), button("Back", again, true));
  announce(text);
}

/** Sends something and says how it ended. No money moves in any of these. */
async function send(make: () => Promise<string>, done: string, again: () => void) {
  now.busy = true;
  show("Waiting for Stellar", el("p", {}, "Keep this page open."));
  announce("Waiting for Stellar.");
  let hash: string;
  try {
    hash = await make();
  } catch (error) {
    return failed(error instanceof Unsure ? "The answer was lost, so it is not known if this counted. Look at the list before you try again." : why(error), again);
  }
  await finished(hash, done, again);
}

async function finished(hash: string, done: string, again: () => void) {
  const ok = await settled(hash);
  now.busy = false;
  const [title, text] = ok ? ["Done", done] : ok === false ? ["Not done", "The wallet did not take it. Look at your wallet: it may already have counted from somewhere else."] : ["Not known yet", "Stellar has not answered. Look at your wallet before you try again."];
  show(title, el("p", { className: "sentence" }, text), button("Hear this", () => talk(text)),
    el("a", { className: "plain", href: config.explorer + hash, target: "_blank", rel: "noopener" }, "Open the Stellar record (new tab)"),
    button("Back", again, true));
  announce(text);
  talkUnasked(text);
}

/** Shows what will be approved, and asks for the finger or face. */
async function confirm(me: Saved, title: string, prepare: () => Promise<[text: string, call: Call]>, done: string, again: () => void, warning = "", fromPartner = "") {
  const here = show("Checking the change", el("p", {}, "The wallet is asked what this means."), button("Cancel", again));
  let text: string;
  let call: Call;
  try {
    [text, call] = await prepare();
  } catch (error) {
    if (here()) failed(why(error), again);
    return;
  }
  if (!here()) return;
  const yes = button("Approve this", async () => {
    hush();
    if (performance.now() > call.staleAt) return void confirm(me, title, prepare, done, again, warning, fromPartner);
    yes.disabled = true;
    try {
      const answer = await approve(passkeyId(me), call.payload);
      if (!stay()) return;
      const second = call.owners.indexOf(me.key) === 1;
      if (call.half) {
        const half = call.half(answer, second);
        const nothing = "The other owner did not approve in time, so nothing changed. Ask them, then try again.";
        return void askPartner(me, half, (hash) => (hash ? void finished(hash, done, again) : failed(nothing, again)), again);
      }
      void send(async () => {
        const hash = await call.finish(answer, second, me.pass);
        if (fromPartner) void answerPartner(me, fromPartner, { hash });
        return hash;
      }, done, again);
    } catch (error) {
      if (!stay()) return;
      yes.disabled = false;
      announce(why(error));
    }
  }, true);
  const no = () => { if (fromPartner) void answerPartner(me, fromPartner, { no: true }); again(); };
  const all = warning ? `${warning} ${text}` : text;
  const stay = show(title, ...(warning ? [el("p", { className: "alarm" }, warning)] : []), el("p", { className: "sentence", id: "sentence" }, ...lines(text)),
    button("Hear this change", () => talk(all)), yes, button("Cancel", no));
  announce(all);
}

/** The other owner has proposed a change. It is read from the request itself and said by the contract. */
export function changeTogether(me: Saved, id: string, half: Half, back: Back) {
  const again = () => back(me);
  void readBook(me.wallet).then((book) => {
    const change = changeIn(half);
    const warning = mistaken(book, change);
    const wait = duration(book.changeWait);
    void confirm(me, "Your partner wants a change", async () => {
      const text = await sayChange(me.wallet, change);
      return [`${text} It can count after ${wait}, and either of you can cancel it until then.`, await planCall(me.wallet, "propose", { change }, half)];
    }, `Your wallet is waiting. The change can count after ${wait}, and either of you can cancel it until then.`, again, warning, id);
  }).catch((error) => failed(why(error), again));
}

const mistaken = (book: Book, c: Change) => {
  const names = [...book.people.map(([, n]) => n), ...book.apps.map(([, n]) => n), ...book.waiting.flatMap((w) => w.name ?? [])];
  const name = c.tag === "AddName" || c.tag === "AddApp" ? c.values[0].name : "";
  const like = name && soundsLike(name, names);
  return like ? `Warning. ${name} sounds like ${like}, a name your wallet already knows. A thief could use this to be paid instead. Choose a clearer name if you can.` : "";
};

// ----- people and apps -----

export async function peopleAndApps(me: Saved, back: Back) {
  const again = () => void peopleAndApps(me, back);
  const here = show("People and apps", el("p", {}, "Asking your wallet."), button("Back to my wallet", () => back(me)));
  let book: Book;
  try {
    book = await readBook(me.wallet);
  } catch {
    if (here()) failed("Stellar could not be reached.", () => back(me));
    return;
  }
  if (!here()) return;
  const wait = duration(book.changeWait);
  const change = (title: string, c: Change) => () => void confirm(me, title, async () => {
    const text = await sayChange(me.wallet, c);
    return [`${text} You can make this count after ${wait}, and you can cancel it until then.`, await planCall(me.wallet, "propose", { change: c })];
  }, `Your wallet is waiting. You can make the change count after ${wait}, and you can cancel it until then.`, again, mistaken(book, c));

  const list = (items: [string, string][], verb: string, tag: "RemoveName" | "RemoveApp", none: string) => items.length === 0 ? el("p", {}, none)
    : el("ul", { className: "book" }, ...items.map(([at, name]) => {
      const it = button("", change(`${verb} ${name}`, { tag, values: [at] }));
      // Everybody sees the name next to it. A screen reader hears it in the button.
      it.append(verb, el("span", { className: "unseen" }, ` ${name}`));
      return el("li", { className: "row" }, el("span", {}, name), it);
    }));
  const pending = book.waiting.map((w) => el("li", {}, el("p", {}, w.sentence),
    ...(w.ready <= book.ledgerTime
      ? [el("p", { className: "note" }, "The wait is over."), button("Make it count", () => void send(() => sendOpen(me.wallet, me.pass, "apply", { id: w.id }), "It counts now.", again), true)]
      : [el("p", { className: "note" }, `Counts from ${when(w.ready)}.`)]),
    button("Cancel this change", () => void confirm(me, "Cancel a change", async () => [`Cancel this change: ${w.sentence}`, await planCall(me.wallet, "cancel", { id: w.id })], "The change is cancelled.", again))));
  const more = KNOWN.filter((app) => !book.apps.some(([at]) => at === app.at));

  show("People and apps",
    ...(pending.length ? [el("h2", {}, "Waiting"), el("ul", { className: "book" }, ...pending)] : []),
    el("h2", {}, "People"),
    list(book.people, "Forget", "RemoveName", "You have not named anybody. A person without a name is called SOMEBODY NEW."),
    button("Add a person", () => addPerson(change, again), true),
    el("h2", {}, "This phone"),
    button("Lost phone", () => void lostPhone(me, back)),
    ...privacy(),
    el("h2", {}, "Apps and coins"),
    el("p", { className: "note" }, "Your wallet only deals with these. A change needs your approval, and then a wait."),
    list(book.apps, "Remove", "RemoveApp", "Your wallet knows no apps."),
    ...more.map((app) => button(`Add ${app.name}`, change(`Add ${app.name}`, { tag: "AddApp", values: [app] }))),
    button("Back to my wallet", () => back(me)));
  // Everybody else sees the lists.
  announce(`${book.people.length} people, ${book.apps.length} apps and coins, ${book.waiting.length} waiting.`, true);
}

/** Who may see or hear the balance. */
function privacy() {
  const words = () => (hidden() ? "Show my balance" : "Hide my balance");
  const set = (to: string, text: string) => {
    keep("hide", to);
    hush();
    hide.textContent = words();
    if (earOnly()) ears.remove();
    else hide.after(ears);
    // The pressed button can be gone now, and a screen reader must not lose its place.
    hide.focus();
    announce(text);
  };
  const hide = button(words(), () => (hidden() ? set("no", "Your balance is shown again.") : set("yes", "Your balance is hidden.")));
  const ears = button("Only in my earphones", () => set("ear", "Your balance is only for your earphones."));
  return earOnly() ? [hide] : [hide, ears];
}

function addPerson(change: (title: string, c: Change) => () => void, again: () => void) {
  const name = el("input", { type: "text", id: "name", autocomplete: "off", maxLength: 32 });
  const who = el("input", { type: "text", id: "who", autocomplete: "off", spellcheck: false });
  const next = () => {
    if (!name.value.trim()) {
      announce("Type a name.");
      return name.focus();
    }
    if (!isAddress(who.value.trim())) {
      announce("That is not a Stellar address.");
      return who.focus();
    }
    change("Add a person", { tag: "AddName", values: [{ who: who.value.trim(), name: name.value.trim() }] })();
  };
  show("Add a person", el("form", { onsubmit: (e: Event) => { e.preventDefault(); next(); } },
    el("label", { htmlFor: "name" }, "Their name"), name,
    el("label", { htmlFor: "who" }, "Their Stellar address"), who,
    el("button", { type: "submit", className: "main" }, "Next: hear the change")), button("Cancel", again));
}

// ----- lost phone -----

const SIMULATED = "Simulated: in this demo, our own test server plays the person you trust with recovery.";

/** On the phone that still owns the wallet, when somebody asks for a new key. */
export function warnOfRecovery(me: Saved, book: Book, back: Back) {
  if (!book.recovery) return null;
  const text = `Warning. Somebody asked for a new key for this wallet${book.owners.length > 1 ? (book.recovery.lost === me.key ? ", in place of yours" : ", in place of your partner's") : ""}. It can take over from ${when(book.recovery.ready)}. If this was not you, stop it.`;
  const stop = button("Stop the new key", () => void confirm(me, "Stop the new key",
    async () => ["Stop the new key. This phone keeps the wallet.", await planCall(me.wallet, "stop_recovery", {})], "Stopped. This phone keeps the wallet.", () => back(me)), true);
  return { text, box: el("div", {}, el("p", { className: "alarm" }, text), stop) };
}

export async function lostPhone(me: Saved, back: Back) {
  const here = show("Lost phone", el("p", {}, "Asking your wallet."), button("Back to my wallet", () => back(me)));
  let book: Book;
  try {
    book = await readBook(me.wallet);
  } catch {
    if (here()) failed("Stellar could not be reached.", () => back(me));
    return;
  }
  if (!here()) return;
  if (!book.owners.includes(me.key)) return newKey(me, book, back);
  const warning = warnOfRecovery(me, book, back);
  const home = button("Back to my wallet", () => back(me));
  const others = button("Help somebody else who loses a phone", () => void helpSomebody(back));
  if (book.helper !== config.recovery) {
    const text = `You chose somebody to help you. If you lose this phone, ask them for a new key. The new phone can take over after ${duration(book.recoveryWait)}. Until then, this phone can stop it. They need this link once, so that their device knows your wallet.`;
    show("Lost phone", ...(warning ? [warning.box] : []), el("p", {}, text), button("Hear this", () => talk(text)), ...tellHelper(me), others, home);
    return announce(warning?.text ?? text);
  }
  if (!me.code) {
    const gone = "You have saved your recovery link, so this phone does not keep it. If you lose this phone, open the link on a new one.";
    show("Lost phone", ...(warning ? [warning.box] : []), el("p", {}, gone), button("Hear this", () => talk(gone)), el("p", { className: "note" }, SIMULATED), others, home);
    return announce(warning?.text ?? gone);
  }
  const link = `${location.origin}/#recover=${me.wallet}.${me.code}`;
  const wait = duration(book.recoveryWait);
  const text = `Keep your recovery link somewhere that is not this phone. If you lose this phone, open the link on a new one. The new phone can take over after ${wait}. Until then, this phone can stop it.`;
  const field = el("input", { type: "text", id: "link", readOnly: true, value: link });
  const copy = button("Copy my recovery link", async () => {
    try {
      await navigator.clipboard.writeText(link);
      announce("Copied. Paste it somewhere safe.");
    } catch {
      field.focus();
      field.select();
      announce("It could not be copied. The link is selected.");
    }
  }, true);
  const done = button("I have saved it, remove it from this phone", () => {
    const { code: _, ...rest } = me;
    keep("vow", JSON.stringify(rest));
    void lostPhone(rest, back);
  });
  show("Lost phone", ...(warning ? [warning.box] : []), el("p", {}, text), button("Hear this", () => talk(text)), copy,
    el("label", { htmlFor: "link" }, "Your recovery link"), field, done,
    el("p", { className: "note" }, "Anybody with this link can ask for a new key, also somebody who finds this phone unlocked. Save it, then remove it from here."),
    el("p", { className: "note" }, SIMULATED), others, home);
  if (warning) announce(warning.text);
}

/** On a new phone, opened from the recovery link. */
export function recoverHere(wallet: string, code: string, back: Back) {
  const text = "This makes a new key on this phone and asks the wallet in the link to accept it. The wallet waits first, and the old phone can stop it. Only go on if you saved this link yourself. Whoever else has it can ask again.";
  const make = button("Make a new key on this phone", async () => {
    if (!keep("test", "1")) return announce("This browser cannot remember your wallet. Leave private browsing or allow site data.");
    make.disabled = true;
    announce("Your device will ask for your finger, face or screen lock.");
    try {
      const passkey = await createPasskey();
      announce("Asking your wallet.");
      const answer = await askRecovery(wallet, code, passkey.key);
      // "Not now" was pressed, or another wallet was made here meanwhile. That one stays.
      if (!stay() || saved()) return;
      const text64 = (b: Uint8Array) => btoa(String.fromCharCode(...b));
      const me: Saved = { wallet, ...answer, passkey: text64(passkey.id), key: text64(passkey.key) };
      keep("vow", JSON.stringify(me));
      back(me);
    } catch (error) {
      if (!stay()) return;
      make.disabled = false;
      announce(why(error));
    }
  }, true);
  const stay = show("Get your wallet back", el("p", {}, text), button("Hear this", () => talk(text)), make,
    el("p", { className: "note" }, SIMULATED), button("Not now", () => back(null)));
}

/** This phone's key does not own the wallet: it is waiting, or was stopped, or was replaced. */
export async function newKey(me: Saved, book: Book, back: Back) {
  const mine = book.recovery?.key === me.key;
  const over = mine && book.recovery!.ready <= book.ledgerTime;
  const ask = !mine && book.helper !== config.recovery ? await askThem(me) : null;
  const text = ask ? `${ask.text} If this phone owned the wallet before, its key was stopped or replaced.` : !mine ? "This phone's key does not own the wallet. It was stopped or replaced from another phone, or the request has not arrived yet."
    : over ? "The wait is over. This phone can take over the wallet now."
    : `This phone is waiting to take over the wallet. It can from ${when(book.recovery!.ready)}. The old phone can still stop it.`;
  show(mine ? "Your new key" : "Not your wallet's phone", el("p", { className: "sentence" }, text), button("Hear this", () => talk(text)), ...(ask?.parts ?? []),
    ...(over ? [button("Take over the wallet", () => void send(() => sendOpen(me.wallet, me.pass, "finish_recovery", {}), "This phone owns the wallet now. The old phone's key does not work any more.", () => back(me)), true)] : []),
    button("Check again", () => back(me)),
    ...(mine ? [] : [button("Forget this wallet on this phone", () => {
      try { localStorage.removeItem("vow"); } catch { /* nothing was kept */ }
      back(null);
    })]));
  announce(text);
}
