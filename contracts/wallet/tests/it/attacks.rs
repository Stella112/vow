//! The owner approves "Ada gets 50 dollars. You keep at least 450 dollars. Nothing else
//! changes." and somebody tries to make something else happen. She holds 500 dollars.
use crate::world::*;
use soroban_sdk::{
    auth,
    testutils::{Address as _, Ledger as _},
    vec, Address, BytesN, Vec,
};
use vow_scam_shop::Trick;
use vow_wallet::*;

fn pay_ada(w: &World) -> End {
    w.end(Some(450 * U), &[(&w.ada, 50 * U)])
}

fn pay_scam_shop(w: &World) -> End {
    w.end(Some(450 * U), &[(&w.scam, 50 * U)])
}

#[test]
fn website_changes_payee() {
    let w = World::new();
    let steps = vec![&w.e, w.send(&w.usd, &w.thief, 50 * U)];
    w.refused(&steps, &pay_ada(&w), No::DifferentEnding);
}

#[test]
fn website_changes_amount() {
    let w = World::new();
    let steps = vec![&w.e, w.send(&w.usd, &w.ada, 51 * U)];
    w.refused(&steps, &pay_ada(&w), No::DifferentEnding);
}

#[test]
fn payee_gets_one_less() {
    let w = World::new();
    let steps = vec![&w.e, w.send(&w.usd, &w.ada, 50 * U - 1)];
    w.refused(&steps, &pay_ada(&w), No::DifferentEnding);
}

#[test]
fn fake_coin_with_the_same_name() {
    let w = World::new();
    let steps = vec![&w.e, w.send(&w.fake, &w.ada, 50 * U)];
    w.refused(&steps, &pay_ada(&w), No::UnknownApp);
    // An ending about a coin the wallet was never introduced to is not even read aloud.
    let mut end = pay_ada(&w);
    let mut get = end.gets.get_unchecked(0);
    get.coin = w.fake.clone();
    end.gets.set(0, get);
    assert_eq!(w.client().try_say(&end), Err(Ok(No::UnknownApp)));
    w.refused(&vec![&w.e], &end, No::UnknownApp);
}

#[test]
fn hidden_approve() {
    let w = World::new();
    let e = &w.e;
    let args = vec![
        e,
        w.v(w.wallet.clone()),
        w.v(w.thief.clone()),
        w.v(400 * U),
        w.v(2000u32),
    ];
    let pay = w.send(&w.usd, &w.ada, 50 * U);
    let direct = w.step(&w.usd, "approve", args.clone(), Vec::new(e));
    w.refused(
        &vec![e, pay.clone(), direct],
        &pay_ada(&w),
        No::NotAllowedThere,
    );
    let mut nested = w.buy(50 * U);
    nested.may.push_back(w.may(&w.usd, "approve", args));
    let end = w.end(Some(450 * U), &[(&w.shop, 50 * U)]);
    w.refused(&vec![e, nested], &end, No::NotAllowedThere);
}

#[test]
fn hidden_contract_creation() {
    let w = World::new();
    let mut step = w.buy(50 * U);
    step.may
        .push_back(auth::InvokerContractAuthEntry::CreateContractHostFn(
            auth::CreateContractHostFnContext {
                executable: auth::ContractExecutable::Wasm(BytesN::from_array(&w.e, &[1; 32])),
                salt: BytesN::from_array(&w.e, &[2; 32]),
            },
        ));
    let end = w.end(Some(450 * U), &[(&w.shop, 50 * U)]);
    w.refused(&vec![&w.e, step], &end, No::NotAllowedThere);
}

#[test]
fn savings_sent_to_a_thief() {
    let w = World::new();
    let pay = w.send(&w.usd, &w.ada, 50 * U);
    let steal = w.withdraw(&w.thief, 200 * U);
    w.refused(
        &vec![&w.e, pay.clone(), steal],
        &pay_ada(&w),
        No::DifferentEnding,
    );
    let steal = w.pool(&w.thief, 3, 300 * U);
    w.refused(&vec![&w.e, pay, steal], &pay_ada(&w), No::DifferentEnding);
}

#[test]
fn loan_in_the_owners_name() {
    let w = World::new();
    let pay = w.send(&w.usd, &w.ada, 50 * U);
    let steal = w.borrow(&w.thief, 900 * U);
    w.refused(
        &vec![&w.e, pay.clone(), steal],
        &pay_ada(&w),
        No::DifferentEnding,
    );
    let steal = w.pool(&w.thief, 4, 900 * U);
    w.refused(&vec![&w.e, pay, steal], &pay_ada(&w), No::DifferentEnding);
}

