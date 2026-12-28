// Links that people send to each other, and the screen they all share.
import { announce, button, el, show, talk } from "./ui.ts";

export const page = (hash: string) => `${location.origin}/#${hash}`;
export const urlSafe = (b64: string) => b64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
/** The other way: ordinary base64 again, with its padding. */
export const standard = (safe: string) => safe.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(safe.length / 4) * 4, "=");
export const bytes = (b64: string) => Uint8Array.from(atob(standard(b64)), (c) => c.charCodeAt(0));

/** A link to send to somebody, with a button that copies it. */
export function linkToSend(label: string, link: string, id: string) {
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

export function say(title: string, text: string, ...more: Node[]) {
  const here = show(title, el("p", {}, text), button("Hear this", () => talk(text)), ...more);
  announce(text);
  return here;
}
