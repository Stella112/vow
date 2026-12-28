// A wallet that two people share. Each has their own phone and passkey. Both approve what can cost something.
import { digits, isAbout, readBook, redeem, together, type Half } from "./chain.ts";
import { createPasskey } from "./passkey.ts";
import { announce, button, el, keep, load, now, saved, show, why, type Saved } from "./ui.ts";
import { bytes, linkToSend, page, say, standard, urlSafe } from "./links.ts";

type Back = (me: Saved | null) => void;
/** The partner's new passkey, until the shared wallet is made. `secret` later buys their own recovery link. */
interface Joining { passkey: string; key: string; secret: string }
const joining = (): Joining | null => JSON.parse(load("joining") ?? "null") as Joining | null;
const hex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
const text64 = (b: Uint8Array) => btoa(String.fromCharCode(...b));

// ----- the second owner -----

export async function joinSomebody(back: Back) {
  let mine = joining();
  if (!mine) {
    const text = "Two people can own one wallet. Both must approve every payment. This makes your key on this phone. Then you send a link to the other person, who makes the wallet.";
    const make = button("Make my key", async () => {
      if (!keep("test", "1")) return announce("This browser cannot remember your wallet. Leave private browsing or allow site data.");
      make.disabled = true;
      announce("Your device will ask for your finger, face or screen lock.");
      try {
        const passkey = await createPasskey();
        if (!stay()) return;
        keep("joining", JSON.stringify({ passkey: text64(passkey.id), key: text64(passkey.key), secret: hex(crypto.getRandomValues(new Uint8Array(32))) } satisfies Joining));
        void joinSomebody(back);
      } catch (error) {
        if (!stay()) return;
        make.disabled = false;
        announce(why(error));
      }
    }, true);
    const stay = say("Share a wallet", text, make, button("Not now", () => back(null)));
    return;
  }
  const mark = hex(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(mine.secret))));
  say("Share a wallet", `Your key is ready. Send this link to the other person, and read them your numbers: ${await digits(bytes(mine.key))}. After they make the wallet, they send you a link. Open it on this phone.`,
    ...linkToSend("my link for the other person", page(`partner=${urlSafe(mine.key)}.${mark}`), "partner"),
    button("Back", () => back(null)));
}

/** The second owner opens the link to the finished wallet. */
export async function joinWallet(wallet: string, pass: string, ticket: string, back: Back) {
  const mine = joining();
  const here = show("Joining the wallet", el("p", {}, "Asking that wallet."));
  const wrong = (text: string) => void say("That did not work", text, button("Back", () => back(saved()), true));
  if (!mine) return wrong("This phone has not made a key for a shared wallet.");
  try {
    const book = await readBook(wallet);
    if (!here()) return;
    if (!book.owners.includes(mine.key) || book.owners.length !== 2) return wrong("That wallet is not shared with this phone.");
    // Also proves that the other person did not keep a recovery link for this phone's key.
    const code = await redeem(wallet, mine.key, mine.secret, ticket);
    if (!here()) return;
    const me: Saved = { wallet, pass, passkey: mine.passkey, key: mine.key, code };
    keep("vow", JSON.stringify(me));
    keep("joining", "null");
    back(me);
  } catch (error) {
    if (here()) wrong(why(error));
  }
}

// ----- the first owner -----

export function chosenPartner(): { key: string; mark: string } | undefined {
  const [key, mark] = (load("partner") ?? "").split(" ");
  return key && mark ? { key, mark } : undefined;
}

export async function shareWith(key64url: string, mark: string, back: Back) {
  const key = standard(key64url);
  const text = `The phone with the numbers ${await digits(bytes(key))} wants to share a wallet with you. Both of you must approve every payment, and every change of names and apps. Either of you alone can stop a change or a new key. Only say yes if you know them and they read you the same numbers.`;
  say("Share your wallet with them?", text,
    button("Yes, share my wallet", () => {
      if (!keep("partner", `${key} ${mark}`)) return announce("This browser cannot remember that. Leave private browsing or allow site data.");
      back(null);
      announce("They are chosen. Now create the wallet.");
    }, true),
    button("No, do not share", () => { keep("partner", ""); back(null); }));
}

export function partnerLink(me: Saved, back: Back) {
  say("Link for your partner", "Send this link to the other owner. It works only on the phone whose key you accepted. They need it once.",
    ...linkToSend("the link for my partner", page(`team=${me.wallet}.${me.pass}.${me.ticket}`), "team"),
    button("Back to my wallet", () => back(me)));
}

// ----- one approval, then the other -----

interface Letter { id: string; half?: Half; hash?: string; no?: true }
const letter = async (me: Saved) => (await together(me.wallet, me.pass)) as Letter | null;

/** A request from the other owner that this phone can still approve. */
export async function askedOfMe(me: Saved, second: boolean): Promise<{ id: string; half: Half } | null> {
  const l = await letter(me).catch(() => null);
  return l?.half && l.half.partner !== second ? { id: l.id, half: l.half } : null;
}
export const answerPartner = (me: Saved, id: string, end: { hash?: string; no?: true }) => together(me.wallet, me.pass, { id, ...end }).catch(() => null);

/** The first owner has approved. `ended` gets the transaction, or nothing if none arrived in time. */
export async function askPartner(me: Saved, half: Half, ended: (hash?: string) => void, back: Back) {
  const id = hex(crypto.getRandomValues(new Uint8Array(16)));
  try {
    await together(me.wallet, me.pass, { id, half } satisfies Letter);
  } catch (error) {
    return void say("That did not work", `${why(error)} Your partner was not asked, so nothing happens.`, button("Back to my wallet", () => back(me), true));
  }
  const stay = say("Now your partner", "You approved. Now the other owner opens VOW on their phone and approves too, within four minutes. It only counts if both of you approve. You can wait here.",
    button("Back to my wallet", () => back(me)));
  const end = performance.now() + 270_000;
  while (performance.now() < end) {
    await new Promise((r) => setTimeout(r, 3_000));
    if (!stay()) return;
    const l = await letter(me).catch(() => null);
    if (!stay()) return;
    if (l?.id !== id) continue;
    if (l.no) return void say("Your partner said no", "The other owner did not approve, so nothing was sent.", button("Back to my wallet", () => back(me), true));
    if (!l.hash) continue;
    now.busy = true;
    announce("Your partner approved. Waiting for Stellar.");
    return ended((await isAbout(l.hash, half.args)) ? l.hash : undefined);
  }
  ended();
}
