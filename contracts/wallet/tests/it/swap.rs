//! The price of a swap can move after the owner has heard the ending. "At least" decides.
use crate::world::*;
use soroban_sdk::vec;
use vow_demo_swap::DemoSwapClient;
use vow_wallet::*;

fn swap(w: &World, n: i128, may: i128) -> soroban_sdk::Vec<Step> {
    let args = vec![&w.e, w.v(w.wallet.clone()), w.v(n)];
    vec![
        &w.e,
        w.step(&w.swap, "swap", args, vec![&w.e, w.may_send(&w.swap, may)]),
    ]
}

/// Pays 50 dollars at 2 points a dollar, and accepts 99 points instead of 100. She has 40 already.
fn ending(w: &World) -> End {
    let mut end = w.end(Some(450 * U), &[]);
    let points = Keep {
        least: 139 * U,
        most_out: 0,
    };
    end.coins.set(w.points.clone(), points);
    end
}

fn price(w: &World, price: i128) {
    w.e.mock_all_auths();
    DemoSwapClient::new(&w.e, &w.swap).set_price(&price);
    w.e.set_auths(&[]);
}

#[test]
fn swap_at_the_price_she_heard() {
    let w = World::new();
    assert_eq!(w.run(&swap(&w, 50 * U, 50 * U), &ending(&w)), Ok(()));
    let now = w.see();
    assert_eq!((now.usd, now.points), (450 * U, 140 * U));
}

#[test]
fn swap_sentence_names_both_coins() {
    let w = World::new();
    let said = text(&w.client().say(&ending(&w)));
    assert!(said.contains("You pay at most 50 dollars and keep at least 450. "));
    assert!(said.contains("You pay at most 0 points and keep at least 139. "));
    assert!(said.ends_with("Nothing else changes."));
}

#[test]
fn price_moves_a_little_after_the_yes() {
    let w = World::new();
    let (steps, end) = (swap(&w, 50 * U, 50 * U), ending(&w));
    let yes = w.yes(&steps, &end, Lie::None);
    price(&w, 2 * U - U / 50); // exactly 99 points
    assert_eq!(w.run_with(&yes, &steps, &end), Ok(()));
    assert_eq!(w.see().points, 139 * U);
}

#[test]
fn price_moves_too_far_after_the_yes() {
    let w = World::new();
    let (steps, end) = (swap(&w, 50 * U, 50 * U), ending(&w));
    let yes = w.yes(&steps, &end, Lie::None);
    let was = w.see();
    price(&w, 2 * U - U / 50 - 1); // a hair less than 99 points
    let result = w.run_with(&yes, &steps, &end);
    assert_eq!(result, Err(Some(No::DifferentEnding)));
    assert_eq!(w.see(), was);
}

#[test]
fn swap_that_takes_more_than_she_said() {
    let w = World::new();
    w.refused(&swap(&w, 60 * U, 60 * U), &ending(&w), No::DifferentEnding);
}

/// The good news in one coin must not hide a loss in the other.
#[test]
fn swap_the_other_coin_cannot_fall_unsaid() {
    let w = World::new();
    let end = w.end(Some(450 * U), &[]);
    let mut steps = swap(&w, 50 * U, 50 * U);
    steps.push_back(w.send(&w.points, &w.thief, 101 * U));
    w.refused(&steps, &end, No::DifferentEnding);
}
