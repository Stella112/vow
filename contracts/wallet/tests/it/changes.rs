use crate::world::*;
use soroban_sdk::{testutils::Address as _, vec, Address, BytesN, String as Text};
use vow_wallet::*;

const APP_CODE: &[u8] = include_bytes!("../../fixtures/other_code.wasm");

pub fn named(w: &World, who: &Address, name: &str) -> Change {
    Change::AddName(NewName {
        who: who.clone(),
        name: Text::from_str(&w.e, name),
    })
}

pub fn stop_recovery(w: &World) -> bool {
    w.e.set_auths(&[w.approve("stop_recovery", vec![&w.e], Lie::None)]);
    let ok = w.client().try_stop_recovery().is_ok();
    w.e.set_auths(&[]);
    ok
}

pub fn ask_recovery(w: &World, key: &BytesN<65>) {
    w.e.mock_all_auths();
    w.client().ask_recovery(&public(&w.e, &w.key), key);
    w.e.set_auths(&[]);
}

#[test]
fn add_a_person_after_waiting() {
    let w = World::new();
    let bola = Address::generate(&w.e);
    let change = named(&w, &bola, "Bola");
    println!("{}", text(&w.client().say_change(&change)));
    let id = w.propose(&change).unwrap();
    assert_eq!(w.client().name(&bola), None);
    assert_eq!(w.client().try_apply(&id), Err(Ok(No::MustWait)));
    w.later(CHANGE_WAIT - 1);
    assert_eq!(w.client().try_apply(&id), Err(Ok(No::MustWait)));
    w.later(1);
    w.client().apply(&id);
    let said = text(&w.client().say(&w.end(None, &[(&bola, U)])));
    assert!(said.starts_with("Bola gets 1 dollars."));
    assert_eq!(w.client().try_apply(&id), Err(Ok(No::NothingWaiting)));
}

#[test]
fn app_added_without_waiting() {
    let w = World::new();
    let app = w.new_app(&w.fake, "Fake", &["transfer"], true, None);
    let id = w.propose(&Change::AddApp(app)).unwrap();
    let steps = vec![&w.e, w.send(&w.fake, &w.ada, U)];
    w.refused(&steps, &w.end(None, &[]), No::UnknownApp);
    assert_eq!(w.client().try_apply(&id), Err(Ok(No::MustWait)));
}

#[test]
fn a_stranger_cannot_propose_or_cancel() {
    let w = World::new();
    let change = named(&w, &w.thief, "Mum");
    assert!(w.client().try_propose(&change).is_err());
    let id = w.propose(&change).unwrap();
    assert!(w.client().try_cancel(&id).is_err());
    assert_eq!(w.client().changes().len(), 1);
}

#[test]
fn the_owner_cancels_a_change() {
    let w = World::new();
    let id = w.propose(&named(&w, &w.thief, "Mum")).unwrap();
    w.e.set_auths(&[w.approve("cancel", vec![&w.e, w.v(id)], Lie::None)]);
    w.client().cancel(&id);
    w.e.set_auths(&[]);
    w.later(CHANGE_WAIT);
    assert_eq!(w.client().try_apply(&id), Err(Ok(No::NothingWaiting)));
    assert_eq!(w.client().name(&w.thief), None);
}

#[test]
fn an_app_that_changes_while_waiting_is_refused() {
    let w = World::new();
    let at = w.e.register(Pool, ());
    let app = w.new_app(&at, "Waiting App", &["put"], false, None);
    let id = w.propose(&Change::AddApp(app)).unwrap();
    w.later(CHANGE_WAIT);
    w.e.register_at(&at, APP_CODE, ());
    assert_eq!(w.client().try_apply(&id), Err(Ok(No::CodeChanged)));
}

#[test]
fn a_removed_app_is_unknown_again() {
    let w = World::new();
    let id = w.propose(&Change::RemoveApp(w.shop.clone())).unwrap();
    let end = w.end(Some(499 * U), &[(&w.shop, U)]);
    assert_eq!(w.run(&vec![&w.e, w.buy(U)], &end), Ok(()));
    w.later(CHANGE_WAIT);
    w.client().apply(&id);
    let end = w.end(Some(498 * U), &[(&w.shop, U)]);
    w.refused(&vec![&w.e, w.buy(U)], &end, No::UnknownApp);
}

#[test]
fn two_addresses_never_share_a_name() {
    let w = World::new();
    for name in ["Ada", "ADA", "ada", "Dollars", "corner shop"] {
        assert_eq!(
            w.propose(&named(&w, &w.thief, name)),
            Err(Some(No::NameTaken))
        );
    }
    // Both were free when proposed. Only the first one gets the name.
    let other = Address::generate(&w.e);
    let first = w.propose(&named(&w, &other, "Bola")).unwrap();
    let second = w.propose(&named(&w, &w.thief, "bola")).unwrap();
    w.later(CHANGE_WAIT);
    w.client().apply(&first);
    assert_eq!(w.client().try_apply(&second), Err(Ok(No::NameTaken)));
}

