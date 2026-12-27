//! Checks that the owner's phone approved exactly this call, on our site, while unlocked.
use crate::types::{Key, No, Passkey, Setup};
use soroban_sdk::{crypto::Hash, Bytes, BytesN, Env};

const USER_PRESENT_AND_VERIFIED: u8 = 0b101;

/// base64url without padding, as browsers write the challenge.
pub fn base64url(input: &[u8; 32]) -> [u8; 43] {
    const TABLE: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
    let mut out = [0u8; 43];
    let (mut bits, mut count, mut at) = (0u32, 0u32, 0usize);
    for byte in input {
        bits = (bits << 8) | u32::from(*byte);
        count += 8;
        while count >= 6 {
            count -= 6;
            out[at] = TABLE[((bits >> count) & 63) as usize];
            at += 1;
        }
    }
    out[at] = TABLE[((bits << (6 - count)) & 63) as usize];
    out
}

fn starts_with(text: &Bytes, start: &Bytes) -> bool {
    text.len() >= start.len() && text.slice(0..start.len()) == *start
}

pub fn check(e: &Env, payload: &Hash<32>, answer: &Passkey) -> Result<(), No> {
    let store = e.storage().instance();
    let owner: BytesN<65> = store.get(&Key::Owner).ok_or(No::NotSetUp)?;
    let setup: Setup = store.get(&Key::Setup).ok_or(No::NotSetUp)?;

    let auth = &answer.authenticator_data;
    if auth.len() < 37 {
        return Err(No::BadPasskeyAnswer);
    }
    if auth.slice(0..32) != Bytes::from(setup.site) {
        return Err(No::WrongSite);
    }
    if auth.get_unchecked(32) & USER_PRESENT_AND_VERIFIED != USER_PRESENT_AND_VERIFIED {
        return Err(No::BadPasskeyAnswer);
    }

    // WebAuthn fixes the order of these three fields, so a prefix check is exact.
    let mut want = Bytes::from_slice(e, b"{\"type\":\"webauthn.get\",\"challenge\":\"");
    want.extend_from_slice(&base64url(&payload.to_array()));
    want.extend_from_slice(b"\",\"origin\":\"");
    if !starts_with(&answer.client_data, &want) {
        return Err(No::BadPasskeyAnswer);
    }
    want.append(&setup.origin);
    want.push_back(b'"');
    if !starts_with(&answer.client_data, &want) {
        return Err(No::WrongSite);
    }
    // Our page inside somebody else's page.
    want.extend_from_slice(b",\"crossOrigin\":true");
    if starts_with(&answer.client_data, &want) {
        return Err(No::WrongSite);
    }

    let mut signed = auth.clone();
    signed.append(&e.crypto().sha256(&answer.client_data).into());
    // Stops the transaction if the signature is wrong or has a high S value.
    e.crypto()
        .secp256r1_verify(&owner, &e.crypto().sha256(&signed), &answer.signature);
    Ok(())
}
