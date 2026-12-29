// Shows what happened inside a payment: the receipt, and the steps as an ordered list.
import { record } from "./chain.ts";
import { replay, RULES, type Replay } from "./replay.ts";
import { announce, button, el, talk } from "./ui.ts";
import type { xdr } from "@stellar/stellar-sdk";

const NONE = "Stellar did not return the steps.";
export const tell = ({ moments }: Replay) => moments.map((m) => m.text).join(" ") || NONE;

export const stepList = ({ moments }: Replay) => (moments.length
  ? el("ol", { className: "steps" }, ...moments.map((m) => el("li", { className: m.what }, el("span", {}, m.text), ...(m.where ? [el("small", {}, m.where)] : []))))
  : el("p", {}, NONE));

/** The button under a stopped payment. `events`: what the practice run gave, if nothing was sent.
 * `reason`: the check that failed in the practice run, for when Stellar does not return the steps. */
export function seeHow(wallet: string, { hash, events, reason }: { hash?: string; events?: xdr.DiagnosticEvent[]; reason?: number }) {
  const place = el("div");
  const how = button("See how it was stopped", async () => {
    how.disabled = true;
    how.textContent = "Asking Stellar for the steps.";
    announce("Asking Stellar for the steps.");
    const found = hash ? await record(hash) : { ok: false, events: events ?? [] };
    if (!place.isConnected) return;
    const story = replay(found?.events ?? [], wallet, found?.ok ?? false);
    const rule = story.moments.length || !reason ? "" : ` In the practice run, this rule stopped it: ${RULES[reason]}.`;
    const heading = el("h2", { tabIndex: -1 }, "How it was stopped");
    place.replaceChildren(heading, stepList(story), ...(rule ? [el("p", {}, rule.trim())] : []),
      el("p", { className: "note" }, hash ? "These steps come from Stellar's own record of this payment." : "These steps come from the practice run on Stellar's server. Nothing was sent."),
      button("Hear the steps", () => talk(tell(story) + rule)));
    heading.focus();
  });
  place.append(how);
  return place;
}

/** What was approved next to what happened. All of it comes from Stellar's record of this one payment. */
export function receipt(wallet: string, found: { ok: boolean; events: xdr.DiagnosticEvent[] } | null, names: Map<string, string>) {
  const rows = found ? replay(found.events, wallet, found.ok, undefined, names).receipt : [];
  if (!found || !rows.length) return el("p", { className: "note" }, "The receipt could not be read from Stellar. Open the Stellar record to see this payment.");
  const right = found.ok ? "What happened" : "What happened, before Stellar undid it";
  const source = found.ok ? "The right side is what your wallet contract read on Stellar in this payment."
    : "A refused payment leaves no record inside your wallet contract. This receipt is built from the failed transaction on Stellar. All of it was undone.";
  const text = `${rows.map((r) => `You approved: ${r.approved}. ${right}: ${r.broken ? "Not kept. " : ""}${r.happened}.`).join(" ").replaceAll("..", ".")} ${source}`;
  return el("section", { className: "card" }, el("h2", {}, "Receipt"),
    el("table", { className: "receipt" },
      el("thead", {}, el("tr", {}, el("th", { scope: "col" }, "What you approved"), el("th", { scope: "col" }, right))),
      el("tbody", {}, ...rows.map((r) => el("tr", { className: r.broken ? "broken" : "" }, el("th", { scope: "row" }, r.approved), el("td", {}, r.broken ? `Not kept. ${r.happened}` : r.happened))))),
    el("p", { className: "note" }, source),
    button("Hear the receipt", () => talk(text)));
}
