use crate::world::*;
use soroban_sdk::{
    testutils::{storage::Instance as _, Ledger as _},
    vec,
};
use vow_wallet::*;

#[test]
fn pay_a_person() {
    let w = World::new();
    let steps = vec![&w.e, w.send(&w.usd, &w.ada, 50 * U)];
    let end = w.end(Some(450 * U), &[(&w.ada, 50 * U)]);
    assert_eq!(w.run(&steps, &end), Ok(()));
    let now = w.see();
    assert_eq!((now.usd, now.ada), (450 * U, 50 * U));
}

#[test]
fn pay_a_shop() {
    let w = World::new();
    let end = w.end(Some(488 * U), &[(&w.shop, 12 * U)]);
    assert_eq!(w.run(&vec![&w.e, w.buy(12 * U)], &end), Ok(()));
    let now = w.see();
    assert_eq!((now.usd, now.shop), (488 * U, 12 * U));
}

#[test]
fn put_money_in_savings() {
    let w = World::new();
    let mut end = w.end(Some(400 * U), &[]);
    end.lines.push_back(w.line(&w.savings, 0, false, 300 * U));
    assert_eq!(w.run(&vec![&w.e, w.deposit(100 * U)], &end), Ok(()));
    let now = w.see();
    assert_eq!((now.usd, now.saved), (400 * U, 300 * U));
}

#[test]
fn take_own_savings_out() {
    let w = World::new();
    let mut end = w.end(Some(700 * U), &[]);
    end.lines.push_back(w.line(&w.savings, 0, false, 0));
    let steps = vec![&w.e, w.withdraw(&w.wallet, 200 * U)];
    assert_eq!(w.run(&steps, &end), Ok(()));
    let now = w.see();
    assert_eq!((now.usd, now.saved), (700 * U, 0));
}

#[test]
fn borrow_on_purpose_up_to_the_limit() {
    let w = World::new();
    let mut end = w.end(Some(600 * U), &[]);
    end.lines.push_back(w.line(&w.savings, 0, true, 100 * U));
    let too_much = vec![&w.e, w.borrow(&w.wallet, 100 * U + 1)];
    w.refused(&too_much, &end, No::DifferentEnding);
    let steps = vec![&w.e, w.borrow(&w.wallet, 100 * U)];
    assert_eq!(w.run(&steps, &end), Ok(()));
}

/// "At least", not "exactly": a stranger cannot block a payment by sending a tiny coin.
#[test]
fn stranger_sends_a_tiny_coin_first() {
    let w = World::new();
    let steps = vec![&w.e, w.send(&w.usd, &w.ada, 50 * U)];
    let end = w.end(Some(450 * U), &[(&w.ada, 50 * U)]);
    let yes = w.yes(&steps, &end, Lie::None);
    w.gift(1);
    assert_eq!(w.run_with(&yes, &steps, &end), Ok(()));
    assert_eq!(w.see().usd, 450 * U + 1);
}

#[test]
fn storage_lives_longer_and_cost_is_known() {
    let w = World::new();
    let steps = vec![&w.e, w.send(&w.usd, &w.ada, 50 * U)];
    let end = w.end(Some(450 * U), &[(&w.ada, 50 * U)]);
    let ttl = || {
        w.e.as_contract(&w.wallet, || w.e.storage().instance().get_ttl())
    };
    w.e.ledger().with_mut(|l| l.sequence_number += 1_100_000);
    assert!(ttl() < 30 * 17_280);
    assert_eq!(w.run(&steps, &end), Ok(()));
    let cost = w.e.cost_estimate().resources().instructions;
    println!("honest payment: {cost} instructions");
    assert_eq!(ttl(), 90 * 17_280);
}

#[test]
fn retry_after_a_refused_payment() {
    let w = World::new();
    let steps = vec![&w.e, w.send(&w.usd, &w.ada, 50 * U)];
    let mut end = w.end(Some(450 * U), &[(&w.ada, 51 * U)]);
    w.refused(&steps, &end, No::DifferentEnding);
    let mut get = end.gets.get_unchecked(0);
    get.amount = 50 * U;
    end.gets.set(0, get);
    // The same payment number: a refusal did not use it up.
    assert_eq!(w.run(&steps, &end), Ok(()));
}
