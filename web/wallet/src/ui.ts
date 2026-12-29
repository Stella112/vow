// Small helpers every screen uses.
import type { Stop } from "./day.ts";
import { flatLine, hush, speak } from "./speech.ts";

const main = document.querySelector<HTMLElement>("#main")!;
const status = document.querySelector<HTMLElement>("#status")!;
const footer = document.querySelector<HTMLElement>("footer")!;
export const reader = document.querySelector<HTMLInputElement>("#reader")!;
/** "Read everything to me", for people who see the screen but do not read. */
export const aloud = document.querySelector<HTMLInputElement>("#aloud")!;

/** True from the yes until the end is known. Nothing may cover the screen then. */
export const now = { busy: false };

// ----- what this browser remembers. None of it can move money. -----

/** `pass` lets the fee payer know a wallet it made. It cannot move money.
 * `code` is the owner's recovery link, until the owner has saved it elsewhere. `key` is this phone's public passkey, to see if it still owns the wallet. */
export interface Saved { wallet: string; passkey: string; pass: string; code?: string; key: string;
  /** In a shared wallet: what the partner needs to join. On a new phone: the key it replaces. */
  ticket?: string; lost?: string }
export const load = (key: string) => { try { return localStorage.getItem(key); } catch { return null; } };
export const keep = (key: string, value: string) => { try { localStorage.setItem(key, value); return true; } catch { return false; } };
export const saved = (): Saved | null => {
  const s = JSON.parse(load("vow") ?? "null") as Saved | null;
  return s?.key ? s : null;
};
export const passkeyId = (s: Saved) => Uint8Array.from(atob(s.passkey), (c) => c.charCodeAt(0));

/** "yes": hidden. "ear": only spoken, after the owner says the earphones are in. */
export const hidden = () => ["yes", "ear"].includes(load("hide") ?? "");
export const earOnly = () => load("hide") === "ear";

/** Payments that were stopped, remembered on this phone only: they move nothing, so Stellar has no record of a coin moving. */
export const stops = (wallet: string): Stop[] => {
  const all = JSON.parse(load("stopped") ?? "{}") as { wallet?: string; list?: Stop[] };
  return all.wallet === wallet ? all.list ?? [] : [];
};
export const rememberStop = (wallet: string, why: string, hash?: string) => {
  const before = stops(wallet);
  if (hash && before.some((s) => s.hash === hash)) return;
  keep("stopped", JSON.stringify({ wallet, list: [...before, { at: Date.now(), why, hash }].slice(-200) }));
};

// ----- small helpers -----

type Child = Node | string;
export function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: object = {}, ...children: Child[]): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  Object.assign(node, props);
  node.append(...children);
  return node;
}
/** Black: go on. Pale blue with a speaker: it only talks. An arrow: back. Every other button is a choice. */
const look = (text: string) => (/^(Hear|Repeat$|Tell me|Slower$|Stop talking$)/.test(text) ? "hear" : /^(Back|Stop watching)/.test(text) ? "back" : "");
export const button = (text: string, click: () => void, important = false) =>
  el("button", { type: "button", className: important ? "main" : look(text), onclick: click }, text);
/** A white card with its own small title. */
export const group = (title: string, ...children: Child[]) => el("section", { className: "card group" }, el("h2", {}, title), ...children);
/** One sentence under the other. Not one letter is changed. A first sentence of one word, like "Warning.", stays with the next. */
export const lines = (text: string) => text.split(/(?<=\s\S*[.!?]) /).flatMap((s, i) => [...(i ? [" "] : []), el("span", {}, s)]);
/** Links to the demos and the proofs, only where nobody is in the middle of something. */
export const withLinks = () => { footer.hidden = false; };

const letters = (s: string) => s.replace(/[^\p{L}\p{N}]/gu, "");

