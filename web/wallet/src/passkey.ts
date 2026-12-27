// Everything about the phone's passkey. The contract checks all of this again.
const N = 0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551n;

const toBig = (b: Uint8Array) => BigInt(`0x${Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("") || "0"}`);
const from32 = (n: bigint) => Uint8Array.from(n.toString(16).padStart(64, "0").match(/../g)!, (h) => parseInt(h, 16));

/** Browsers give DER. Stellar needs r and s as 64 bytes, with the low one of the two possible s values. */
export function derToRaw(der: Uint8Array): Uint8Array {
  if (der[0] !== 0x30 || der[1] !== der.length - 2) throw new Error("Not a DER signature");
  let at = 2;
  const integer = () => {
    const length = der[at + 1];
    const end = at + 2 + (length ?? NaN);
    if (der[at] !== 2 || !length || !(end <= der.length)) throw new Error("Not a DER signature");
    const value = toBig(der.subarray(at + 2, end));
    at = end;
    if (value <= 0n || value >= N) throw new Error("Not a P-256 signature");
    return value;
  };
  const r = integer();
  const s = integer();
  if (at !== der.length) throw new Error("Not a DER signature");
  const raw = new Uint8Array(64);
  raw.set(from32(r));
  raw.set(from32(s > N / 2n ? N - s : s), 32);
  return raw;
}

/** The raw 65-byte key is the end of the 91-byte P-256 form that browsers return. */
export function rawKey(spki: Uint8Array): Uint8Array {
  const key = spki.slice(-65);
  if (spki.length !== 91 || key[0] !== 4) throw new Error("Not a P-256 key");
  return key;
}

const random = (n: number) => crypto.getRandomValues(new Uint8Array(n));

export async function createPasskey(): Promise<{ id: Uint8Array; key: Uint8Array }> {
  const made = (await navigator.credentials.create({
    publicKey: {
      rp: { name: "VOW (testnet)" },
      user: { id: random(16), name: "VOW test wallet", displayName: "VOW test wallet" },
      challenge: random(32),
      pubKeyCredParams: [{ type: "public-key", alg: -7 }],
      authenticatorSelection: { residentKey: "preferred", userVerification: "required" },
    },
  })) as PublicKeyCredential | null;
  const key = (made?.response as AuthenticatorAttestationResponse | undefined)?.getPublicKey();
  if (!made || !key) throw new Error("This browser did not give a usable passkey");
  return { id: new Uint8Array(made.rawId), key: rawKey(new Uint8Array(key)) };
}

export interface Answer {
  authenticator_data: Uint8Array;
  client_data: Uint8Array;
  signature: Uint8Array;
}

/** Asks for a finger or face over exactly this payload. */
export async function approve(id: Uint8Array<ArrayBuffer>, payload: Uint8Array<ArrayBuffer>): Promise<Answer> {
  const got = (await navigator.credentials.get({
    publicKey: { challenge: payload, allowCredentials: [{ type: "public-key", id }], userVerification: "required" },
  })) as PublicKeyCredential | null;
  if (!got) throw new Error("No answer from the passkey");
  const answer = got.response as AuthenticatorAssertionResponse;
  return {
    authenticator_data: new Uint8Array(answer.authenticatorData),
    client_data: new Uint8Array(answer.clientDataJSON),
    signature: derToRaw(new Uint8Array(answer.signature)),
  };
}