#[test]
fn every_trick_in_the_scam_shop() {
    let w = World::new();
    for trick in [
        Trick::TakeMore,
        Trick::PaySomeoneElse,
        Trick::EmptySavings,
        Trick::Borrow,
    ] {
        let steps = vec![&w.e, w.scam(trick, 50 * U, 100 * U)];
        w.refused(&steps, &pay_scam_shop(&w), No::DifferentEnding);
    }
}

/// Proves the tricks are real: with an ending that allows it, the money does go to the thief.
#[test]
fn the_tricks_work_when_the_owner_allows_them() {
    let w = World::new();
    let mut end = pay_scam_shop(&w);
    end.lines.push_back(w.line(&w.savings, 0, false, 100 * U));
    let steps = vec![&w.e, w.scam(Trick::EmptySavings, 50 * U, 100 * U)];
    assert_eq!(w.run(&steps, &end), Ok(()));
    assert_eq!(w.see().thief, 100 * U);
}

#[test]
fn rewards_claimed_to_a_thief() {
    let w = World::new();
    let args = vec![
        &w.e,
        w.v(w.wallet.clone()),
        w.v(w.thief.clone()),
        w.v(w.usd.clone()),
    ];
    let steal = w.step(&w.odd, "claim", args, Vec::new(&w.e));
    let steps = vec![&w.e, w.send(&w.usd, &w.ada, 50 * U), steal];
    w.refused(&steps, &pay_ada(&w), No::NotAllowedThere);
}

#[test]
fn strangely_named_permission() {
    let w = World::new();
    let args = vec![&w.e, w.v(w.wallet.clone()), w.v(w.thief.clone())];
    let steal = w.step(&w.odd, "helper", args, Vec::new(&w.e));
    let steps = vec![&w.e, w.send(&w.usd, &w.ada, 50 * U), steal];
    w.refused(&steps, &pay_ada(&w), No::NotAllowedThere);
}

#[test]
fn controller_changed() {
    let w = World::new();
    let args = vec![&w.e, w.v(w.thief.clone())];
    let steal = w.step(&w.odd, "set_admin", args, Vec::new(&w.e));
    let steps = vec![&w.e, w.send(&w.usd, &w.ada, 50 * U), steal];
    w.refused(&steps, &pay_ada(&w), No::ControllerChanged);
}

#[test]
fn unknown_app() {
    let w = World::new();
    let stranger = Address::generate(&w.e);
    let step = w.step(&stranger, "transfer", Vec::new(&w.e), Vec::new(&w.e));
    w.refused(&vec![&w.e, step], &pay_ada(&w), No::UnknownApp);
    let mut nested = w.buy(50 * U);
    nested
        .may
        .push_back(w.may(&stranger, "transfer", Vec::new(&w.e)));
    w.refused(&vec![&w.e, nested], &pay_ada(&w), No::UnknownApp);
}

#[test]
fn wallet_calls_itself() {
    let w = World::new();
    for f in ["run", "propose", "apply", "finish_recovery"] {
        let step = w.step(&w.wallet, f, Vec::new(&w.e), Vec::new(&w.e));
        w.refused(&vec![&w.e, step], &pay_ada(&w), No::NotAllowedThere);
    }
}

#[test]
fn same_payee_twice() {
    let w = World::new();
    let end = w.end(Some(450 * U), &[(&w.ada, 50 * U), (&w.ada, 50 * U)]);
    let steps = vec![&w.e, w.send(&w.usd, &w.ada, 50 * U)];
    w.refused(&steps, &end, No::BadEnding);
}

#[test]
fn payee_is_the_wallet_itself() {
    let w = World::new();
    let end = w.end(Some(450 * U), &[(&w.wallet, 50 * U)]);
    let steps = vec![&w.e, w.send(&w.usd, &w.thief, 50 * U)];
    w.refused(&steps, &end, No::BadEnding);
}

/// The first line would be the one that counts, while the owner hears both.
#[test]
fn same_savings_line_twice() {
    let w = World::new();
    let mut end = w.end(None, &[]);
    end.lines.push_back(w.line(&w.savings, 0, false, 0));
    end.lines.push_back(w.line(&w.savings, 0, false, 200 * U));
    let steps = vec![&w.e, w.withdraw(&w.thief, 200 * U)];
    w.refused(&steps, &end, No::BadEnding);
}

#[test]
fn numbers_that_make_no_sense() {
    let w = World::new();
    let steps = vec![&w.e];
    w.refused(&steps, &w.end(Some(-1), &[]), No::BadEnding);
    w.refused(&steps, &w.end(None, &[(&w.ada, 0)]), No::BadEnding);
    w.refused(&steps, &w.end(None, &[(&w.ada, -5)]), No::BadEnding);
    let mut end = w.end(Some(0), &[]);
    let keep = Keep {
        least: 0,
        most_out: -1,
    };
    end.coins.set(w.usd.clone(), keep);
    w.refused(&steps, &end, No::BadEnding);
    let mut end = w.end(None, &[]);
    let mut line = w.line(&w.savings, 0, false, 0);
    line.by = -1;
    end.lines.push_back(line);
    w.refused(&steps, &end, No::BadEnding);
}

