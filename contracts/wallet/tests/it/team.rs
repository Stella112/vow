//! A wallet that two people share. Both approve what can cost something. Either one can stop.
use crate::changes::{named, stop_recovery};
use crate::passkey::{ask, context};
use crate::world::*;
use soroban_sdk::{testutils::Address as _, vec, Address, BytesN, Vec};
use vow_wallet::*;

const HALF: [Lie; 7] = [
    Lie::PartnerMissing,
    Lie::OwnerMissing,
    Lie::OwnerTwice,
    Lie::OwnerAsPartner,
    Lie::PartnerOtherPayload,
    Lie::WrongOrder,
    Lie::OneTooMany,
];

fn pay_ada(w: &World) -> (Vec<Step>, End) {
    let steps = vec![&w.e, w.send(&w.usd, &w.ada, 50 * U)];
    (steps, w.end(Some(0), &[(&w.ada, 50 * U)]))
}

fn lost(w: &World, lost: &BytesN<65>, new: &BytesN<65>) -> Result<(), No> {
    w.e.mock_all_auths();
    let result = w.client().try_ask_recovery(lost, new);
    w.e.set_auths(&[]);
    result.map(|_| ()).map_err(|why| why.unwrap())
}

#[test]
fn two_owners_pay_together() {
    let w = World::shared();
    let (steps, end) = pay_ada(&w);
    assert_eq!(w.run(&steps, &end), Ok(()));
    assert_eq!(w.see().ada, 50 * U);
}

#[test]
fn one_owner_alone_moves_no_money() {
    let w = World::shared();
    let was = w.see();
    for lie in HALF {
        let (steps, end) = pay_ada(&w);
        let yes = w.yes(&steps, &end, lie);
        assert_eq!(w.run_with(&yes, &steps, &end), Err(None));
        assert_eq!(w.see(), was);
    }
}

#[test]
fn shared_answers_are_refused_for_the_right_reason() {
    let w = World::shared();
    for f in ["run", "propose"] {
        let call = vec![&w.e, context(&w, &w.wallet, f)];
        assert_eq!(ask(&w, Lie::None, &call), Ok(()));
        for (lie, why) in [
            (Lie::PartnerMissing, Some(No::NeedBoth)),
            (Lie::OwnerMissing, Some(No::NeedBoth)),
            (Lie::OwnerTwice, Some(No::NeedBoth)),
            (Lie::WrongOrder, Some(No::NeedBoth)),
            (Lie::OneTooMany, Some(No::NeedBoth)),
            (Lie::PartnerOtherPayload, Some(No::BadPasskeyAnswer)),
            (Lie::NotUnlocked, Some(No::BadPasskeyAnswer)),
            (Lie::WrongSite, Some(No::WrongSite)),
            (Lie::OwnerAsPartner, None),
            (Lie::WrongKey, None),
        ] {
            assert_eq!(ask(&w, lie, &call), Err(why));
        }
    }
}

/// A stolen phone must be stopped at once, without waiting for the other person.
#[test]
fn either_owner_alone_can_stop_but_nobody_else() {
    let w = World::shared();
    for f in ["cancel", "stop_recovery"] {
        let call = vec![&w.e, context(&w, &w.wallet, f)];
        assert_eq!(ask(&w, Lie::PartnerMissing, &call), Ok(()));
        assert_eq!(ask(&w, Lie::OwnerMissing, &call), Ok(()));
        assert_eq!(ask(&w, Lie::None, &call), Err(Some(No::NeedBoth)));
    }
    // A stranger who says "I am the partner".
    let mut w = World::shared();
    w.partner = Some(key(99));
    let call = vec![&w.e, context(&w, &w.wallet, "stop_recovery")];
    assert_eq!(ask(&w, Lie::OwnerMissing, &call), Err(None));
}