let toRead = "";
let timer = 0;
/** Reads the new screen, or only the new message, a moment after it appears. */
function readSoon(message: string, newScreen: boolean) {
  if (!aloud.checked) return;
  if (newScreen) toRead = screenText();
  if (!letters(toRead).includes(letters(message))) toRead = `${toRead} ${message}`.trim();
  clearTimeout(timer);
  timer = window.setTimeout(() => { speak(toRead, () => {}); toRead = ""; }, 400);
}
/** What a person who sees the screen would read: headings, words, then the choices. */
function screenText(): string {
  const words = [...main.querySelectorAll("h1, h2, p, label, li > span")].map((x) => x.textContent!.trim()).filter(Boolean);
  const choices = [...main.querySelectorAll<HTMLElement>("button, a")].map((x) => x.textContent!.trim());
  const end = (s: string) => (/[.?!]$/.test(s) ? s : `${s}.`);
  return [...words.map(end), ...(choices.length ? [`You can press: ${choices.join(", ")}.`] : [])].join(" ");
}
export const readScreen = () => readSoon("", true);

/** With "read everything", the first press only says what a button does. The second press does it. */
let heard: Element | null = null;
document.addEventListener("click", (e) => {
  if (!aloud.checked) return;
  const it = (e.target as Element).closest("main button, main a, main input");
  if (!it || it === heard) return void (heard = null);
  heard = it;
  if (it instanceof HTMLInputElement) return;
  e.preventDefault();
  e.stopImmediatePropagation();
  clearTimeout(timer);
  toRead = "";
  speak(`${it.textContent}. Press again to do this.`, () => {});
}, true);
document.addEventListener("focusin", (e) => {
  const it = e.target;
  if (!aloud.checked || !(it instanceof HTMLInputElement || it instanceof HTMLSelectElement) || !main.contains(it) || !it.labels?.[0]) return;
  const has = it instanceof HTMLSelectElement ? `. ${it.selectedOptions[0]?.textContent}` : "";
  speak(it.labels[0].textContent! + has, () => {});
});
document.addEventListener("input", (e) => {
  const it = e.target;
  if (!aloud.checked) return;
  if (it instanceof HTMLSelectElement) speak(it.selectedOptions[0]?.textContent ?? "", () => {});
  if (it instanceof HTMLInputElement && ["decimal", "numeric"].includes(it.inputMode)) speak(it.value || "empty", () => {});
});

/** `secret` words are for ears only and never appear on the screen. */
export function announce(text: string, secret = false) {
  status.textContent = "";
  if (!secret) readSoon(text, false);
  // Words that are already on the screen are only for screen readers, so nobody sees them twice.
  const here = letters(main.textContent!);
  status.classList.toggle("unseen", secret || text.split(/(?<=[.!?]) /).every((sentence) => here.includes(letters(sentence))));
  // A change after the screen has settled is read out by VoiceOver and TalkBack.
  setTimeout(() => (status.textContent = text), 150);
}
const voiceFailed = () => announce("The voice did not work. The words are on the screen.");
let voiceUsed = false;
/** From a "Hear" button. With a screen reader, that voice says it instead of ours. */
export const talk = (text: string, secret = false) => {
  if (reader.checked) return announce(text, secret);
  clearTimeout(timer);
  toRead = "";
  voiceUsed = true;
  speak(text, voiceFailed);
};

/** Said without a press, but only for somebody who already chose our voice, so that it never talks over a screen reader. */
export const talkUnasked = (text: string) => { if (voiceUsed && !reader.checked && !aloud.checked) speak(text, voiceFailed); };

let screenNumber = 0;
/** Shows a screen and moves focus to its heading. Returns a check for "still on this screen?". */
export function show(title: string, ...children: Child[]) {
  hush();
  flatLine(false);
  status.textContent = "";
  footer.hidden = true;
  const mine = ++screenNumber;
  const heading = el("h1", { tabIndex: -1 }, title);
  main.replaceChildren(heading, ...children);
  document.title = `${title} - VOW`;
  heading.focus();
  heard = null;
  readScreen();
  return () => mine === screenNumber;
}

export const why = (error: unknown) => {
  const e = error as Error;
  if (e.name === "NotAllowedError") return "The finger or face check was cancelled. Nothing was approved.";
  const text = e.message || "Something went wrong. Nothing was approved.";
  return /[.?!]$/.test(text) ? text : `${text}.`;
};
