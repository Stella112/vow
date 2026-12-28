//! Two of three helpers beside the unchanged wallet contract. The helpers' phones are SIMULATED.
#[allow(dead_code)]
#[path = "../../../wallet/tests/it/world.rs"]
mod world;

use soroban_sdk::{
    auth::{Context, CustomAccountInterface},
    contract, contractimpl,
    crypto::Hash,
    testutils::Address as _,
    vec,
    xdr::{self, ScVal},
    Address, BytesN, Env, IntoVal, TryFromVal, Val, Vec,
};
use vow_family::{Family, Nope};
use vow_wallet::{Change, NewName};
use world::{key, place_at, public, World, RECOVERY_WAIT, U};

/// SIMULATED phone of a helper. It says yes only when its signature is `true`.
#[contract]
struct Phone;

#[contractimpl]
impl CustomAccountInterface for Phone {
    type Signature = bool;
    type Error = Nope;
    fn __check_auth(_e: Env, _p: Hash<32>, yes: bool, _c: Vec<Context>) -> Result<(), Nope> {
        yes.then_some(()).ok_or(Nope::Stranger)
    }
}

struct Home {
    w: World,
    /// Three helpers and a stranger.
    phones: [Address; 4],
    lost: BytesN<65>,
    new: BytesN<65>,
    nonce: std::cell::Cell<i64>,
}

impl Home {
    fn new() -> Home {
        let w = World::new();
        let e = &w.e;
        let phones = [(); 4].map(|_| e.register(Phone, ()));
        let helpers = vec![e, phones[0].clone(), phones[1].clone(), phones[2].clone()];
        place_at(e, &w.recovery, "family", Family, (helpers,));
        Home {
            lost: public(e, &w.key),
            new: public(e, &key(9)),
            phones,
            nonce: std::cell::Cell::new(500),
            w,
        }
    }

    /// Everybody in `who` comes along, and `true` means that this phone really signed.
    fn sign(&self, f: &str, args: Vec<Val>, who: &[(usize, bool)]) {
        let e = &self.w.e;
        let nonce = self.nonce.replace(self.nonce.get() + 1);
        let mut who: std::vec::Vec<(xdr::ScAddress, bool)> = who
            .iter()
            .map(|(i, yes)| (self.phones[*i].clone().into(), *yes))
            .collect();
        who.sort();
        let delegates: std::vec::Vec<_> = who
            .into_iter()
            .map(|(address, yes)| xdr::SorobanDelegateSignature {
                address,
                signature: ScVal::Bool(yes),
                nested_delegates: Default::default(),
            })
            .collect();
        let args: std::vec::Vec<ScVal> = args
            .iter()
            .map(|v| ScVal::try_from_val(e, &v).unwrap())
            .collect();
        e.set_auths(&[xdr::SorobanAuthorizationEntry {
            credentials: xdr::SorobanCredentials::AddressWithDelegates(
                xdr::SorobanAddressCredentialsWithDelegates {
                    address_credentials: xdr::SorobanAddressCredentials {
                        address: self.w.recovery.clone().into(),
                        nonce,
                        signature_expiration_ledger: e.ledger().sequence() + 50,
                        signature: ScVal::Void,
                    },
                    delegates: delegates.try_into().unwrap(),
                },
            ),
            root_invocation: xdr::SorobanAuthorizedInvocation {
                function: xdr::SorobanAuthorizedFunction::ContractFn(xdr::InvokeContractArgs {
                    contract_address: self.w.wallet.clone().into(),
                    function_name: f.try_into().unwrap(),
                    args: args.try_into().unwrap(),
                }),
                sub_invocations: Default::default(),
            },
        }]);
    }

    fn ask(&self, who: &[(usize, bool)]) -> bool {
        let e = &self.w.e;
        let args = vec![e, self.lost.into_val(e), self.new.into_val(e)];
        self.sign("ask_recovery", args, who);
        let done = self.w.client().try_ask_recovery(&self.lost, &self.new);
        e.set_auths(&[]);
        done.is_ok()
    }
}

#[test]
fn any_two_of_the_three_may_ask() {
    for two in [[0, 1], [0, 2], [1, 2]] {
        assert!(Home::new().ask(&[(two[0], true), (two[1], true)]));
    }
    assert!(Home::new().ask(&[(0, true), (1, true), (2, true)]));
}

#[test]
fn fewer_than_two_are_refused() {
    let h = Home::new();
    assert!(!h.ask(&[]));
    for one in 0..3 {
        assert!(!h.ask(&[(one, true)]));
    }
}

#[test]
fn a_helper_who_did_not_really_sign_is_refused() {
    let h = Home::new();
    assert!(!h.ask(&[(0, true), (1, false)]));
    assert!(!h.ask(&[(0, false), (1, false)]));
    // Not even beside two who did.
    assert!(!h.ask(&[(0, true), (1, true), (2, false)]));
}