#[test]
fn names_cannot_sound_like_amounts_or_sentences() {
    let w = World::new();
    for name in [
        "",
        " Ada",
        "Ada ",
        "A  B",
        "Ada 50",
        "Ada. You keep",
        "Ad\u{430}",
        "Somebody New",
        "SOMEBODY NEW friend",
        "abcdefghijklmnopqrstuvwxyzabcdefg",
    ] {
        assert_eq!(
            w.propose(&named(&w, &w.thief, name)),
            Err(Some(No::BadName)),
            "{name}"
        );
    }
}

#[test]
fn dangerous_apps_are_refused_at_the_door() {
    let w = World::new();
    let refuse = |app: NewApp, why: No| {
        assert_eq!(w.propose(&Change::AddApp(app)), Err(Some(why)));
    };
    refuse(
        w.new_app(&w.fake, "Fake", &["transfer", "approve"], true, None),
        No::NotAllowedThere,
    );
    refuse(
        w.new_app(&w.wallet, "Me", &["run"], false, None),
        No::BadChange,
    );
    refuse(
        w.new_app(&w.usd, "Again", &["burn"], true, None),
        No::BadChange,
    );
    refuse(w.new_app(&w.fake, "Fake", &[], true, None), No::BadChange);
    // A person is not an app.
    refuse(
        w.new_app(&Address::generate(&w.e), "Person", &["put"], false, None),
        No::UnknownApp,
    );
    // The website lies about decimals, so that 50 would be read as 500.
    let mut app = w.new_app(&w.fake, "Fake", &["transfer"], true, None);
    app.decimals = 6;
    refuse(app, No::BadChange);
    // A coin passed off as something else: its balance would not be protected.
    refuse(
        w.new_app(&w.fake, "Fake", &["transfer"], false, None),
        No::BadChange,
    );
    // A reader that cannot read.
    refuse(
        w.new_app(&w.fake, "Fake", &["transfer"], true, Some(&w.shop)),
        No::CannotRead,
    );
}

#[test]
fn recover_a_lost_phone() {
    let mut w = World::new();
    let steps = vec![&w.e, w.send(&w.usd, &w.ada, 50 * U)];
    let end = |w: &World| w.end(Some(0), &[(&w.ada, 50 * U)]);
    let new = key(21);
    // The thief holding the old phone is already waiting for a change.
    w.propose(&named(&w, &w.thief, "Mum")).unwrap();
    ask_recovery(&w, &public(&w.e, &new));
    assert_eq!(w.client().try_finish_recovery(), Err(Ok(No::MustWait)));
    w.later(RECOVERY_WAIT);
    w.client().finish_recovery();
    assert_eq!(w.client().changes().len(), 0);
    assert_eq!(w.run(&steps, &end(&w)), Err(None));
    w.key = new;
    assert_eq!(w.run(&steps, &end(&w)), Ok(()));
}

#[test]
fn recovery_stopped_by_the_old_key() {
    let w = World::new();
    ask_recovery(&w, &public(&w.e, &key(21)));
    assert!(stop_recovery(&w));
    w.later(RECOVERY_WAIT);
    assert_eq!(
        w.client().try_finish_recovery(),
        Err(Ok(No::NothingWaiting))
    );
    let steps = vec![&w.e, w.send(&w.usd, &w.ada, 50 * U)];
    assert_eq!(w.run(&steps, &w.end(Some(0), &[(&w.ada, 50 * U)])), Ok(()));
}

#[test]
fn a_stranger_cannot_start_or_stop_recovery() {
    let w = World::new();
    let new = public(&w.e, &key(21));
    assert!(w
        .client()
        .try_ask_recovery(&public(&w.e, &w.key), &new)
        .is_err());
    ask_recovery(&w, &new);
    assert!(w.client().try_stop_recovery().is_err());
    assert!(w.client().recovery().is_some());
}

/// A thief cannot ask late and be let in early by an older request.
#[test]
fn asking_again_starts_the_wait_again() {
    let w = World::new();
    ask_recovery(&w, &public(&w.e, &key(21)));
    w.later(RECOVERY_WAIT - 1);
    ask_recovery(&w, &public(&w.e, &key(22)));
    w.later(1);
    assert_eq!(w.client().try_finish_recovery(), Err(Ok(No::MustWait)));
}

#[test]
fn yes_given_before_the_rules_changed() {
    let mut w = World::new();
    let steps = vec![&w.e, w.send(&w.usd, &w.ada, 50 * U)];
    let end = |w: &World| w.end(Some(0), &[(&w.ada, 50 * U)]);
    // A name.
    let other = Address::generate(&w.e);
    let id = w.propose(&named(&w, &other, "Bola")).unwrap();
    w.later(CHANGE_WAIT);
    let old = end(&w);
    w.client().apply(&id);
    w.refused(&steps, &old, No::OldRules);
    // An app.
    let id = w.propose(&Change::RemoveApp(w.shop.clone())).unwrap();
    w.later(CHANGE_WAIT);
    let old = end(&w);
    w.client().apply(&id);
    w.refused(&steps, &old, No::OldRules);
    // The owner's key.
    let new = key(21);
    ask_recovery(&w, &public(&w.e, &new));
    w.later(RECOVERY_WAIT);
    let old = end(&w);
    w.client().finish_recovery();
    w.key = new;
    w.refused(&steps, &old, No::OldRules);
    assert_eq!(w.run(&steps, &end(&w)), Ok(()));
}
