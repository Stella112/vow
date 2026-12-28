// The approval of one call on a wallet, as Stellar and the wallet contract want it. It holds no key.
import { Address, buildAuthorizationEntryPreimage, nativeToScVal, xdr, type rpc } from "@stellar/stellar-sdk";
import config from "./config.json" with { type: "json" };

/** What a passkey gives back. */
export interface Answer {
  authenticator_data: Uint8Array;
  client_data: Uint8Array;
  signature: Uint8Array;
}

/** A request that one owner of a shared wallet has approved, on its way to the other. */
export interface Half {
  f: "run" | "propose";
  args: string[];
  nonce: string;
  until: number;
  /** The first approval, and what the transaction needs. */
  answer: string;
  data: string;
  /** True if the second owner approved first. */
  partner: boolean;
}

/** The 32 bytes that a passkey signs for this approval. */
export async function payloadOf(entry: xdr.SorobanAuthorizationEntry, until: number) {
  const preimage = buildAuthorizationEntryPreimage(entry, until, config.passphrase);
  return new Uint8Array(await crypto.subtle.digest("SHA-256", new Uint8Array(preimage.toXdr())));
}

/** An approval of exactly one call on the wallet, ready to be signed by the passkey. */
export async function approvable(wallet: string, f: string, args: xdr.ScVal[], used: rpc.Api.SimulateTransactionSuccessResponse, first?: Half) {
  const draft = used.result!.auth[0]!;
  if (draft.credentials.type !== "sorobanCredentialsAddressV2" || draft.rootInvocation.subInvocations.length) throw new Error("Unexpected approval from Stellar");
  const { address: who } = draft.credentials.addressV2;
  // The second owner approves the very same thing as the first.
  const nonce = first ? BigInt(first.nonce) : draft.credentials.addressV2.nonce;
  if (Address.fromScAddress(who).toString() !== wallet) throw new Error("Unexpected approval from Stellar");
  const until = first?.until ?? used.latestLedger + 60;
  const approval = (signature: xdr.ScVal) => new xdr.SorobanAuthorizationEntry({
    credentials: xdr.SorobanCredentials.sorobanCredentialsAddressV2(new xdr.SorobanAddressCredentials({ address: who, nonce, signatureExpirationLedger: until, signature })),
    rootInvocation: new xdr.SorobanAuthorizedInvocation({
      function: xdr.SorobanAuthorizedFunction.sorobanAuthorizedFunctionTypeContractFn(new xdr.InvokeContractArgs({ contractAddress: who, functionName: f, args })),
      subInvocations: [],
    }),
  });
  const unsigned = approval(xdr.ScVal.scvVoid());
  const payload = await payloadOf(unsigned, until);
  const field: ["symbol", "bytes"] = ["symbol", "bytes"];
  const type = { authenticator_data: field, client_data: field, partner: ["symbol", "bool"] as ["symbol", "bool"], signature: field };
  const one = (answer: Answer, partner: boolean) => nativeToScVal({ ...answer, partner }, { type });
  const theirs = first && xdr.ScVal.fromXdr(first.answer, "base64");
  return {
    payload,
    unsigned: unsigned.toXdr("base64"),
    /** About five seconds a ledger, less some time to send it. */
    left: (until - used.latestLedger) * 5_000 - 20_000,
    sign: (answer: Answer, partner: boolean) => approval(xdr.ScVal.scvVec(theirs ? (partner ? [theirs, one(answer, partner)] : [one(answer, partner), theirs]) : [one(answer, partner)])),
    half: (answer: Answer, partner: boolean): Half => ({
      f: f as Half["f"], args: args.map((a) => a.toXdr("base64")), nonce: String(nonce), until, partner,
      answer: one(answer, partner).toXdr("base64"), data: used.transactionData.build().toXdr("base64"),
    }),
  };
}