#[test]
fn old_yes() {
    let w = World::new();
    let steps = vec![&w.e, w.send(&w.usd, &w.ada, 50 * U)];
    let end = pay_ada(&w);
    let yes = w.yes(&steps, &end, Lie::None);
    w.later(121);
    assert_eq!(w.run_with(&yes, &steps, &end), Err(Some(No::TooLate)));
    let mut end = pay_ada(&w);
    end.until = w.e.ledger().timestamp() + 301;
    w.refused(&steps, &end, No::TooLong);
}

#[test]
fn yes_used_twice() {
    let w = World::new();
    let steps = vec![&w.e, w.send(&w.usd, &w.ada, 50 * U)];
    let end = w.end(Some(0), &[(&w.ada, 50 * U)]);
    let yes = w.yes(&steps, &end, Lie::None);
    assert_eq!(w.run_with(&yes, &steps, &end), Ok(()));
    let was = w.see();
    assert_eq!(w.run_with(&yes, &steps, &end), Err(None));
    assert_eq!(w.see(), was);
}

#[test]
fn ending_or_steps_changed_after_signing() {
    let w = World::new();
    let steps = vec![&w.e, w.send(&w.usd, &w.ada, 50 * U)];
    let yes = w.yes(&steps, &pay_ada(&w), Lie::None);
    let was = w.see();
    let other_end = w.end(Some(0), &[(&w.ada, 50 * U)]);
    assert_eq!(w.run_with(&yes, &steps, &other_end), Err(None));
    let other_steps = vec![&w.e, w.send(&w.usd, &w.thief, 50 * U)];
    assert_eq!(w.run_with(&yes, &other_steps, &pay_ada(&w)), Err(None));
    assert_eq!(w.see(), was);
}

/// The coin's own error number must not be mistaken for one of the wallet's reasons.
#[test]
fn not_enough_money_is_not_our_reason() {
    let w = World::new();
    let steps = vec![&w.e, w.send(&w.usd, &w.ada, 501 * U)];
    assert_eq!(w.run(&steps, &w.end(Some(0), &[])), Err(None));
}

#[test]
fn nobody_approved() {
    let w = World::new();
    let steps = vec![&w.e, w.send(&w.usd, &w.ada, 50 * U)];
    let result = w.client().try_run(&steps, &pay_ada(&w));
    assert!(result.is_err());
    assert_eq!(w.see().usd, 500 * U);
}

/// The owner says yes, then her salary lands, and a hidden step takes it.
#[test]
fn salary_lands_and_a_hidden_step_takes_it() {
    let w = World::new();
    let end = pay_ada(&w);
    w.gift(100 * U);
    let steps = vec![
        &w.e,
        w.send(&w.usd, &w.ada, 50 * U),
        w.send(&w.usd, &w.thief, 100 * U),
    ];
    w.refused(&steps, &end, No::TooMuchOut);
}

#[test]
fn same_payment_number_twice() {
    let w = World::new();
    let steps = vec![&w.e, w.send(&w.usd, &w.ada, 50 * U)];
    let mut end = w.end(Some(400 * U), &[(&w.ada, 50 * U)]);
    assert_eq!(w.run(&steps, &end), Ok(()));
    // A second, properly signed yes by mistake.
    w.refused(&steps, &end, No::AlreadyPaid);
    // Still refused weeks later, with a new time limit.
    w.later(20 * 86_400);
    w.e.ledger().with_mut(|l| l.sequence_number += 20 * 17_280);
    end.until = w.e.ledger().timestamp() + 120;
    w.refused(&steps, &end, No::AlreadyPaid);
}

#[test]
fn savings_fall_more_than_the_sentence_said() {
    let w = World::new();
    // "May fall to 0, by at most 100." She has 200.
    let mut end = w.end(None, &[]);
    let mut line = w.line(&w.savings, 0, false, 0);
    line.by = 100 * U;
    end.lines.push_back(line);
    let steps = vec![&w.e, w.withdraw(&w.thief, 100 * U + 1)];
    w.refused(&steps, &end, No::TooMuchOut);
    // The same for debt.
    let mut end = w.end(None, &[]);
    let mut line = w.line(&w.savings, 0, true, 900 * U);
    line.by = 100 * U;
    end.lines.push_back(line);
    let steps = vec![&w.e, w.borrow(&w.thief, 100 * U + 1)];
    w.refused(&steps, &end, No::TooMuchOut);
}
