// Small helpers every screen uses.
import { hush, speak } from "./speech.ts";

const main = document.querySelector<HTMLElement>("#main")!;
const status = document.querySelector<HTMLElement>("#status")!;
export const reader = document.querySelector<HTMLInputElement>("#reader")!;

/** True from the yes until the end is known. Nothing may cover the screen then. */
export const now = { busy: false };

// ----- what this browser remembers. None of it can move money. -----

/** `pass` lets the fee payer know a wallet it made. It cannot move money.
 * `code` is the owner's recovery link, until the owner has saved it elsewhere. `key` is this phone's public passkey, to see if it still owns the wallet. */
export interface Saved { wallet: string; passkey: string; pass: string; code?: string; key: string }
export const load = (key: string) => { try { return localStorage.getItem(key); } catch { return null; } };
export const keep = (key: string, value: string) => { try { localStorage.setItem(key, value); return true; } catch { return false; } };
export const saved = (): Saved | null => {
  const s = JSON.parse(load("vow") ?? "null") as Saved | null;
  return s?.key ? s : null;
};
export const passkeyId = (s: Saved) => Uint8Array.from(atob(s.passkey), (c) => c.charCodeAt(0));

// ----- small helpers -----

type Child = Node | string;
export function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: object = {}, ...children: Child[]): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  Object.assign(node, props);
  node.append(...children);
  return node;
}
export const button = (text: string, click: () => void, important = false) =>
  el("button", { type: "button", className: important ? "main" : "", onclick: click }, text);

export function announce(text: string) {
  status.textContent = "";
  // Words that are already on the screen are only for screen readers, so nobody sees them twice.
  const letters = (s: string) => s.replace(/[^\p{L}\p{N}]/gu, "");
  status.classList.toggle("unseen", letters(main.textContent!).includes(letters(text)));
  // A change after the screen has settled is read out by VoiceOver and TalkBack.
  setTimeout(() => (status.textContent = text), 150);
}
const voiceFailed = () => announce("The voice did not work. The words are on the screen.");
let voiceUsed = false;
/** From a "Hear" button. With a screen reader, that voice says it instead of ours. */
export const talk = (text: string) => {
  if (reader.checked) return announce(text);
  voiceUsed = true;
  speak(text, voiceFailed);
};

/** Said without a press, but only for somebody who already chose our voice, so that it never talks over a screen reader. */
export const talkUnasked = (text: string) => { if (voiceUsed && !reader.checked) speak(text, voiceFailed); };

let screenNumber = 0;
/** Shows a screen and moves focus to its heading. Returns a check for "still on this screen?". */
export function show(title: string, ...children: Child[]) {
  hush();
  status.textContent = "";
  const mine = ++screenNumber;
  const heading = el("h1", { tabIndex: -1 }, title);
  main.replaceChildren(heading, ...children);
  document.title = `${title} - VOW`;
  heading.focus();
  return () => mine === screenNumber;
}

export const why = (error: unknown) => {
  const e = error as Error;
  if (e.name === "NotAllowedError") return "The finger or face check was cancelled. Nothing was approved.";
  return e.message || "Something went wrong. Nothing was approved.";
};
