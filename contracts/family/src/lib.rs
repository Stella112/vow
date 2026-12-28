//! Three helpers for a lost phone, so that one dishonest helper alone can do nothing.
//! A wallet names this contract as its recovery address. It says yes to one thing only: asking a
//! wallet for a new key, and only when two of the three helpers signed that very request. The
//! wallet still waits its days, and the old phone can still stop it.
//!
//! The helpers sign through delegated authentication (protocol 27, CAP-71-01). It holds no money,
//! and nobody can change the helpers. Not audited.
#![no_std]
use soroban_sdk::{
    auth::{Context, CustomAccountInterface},
    contract, contracterror, contractimpl, contracttype,
    crypto::Hash,
    Address, Env, Symbol, Vec,
};

const HELPERS: u32 = 3;
const NEEDED: u32 = 2;

#[contracterror]
#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Nope {
    TooFew = 901,
    Stranger = 902,
    OnlyRecovery = 903,
    BadHelpers = 904,
}

#[contracttype]
enum Key {
    Helpers,
}

#[contract]
pub struct Family;

#[contractimpl]
impl Family {
    pub fn __constructor(e: Env, helpers: Vec<Address>) -> Result<(), Nope> {
        let me = e.current_contract_address();
        let twice = |i: u32, h: &Address| helpers.first_index_of(h) != Some(i);
        if helpers.len() != HELPERS
            || helpers.contains(&me)
            || (0..).zip(helpers.iter()).any(|(i, h)| twice(i, &h))
        {
            return Err(Nope::BadHelpers);
        }
        e.storage().instance().set(&Key::Helpers, &helpers);
        Ok(())
    }

    pub fn helpers(e: Env) -> Vec<Address> {
        e.storage().instance().get(&Key::Helpers).unwrap()
    }

    /// A wallet may need this contract years from now. Anybody may keep it alive.
    pub fn keep_alive(e: Env) {
        e.storage().instance().extend_ttl(30 * 17_280, 180 * 17_280);
    }
}

#[contractimpl]
impl CustomAccountInterface for Family {
    /// The contract itself has no key. Only its helpers sign.
    type Signature = ();
    type Error = Nope;

    fn __check_auth(
        e: Env,
        _payload: Hash<32>,
        _signature: (),
        calls: Vec<Context>,
    ) -> Result<(), Nope> {
        let only = Symbol::new(&e, "ask_recovery");
        for call in calls.iter() {
            match call {
                Context::Contract(call) if call.fn_name == only => {}
                _ => return Err(Nope::OnlyRecovery),
            }
        }
        // Stellar refuses the same signer twice. This contract does not rely on it.
        let known = Self::helpers(e.clone());
        let mut signed = Vec::new(&e);
        for helper in e.custom_account().get_delegated_signers().iter() {
            if !known.contains(&helper) || signed.contains(&helper) {
                return Err(Nope::Stranger);
            }
            // Fails here if this helper did not really sign this very request.
            e.custom_account().delegate_auth(&helper);
            signed.push_back(helper);
        }
        if signed.len() < NEEDED {
            return Err(Nope::TooFew);
        }
        Ok(())
    }
}