#[test]
fn a_stranger_is_refused() {
    let h = Home::new();
    assert!(!h.ask(&[(3, true)]));
    assert!(!h.ask(&[(0, true), (3, true)]));
    assert!(!h.ask(&[(0, true), (1, true), (3, true)]));
}

/// Stellar itself does not accept an approval that names the same signer twice.
#[test]
#[should_panic]
fn the_same_helper_twice_is_refused() {
    let h = Home::new();
    if h.ask(&[(0, true), (0, true)]) {
        return;
    }
    panic!("refused");
}

/// The wait and the old phone's veto are the wallet's, and they still hold.
#[test]
fn the_wallet_still_waits_and_the_old_phone_can_stop_it() {
    let h = Home::new();
    let w = &h.w;
    assert!(h.ask(&[(0, true), (2, true)]));
    assert!(w.client().try_finish_recovery().is_err());

    // The old phone stops it.
    w.e.set_auths(&[w.approve("stop_recovery", Vec::new(&w.e), world::Lie::None)]);
    w.client().stop_recovery();
    w.e.set_auths(&[]);
    w.later(RECOVERY_WAIT + 1);
    assert!(w.client().try_finish_recovery().is_err());

    // They ask again, nobody stops it, and the new phone owns the wallet.
    assert!(h.ask(&[(0, true), (2, true)]));
    w.later(RECOVERY_WAIT + 1);
    w.client().finish_recovery();
    let steps = vec![&w.e, w.buy(50 * U)];
    let end = w.end(Some(950 * U - 500 * U), &[(&w.shop, 50 * U)]);
    assert!(w.run(&steps, &end).is_err(), "the old phone still pays");
}

/// Two helpers together can ask for a new key, and for nothing else.
#[test]
fn helpers_can_do_nothing_else() {
    let h = Home::new();
    let (w, e) = (&h.w, &h.w.e);
    let all = [(0, true), (1, true), (2, true)];
    let was = w.see();

    let step = w.send(&w.usd, &h.phones[0], U);
    let (steps, end) = (vec![e, step], w.end(Some(0), &[]));
    let args = vec![e, steps.into_val(e), end.into_val(e)];
    h.sign("run", args, &all);
    assert!(w.client().try_run(&steps, &end).is_err());

    let who = h.phones[0].clone();
    let name = soroban_sdk::String::from_str(e, "Ada B");
    let change = Change::AddName(NewName { who, name });
    h.sign("propose", vec![e, change.into_val(e)], &all);
    assert!(w.client().try_propose(&change).is_err());

    h.sign("stop_recovery", Vec::new(e), &all);
    assert!(w.client().try_stop_recovery().is_err());
    assert_eq!(w.see(), was);
}

/// The contract's own rule, asked directly: another function is refused for that reason.
/// Here there is no real approval to read helpers from, so the counting itself is tested above.
#[test]
fn only_ask_recovery_is_ever_approved() {
    let h = Home::new();
    let e = &h.w.e;
    let ask = |functions: &[&str]| {
        let mut calls = Vec::new(e);
        for f in functions {
            calls.push_back(Context::Contract(soroban_sdk::auth::ContractContext {
                contract: h.w.wallet.clone(),
                fn_name: soroban_sdk::Symbol::new(e, f),
                args: Vec::new(e),
            }));
        }
        let payload = BytesN::from_array(e, &[1; 32]);
        e.try_invoke_contract_check_auth::<Nope>(&h.w.recovery, &payload, ().into_val(e), &calls)
    };
    for other in ["transfer", "run", "stop_recovery", "finish_recovery"] {
        assert_eq!(ask(&[other]), Err(Ok(Nope::OnlyRecovery)), "{other}");
        assert_eq!(
            ask(&["ask_recovery", other]),
            Err(Ok(Nope::OnlyRecovery)),
            "{other}"
        );
    }
    // Past that rule it needs helpers, and here are none.
    assert!(matches!(ask(&["ask_recovery"]), Err(Err(_))));
}

#[test]
fn three_different_helpers_or_none() {
    let e = Env::default();
    let new = || Address::generate(&e);
    let (a, b, c) = (new(), new(), new());
    let at = new();
    for bad in [
        vec![&e, a.clone(), b.clone()],
        vec![&e, a.clone(), b.clone(), b.clone()],
        vec![&e, a.clone(), b.clone(), a.clone()],
        vec![&e, a.clone(), b.clone(), at.clone()],
        vec![&e, a.clone(), b.clone(), c.clone(), new()],
        Vec::new(&e),
    ] {
        let made = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| {
            e.register_at(&at, Family, (bad.clone(),));
        }));
        assert!(made.is_err());
    }
    e.register_at(&at, Family, (vec![&e, a, b, c],));
}
