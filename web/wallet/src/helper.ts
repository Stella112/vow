// A trusted person or a second device that can ask for a new key when a phone is lost.
// Their key stays in their own browser. It can only ask: the wallet waits, and the old phone can stop it.
import { askAsHelper, codeOf, digits, helperAddress, newHelperKey, readBook, settled, config } from "./chain.ts";
import { createPasskey } from "./passkey.ts";
import { announce, button, el, keep, load, now, saved, show, talk, talkUnasked, why, type Saved } from "./ui.ts";

type Back = (me: Saved | null) => void;
interface Helper { secret: string; wallets: { wallet: string; pass: string }[] }

const helper = (): Helper | null => JSON.parse(load("helper") ?? "null") as Helper | null;
const page = (hash: string) => `${location.origin}/#${hash}`;
const bytes = (b64: string) => Uint8Array.from(atob(b64.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
const urlSafe = (b64: string) => b64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

/** A link to send to somebody, with a button that copies it. */
function linkToSend(label: string, link: string, id: string) {
  const field = el("input", { type: "text", id, readOnly: true, value: link });
  const copy = button(`Copy ${label}`, async () => {
    try {
      await navigator.clipboard.writeText(link);
      announce("Copied. Now send it.");
    } catch {
      field.focus();
      field.select();
      announce("It could not be copied. The link is selected.");
    }
  }, true);
  return [copy, el("label", { htmlFor: id }, label[0]!.toUpperCase() + label.slice(1)), field];
}

function say(title: string, text: string, ...more: Node[]) {
  const here = show(title, el("p", {}, text), button("Hear this", () => talk(text)), ...more);
  announce(text);
  return here;
}

// ----- the owner, before the wallet is made -----

export const chosenHelper = () => load("trust") || undefined;

export async function trustThem(address: string, back: Back) {
  const code = await codeOf(address);
  const text = `The person or device with the numbers ${code} wants to help you if you lose this phone. They could ask your wallet for a new key. Your wallet would wait 3 days, and this phone could stop it. They cannot see or move your money. Only say yes if you know them and they read you the same numbers.`;
  say("Who helps if you lose this phone?", text,
    button("Yes, they help me", () => {
      if (!keep("trust", address)) return announce("This browser cannot remember that. Leave private browsing or allow site data.");
      back(null);
      announce("They are chosen. Now create your wallet.");
    }, true),
    button("No, do not use them", () => { keep("trust", ""); back(null); }));
}

/** The link that tells the trusted person which wallet they help. */
export const tellHelper = (me: Saved) => linkToSend("the link for my trusted person", page(`helping=${me.wallet}.${me.pass}`), "tell");

// ----- the trusted person -----

export async function helpSomebody(back: Back) {
  let mine = helper();
  if (!mine) {
    mine = { secret: newHelperKey(), wallets: [] };
    if (!keep("helper", JSON.stringify(mine))) return announce("This browser cannot remember your helper key. Leave private browsing or allow site data.");
  }
  const code = await codeOf(helperAddress(mine.secret));
  const known = await Promise.all(mine.wallets.map(async (w) => [w, await codeOf(w.wallet)] as const));
  const text = `This device can help somebody who loses their phone. It cannot see or move their money. It can only ask their wallet for a new key, and their old phone can stop that. Send them your link before they make their wallet, and read them your numbers: ${code}.`;
  say("Help somebody", text,
    ...linkToSend("my helper link", page(`trust=${helperAddress(mine.secret)}`), "trust"),
    el("h2", {}, "Wallets you help"),
    ...(known.length ? known.map(([w, c]) => button(`They lost their phone: wallet ${c}`, () => lostTheirs(w.wallet, w.pass, back)))
      : [el("p", {}, "None yet. After they make their wallet, they send you a link. Open it on this device.")]),
    el("p", { className: "note" }, "Your helper key is kept only in this browser. If you clear this browser, you cannot help them any more."),
    button("Back", () => back(saved())));
}

export async function helping(wallet: string, pass: string, back: Back) {
  const mine = helper();
  const here = show("Helping a wallet", el("p", {}, "Asking that wallet."));
  let right: boolean;
  try {
    right = mine !== null && (await readBook(wallet)).helper === helperAddress(mine.secret);
  } catch {
    if (here()) say("That did not work", "Stellar could not be reached. Open the link again.", button("Back", () => back(saved()), true));
    return;
  }
  if (!here()) return;
  if (!right) return void say("That did not work", "That wallet did not choose this device to help it.", button("Back", () => back(saved()), true));
  const wallets = [...mine!.wallets.filter((w) => w.wallet !== wallet), { wallet, pass }];
  keep("helper", JSON.stringify({ ...mine!, wallets }));
  await helpSomebody(back);
  announce("Done. You can help this wallet now.");
}

function lostTheirs(wallet: string, pass: string, back: Back) {
  say("They lost their phone", "Send them this link. They open it on their new phone. It makes a new key there and gives them a link to send back to you.",
    ...linkToSend("the link for their new phone", page(`newphone=${wallet}.${pass}`), "newphone"),
    button("Back", () => void helpSomebody(back)));
}

/** The trusted person hears which key they are asking for, and asks. */
export async function askForThem(wallet: string, pass: string, key: string, back: Back) {
  const mine = helper();
  if (!mine) return void say("That did not work", "This device does not help any wallet. Open the link on the device that does.", button("Back", () => back(saved()), true));
  const [whose, code] = await Promise.all([codeOf(wallet), digits(bytes(key))]);
  const text = `Ask wallet ${whose} to accept a new key with the numbers ${code}. Call them first. Go on only if you know their voice and they read you the same numbers from their new phone.`;
  const ask = button("They read the same numbers. Ask for the new key", async () => {
    ask.disabled = true;
    now.busy = true;
    announce("Asking their wallet.");
    try {
      const hash = await askAsHelper(wallet, pass, bytes(key), mine.secret);
      const ok = await settled(hash);
      now.busy = false;
      const end = ok ? "Their wallet has the request. After the wait, their new phone can take over. Their old phone can stop it until then."
        : ok === false ? "Their wallet did not take the request. Try again." : "Stellar has not answered. Ask them what their new phone says before you try again.";
      say(ok ? "Asked" : ok === false ? "Not done" : "Not known yet", end,
        el("a", { className: "plain", href: config.explorer + hash, target: "_blank", rel: "noopener" }, "Open the Stellar record (new tab)"),
        button("Back", () => back(saved()), true));
      talkUnasked(end);
    } catch (error) {
      now.busy = false;
      ask.disabled = false;
      announce(why(error));
    }
  }, true);
  say("A new key for them", text, ask, button("Cancel", () => back(saved())));
}

// ----- the owner's new phone -----

export function newPhone(wallet: string, pass: string, back: Back) {
  const text = "This makes a new key on this phone for your wallet. Then you send a link to your trusted person, who asks your wallet to accept it.";
  const make = button("Make a new key on this phone", async () => {
    if (!keep("test", "1")) return announce("This browser cannot remember your wallet. Leave private browsing or allow site data.");
    make.disabled = true;
    announce("Your device will ask for your finger, face or screen lock.");
    try {
      const passkey = await createPasskey();
      if (!stay() || saved()) return;
      const text64 = (b: Uint8Array) => btoa(String.fromCharCode(...b));
      const me: Saved = { wallet, pass, passkey: text64(passkey.id), key: text64(passkey.key) };
      keep("vow", JSON.stringify(me));
      back(me);
    } catch (error) {
      if (!stay()) return;
      make.disabled = false;
      announce(why(error));
    }
  }, true);
  const stay = say("Get your wallet back", text, make, button("Not now", () => back(null)));
}

/** While the wallet has not heard about this phone's key yet. */
export async function askThem(me: Saved): Promise<{ text: string; parts: Node[] }> {
  const code = await digits(bytes(me.key));
  return {
    text: `Your new key is ready, and your wallet does not know it yet. Send the link to your trusted person, then read them these numbers: ${code}.`,
    parts: linkToSend("the link for my trusted person", page(`approve=${me.wallet}.${me.pass}.${urlSafe(me.key)}`), "approve"),
  };
}
