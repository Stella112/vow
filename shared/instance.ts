// Reads what the wallet contract itself remembers.
import { Contract, scValToNative, type rpc, type xdr } from "@stellar/stellar-sdk";

export async function instance(server: rpc.Server, wallet: string): Promise<{ code: string; storage: [key: string[], val: xdr.ScVal][] }> {
  const { entries } = await server.getLedgerEntries(new Contract(wallet).getFootprint());
  const data = entries[0]?.val.value as xdr.ContractDataEntry | undefined;
  if (data?.val.type !== "scvContractInstance") throw new Error("The wallet could not be read");
  const { executable, storage } = data.val.value;
  const code = executable.type === "contractExecutableWasm" ? Array.from(executable.value.toBytes(), (b) => b.toString(16).padStart(2, "0")).join("") : "";
  return { code, storage: (storage ?? []).map(({ key, val }) => [scValToNative(key) as string[], val]) };
}

export const base64 = (b: Uint8Array) => btoa(String.fromCharCode(...b));

/** The passkeys that own the wallet now: one, or two in a shared wallet. */
export const ownersIn = (storage: [string[], xdr.ScVal][]): string[] =>
  ["Owner", "Partner"].flatMap((which) => storage.filter(([[kind]]) => kind === which).map(([, val]) => base64(scValToNative(val))));
