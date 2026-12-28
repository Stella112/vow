// Stellar takes one waiting transaction per account. A second one can be answered with "accepted" too,
// and then it is dropped. So eight throwaway accounts pay fees, and each one is held until its
// transaction is in.
import { Keypair } from "@stellar/stellar-sdk";

export const HOW_MANY = 8;

/** `set`: two servers that run at the same time must not share accounts. The tests give each its own. */
export async function feeAccount(secret: string, n: number, set = ""): Promise<Keypair> {
  const seed = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`VOW fee account ${n}${set && ` of ${set}`} ${secret}`));
  return Keypair.fromRawEd25519Seed(new Uint8Array(seed));
}

export const allFeeAccounts = (secret: string, set = "") => Promise.all(Array.from({ length: HOW_MANY }, (_, i) => feeAccount(secret, i, set)));

/** Hands out the numbers of free accounts. If all are held, it waits a little, and then gives up. */
export function turns(many = HOW_MANY, first = 0, wait = 300, tries = 40) {
  const held = new Set<number>();
  return {
    async take(): Promise<number | undefined> {
      for (let i = 0; i < tries; i++) {
        for (let j = 0; j < many; j++) {
          const n = first++ % many;
          if (!held.has(n)) {
            held.add(n);
            return n;
          }
        }
        await new Promise((r) => setTimeout(r, wait));
      }
      return undefined;
    },
    free: (n: number) => void held.delete(n),
  };
}