#[test]
fn a_change_needs_both_and_one_cancels_it() {
    let w = World::shared();
    let change = named(&w, &w.thief, "Mum");
    let args = vec![&w.e, w.v(change.clone())];
    for lie in HALF {
        w.e.set_auths(&[w.approve("propose", args.clone(), lie)]);
        assert!(w.client().try_propose(&change).is_err());
    }
    w.e.set_auths(&[]);
    let id = w.propose(&change).unwrap();
    w.e.set_auths(&[w.approve("cancel", vec![&w.e, w.v(id)], Lie::OwnerMissing)]);
    w.client().cancel(&id);
    w.e.set_auths(&[]);
    assert_eq!(w.client().changes().len(), 0);
}

#[test]
fn a_lost_phone_replaces_only_that_key() {
    let mut w = World::shared();
    let (mine, theirs) = (public(&w.e, &key(7)), public(&w.e, &key(17)));
    let new = key(21);
    assert_eq!(lost(&w, &theirs, &public(&w.e, &new)), Ok(()));
    w.later(RECOVERY_WAIT);
    w.client().finish_recovery();
    assert_eq!(w.client().owners(), vec![&w.e, mine, public(&w.e, &new)]);
    // The lost phone is out, the new one is in, and one alone is still not enough.
    let was = w.see();
    let (steps, end) = pay_ada(&w);
    assert_eq!(w.run(&steps, &end), Err(None));
    w.partner = Some(new);
    for lie in HALF {
        let yes = w.yes(&steps, &end, lie);
        assert_eq!(w.run_with(&yes, &steps, &end), Err(None));
    }
    assert_eq!(w.see(), was);
    assert_eq!(w.run(&steps, &end), Ok(()));
}

#[test]
fn the_first_owner_can_lose_a_phone_too() {
    let mut w = World::shared();
    let (mine, new) = (public(&w.e, &key(7)), key(21));
    assert_eq!(lost(&w, &mine, &public(&w.e, &new)), Ok(()));
    w.later(RECOVERY_WAIT);
    w.client().finish_recovery();
    w.key = new;
    let (steps, end) = pay_ada(&w);
    assert_eq!(w.run(&steps, &end), Ok(()));
}

/// Otherwise one person could end up holding both keys.
#[test]
fn recovery_never_leaves_one_key_for_both() {
    let w = World::shared();
    let (mine, theirs) = (public(&w.e, &key(7)), public(&w.e, &key(17)));
    let (new, stranger) = (public(&w.e, &key(21)), public(&w.e, &key(50)));
    assert_eq!(lost(&w, &theirs, &mine), Err(No::BadChange));
    assert_eq!(lost(&w, &mine, &theirs), Err(No::BadChange));
    assert_eq!(lost(&w, &stranger, &new), Err(No::BadChange));
    assert!(w.client().recovery().is_none());
    // Either owner stops a new key, also the one whose key it would replace.
    for lie in [Lie::PartnerMissing, Lie::OwnerMissing] {
        assert_eq!(lost(&w, &theirs, &new), Ok(()));
        w.e.set_auths(&[w.approve("stop_recovery", vec![&w.e], lie)]);
        w.client().stop_recovery();
        w.e.set_auths(&[]);
        assert!(w.client().recovery().is_none());
    }
    assert!(!stop_recovery(&w));
}

#[test]
fn a_wallet_is_never_made_with_one_key_twice() {
    let w = World::new();
    let make = |partner: BytesN<65>| {
        let args = (
            public(&w.e, &w.key),
            Some(partner),
            w.setup(),
            Vec::<NewApp>::new(&w.e),
            Vec::<NewName>::new(&w.e),
        );
        std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| {
            place_at(&w.e, &Address::generate(&w.e), "wallet", Wallet, args)
        }))
        .is_ok()
    };
    assert!(make(public(&w.e, &key(17))));
    assert!(!make(public(&w.e, &w.key)));
    assert!(!make(BytesN::from_array(&w.e, &[0; 65])));
}

#[test]
fn a_wallet_with_one_owner_has_no_partner() {
    let w = World::new();
    assert_eq!(w.client().owners(), vec![&w.e, public(&w.e, &w.key)]);
}
