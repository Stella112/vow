// "See how": turns Stellar's own record of a transaction into plain steps, in the order they happened.
// Nothing here knows how the story should end. A step that is not in the record is not told.
import { StrKey, scValToNative, type xdr } from "@stellar/stellar-sdk";
import config from "../../../shared/config.json" with { type: "json" };
import { amount } from "./words.ts";

export interface Moment { what: "done" | "failed" | "undone"; text: string }
/** `events`: the diagnostic events of one transaction. */
export interface Replay { moments: Moment[]; /** Dollars that went to the thief. */ stolen: bigint; /** The wallet contract's own error, if it refused. */ refused?: number }

interface Call { at: string; f: string; args: unknown[] }
const REASONS: Record<number, string> = {
  704: "The ending is not the one that was approved",
  719: "More left than was approved",
  707: "An app changed its code",
};

export function replay(events: xdr.DiagnosticEvent[], who: string, ok: boolean, places: Record<"coin" | "savings" | "scamShop" | "thief", string> = config): Replay {
  const moments: Moment[] = [];
  const open: Call[] = [];
  let [stolen, moved] = [0n, false];
  let first: bigint | undefined;
  const say = (what: Moment["what"], text: string) => moments.push({ what, text });
  for (const { event } of events) {
    const { topics, data } = event.body.value;
    const [kind, a, b] = topics.map((t) => scValToNative(t) as unknown);
    const value = scValToNative(data) as unknown;
    if (kind === "fn_call") {
      open.push({ at: idOf(a), f: String(b), args: Array.isArray(value) ? value : [value] });
    } else if (kind === "fn_return") {
      // A call that failed inside another one has no return, so it is still on the pile.
      let call = open.pop();
      while (call && call.f !== a) call = open.pop();
      if (a === "__check_auth") say("done", "VOW checked the approval: the right key, the right website, this exact ending.");
      if (a === "look" && call?.at === places.savings && call.args[1] === who) {
        const saved = kept(value);
        if (!moved) say("done", `VOW wrote down the savings before the payment: ${amount(first = saved)} dollars.`);
        else say(saved < (first ?? saved) ? "failed" : "done", `VOW looked at the savings again: ${amount(saved)} dollars.`);
      }
    } else if (kind === "transfer" && idOf(event.contractId?.toBytes()) === places.coin && typeof value === "bigint") {
      moved = true;
      if (b === places.thief) stolen += value;
      if (a === who && b === places.scamShop) say("done", `The shop took its price: ${amount(value)} dollars.`);
      else if (a === places.savings && b === places.thief) say("done", `Hidden step: the shop sent ${amount(value)} dollars of the savings to the thief.`);
      else say("done", `${amount(value)} dollars moved to somebody else.`);
    }
  }
  const refused = events.map(({ event }) => refusal(event.body.value.topics)).find(Boolean);
  if (!ok && refused) say("failed", `${REASONS[refused] ?? "The wallet contract refused it"}. The wallet contract stopped with error ${refused}.`);
  if (moved || refused) {
    if (ok) say("failed", "Nobody compared this with what was promised. Stellar kept it all.");
    else say("undone", "Stellar undid every step. All the money is back where it was.");
  }
  return { moments, stolen: ok ? stolen : 0n, refused: ok ? undefined : refused };
}

const idOf = (raw: unknown) => (raw instanceof Uint8Array ? StrKey.encodeContract(raw) : "");
function kept(position: unknown): bigint {
  const keep = (position as { keep: Map<number, bigint> | Record<number, bigint> }).keep;
  return BigInt((keep instanceof Map ? keep.get(0) : keep[0]) ?? 0);
}
/** The number of an error that the wallet contract itself gave. */
function refusal(topics: readonly xdr.ScVal[]): number | undefined {
  const [kind, error] = topics;
  if (!error || error.type !== "scvError" || error.value.type !== "sceContract" || scValToNative(kind!) !== "error") return undefined;
  const code = Number(error.value.value);
  return code >= 700 && code < 800 ? code : undefined;
}

// ----- what it means -----

interface Dollars { inHand: bigint; saved: bigint }
export interface Side {
  before: Dollars; after: Dollars;
  /** Did Stellar keep the transaction? */
  ok: boolean;
  hash: string;
  story: Replay;
}

/** Worked out from the balances and from Stellar's answer. If it does not go as planned, it says that. */
export function verdict({ before, after, ok, story }: Side): { good: boolean; text: string } {
  const all = (d: Dollars) => d.inHand + d.saved;
  if (!ok && all(after) >= all(before) && after.saved >= before.saved) {
    // Only the wallet's own refusal counts as "stopped". Any payment can also fail by accident.
    return story.refused ? { good: true, text: "Stopped. Your money is safe." } : { good: false, text: "The payment failed for another reason. The money is still there." };
  }
  if (ok && after.saved < before.saved) return { good: false, text: story.stolen > 0n ? `Robbed. The thief has your ${amount(story.stolen)} dollars.` : "Robbed. The savings are gone." };
  return { good: false, text: ok ? "The payment went through." : "The payment failed, but the money changed." };
}
