// The price check beside a swap: a second step under the same approval. If the swap promises much less
// than Reflector and Chainlink say it is worth, the check fails, and Stellar undoes the swap too.
import { StrKey, scValToNative, type xdr } from "@stellar/stellar-sdk";
import config from "../../../shared/config.json" with { type: "json" };
import type { Ending } from "../../kit/ending.ts";

export const isSwap = (step: { to: string; f: string }) => step.f === "swap" && [config.swap, config.badSwap].includes(step.to);

/** Its two numbers are worked out from the ending itself. So it never checks another promise than the
 * one the owner hears and approves. `had`: the lumens in the wallet before the swap. */
export function checkStep(end: Ending, had: bigint) {
  const of = (coin: string) => end.coins.find(([c]) => c === coin)?.[1];
  const [out, back] = [of(config.coin), of(config.lumens)];
  if (!out || !back) throw new Error("This is not the ending of a swap.");
  return { to: config.fairPrice, f: "check", args: [{ i128: String(out.most_out) }, { i128: String(back.least - had) }] };
}

/** The check's own refusal: 801, 802 or 803. The number counts only if it comes from that very contract. */
export function unfair(events: xdr.DiagnosticEvent[]): number | undefined {
  for (const { event } of events) {
    const { topics } = event.body.value;
    if (topics[0]?.type !== "scvSymbol" || scValToNative(topics[0]) !== "error" || !event.contractId || StrKey.encodeContract(event.contractId.toBytes()) !== config.fairPrice) continue;
    const error = topics[1];
    if (error?.type !== "scvError" || error.value.type !== "sceContract") continue;
    const code = Number(error.value.value);
    if (code >= 801 && code <= 803) return code;
  }
  return undefined;
}
