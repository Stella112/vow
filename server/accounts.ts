// Stellar takes one waiting transaction per account. So eight throwaway accounts pay fees in turn,
// or two customers in the same five seconds would push each other out.
import { Keypair } from "@stellar/stellar-sdk";

const HOW_MANY = 8;

export async function feeAccount(secret: string, turn: number): Promise<Keypair> {
  const seed = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`VOW fee account ${turn % HOW_MANY} ${secret}`));
  return Keypair.fromRawEd25519Seed(new Uint8Array(seed));
}

export const allFeeAccounts = (secret: string) => Promise.all(Array.from({ length: HOW_MANY }, (_, i) => feeAccount(secret, i)));
