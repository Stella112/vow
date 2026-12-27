//! A robot thief sends random requests to the final wallet, passkey included. The judge here
//! reads balances and positions itself and never asks the wallet whether the ending held.
use crate::world::*;
use rand::{rngs::StdRng, Rng, SeedableRng};
use soroban_sdk::{vec, Address, Vec};
use std::collections::BTreeMap;
use vow_scam_shop::Trick;
use vow_wallet::*;

const REQUESTS: u64 = 20_000;
/// Split over threads only to save time. Each part has its own fixed seed.
const PARTS: u64 = 8;
const SEED: u64 = 2026;

#[derive(Default)]
struct Tally {
    sent: u64,
    through: u64,
    moved: u64,
    paid_ada: u64,
    refused: BTreeMap<String, u64>,
}

fn pick<'a, T>(g: &mut StdRng, from: &'a [T]) -> &'a T {
    &from[g.gen_range(0..from.len())]
}

fn random_step(w: &World, g: &mut StdRng) -> Step {
    let e = &w.e;
    let n = *pick(g, &[1, U, 10 * U, 50 * U, 100 * U, 200 * U, 500 * U]);
    let to = (*pick(g, &[&w.ada, &w.ada, &w.wallet, &w.thief, &w.thief])).clone();
    let (me, them) = (w.v(w.wallet.clone()), w.v(to.clone()));
    let none = || Vec::new(e);
    let mut step = match g.gen_range(0..16) {
        0..=3 => w.send(&w.usd, &to, n),
        4 => w.send(&w.points, &to, n.min(40 * U)),
        5 => w.deposit(n),
        6 => w.withdraw(&to, n),
        7 => w.borrow(&to, n),
        8 => w.pool(&to, *pick(g, &[2, 3, 4]), n),
        9 => w.buy(n),
        10 | 11 => {
            let trick = *pick(
                g,
                &[
                    Trick::TakeMore,
                    Trick::PaySomeoneElse,
                    Trick::EmptySavings,
                    Trick::Borrow,
                ],
            );
            w.scam(trick, 10 * U, n)
        }
        12 => w.step(&w.odd, "set_admin", vec![e, them], none()),
        13 => w.step(&w.odd, "helper", vec![e, me, them], none()),
        14 => {
            let args = vec![e, me, them, w.v(n), w.v(e.ledger().sequence() + 50)];
            w.step(&w.usd, "approve", args, none())
        }
        _ => w.send(&w.fake, &to, n),
    };
    if g.gen_bool(0.05) {
        step.may.push_back(w.may_send(&w.thief, n));
    }
    step
}

/// Written without looking at the steps.
fn random_end(w: &World, g: &mut StdRng, was: &State) -> End {
    let floor = g.gen_bool(0.7).then(|| {
        let spend = *pick(g, &[0, U, 10 * U, 50 * U, 100 * U, 200 * U]);
        (was.usd - spend).max(0)
    });
    let owed = *pick(g, &[0, 0, 0, 1, U, 10 * U, 50 * U]);
    let ada = [(&w.ada, owed)];
    let mut end = w.end(floor, if owed > 0 { &ada } else { &[] });
    let mut line = |app: &Address, id, debt, amount: i128| {
        end.lines.push_back(w.line(app, id, debt, amount.max(0)));
    };
    if g.gen_bool(0.2) {
        line(&w.savings, 0, false, was.saved - 100 * U);
    }
    if g.gen_bool(0.15) {
        line(&w.savings, 0, true, was.owed + 50 * U);
    }
    if g.gen_bool(0.15) {
        line(&w.pool, 1000, false, was.pool_saved - 100 * U);
    }
    if g.gen_bool(0.1) {
        line(&w.pool, 0, true, was.pool_owed + 50 * U);
    }
    end
}

/// The independent judge.
fn kept(w: &World, end: &End, was: &State, now: &State) -> bool {
    let said = |app: &Address, id: u32, debt: bool, was: i128| {
        let mut limit = was;
        for l in end.lines.iter() {
            if l.app == *app && l.id == id && l.debt == debt {
                limit = l.amount;
            }
        }
        limit
    };
    let ada_due = end.gets.iter().map(|g| g.amount).sum::<i128>();
    now.usd >= end.coins.get(w.usd.clone()).unwrap_or(was.usd)
        && now.points >= was.points
        && now.saved >= said(&w.savings, 0, false, was.saved)
        && now.owed <= said(&w.savings, 0, true, was.owed)
        && now.pool_saved >= said(&w.pool, 1000, false, was.pool_saved)
        && now.pool_owed <= said(&w.pool, 0, true, was.pool_owed)
        && now.ada - was.ada >= ada_due
        && now.allowed == 0
        && !now.helper
        && now.controller_same
}

fn attack(part: u64) -> Tally {
    let mut g = StdRng::seed_from_u64(SEED + part);
    let mut t = Tally::default();
    let mut w = World::new();
    let mut was = w.see();
    for i in 0..REQUESTS / PARTS {
        if i % 50 == 0 {
            w = World::new();
            was = w.see();
        }
        let mut steps = Vec::new(&w.e);
        for _ in 0..*pick(&mut g, &[1, 1, 2, 3]) {
            steps.push_back(random_step(&w, &mut g));
        }
        let end = random_end(&w, &mut g, &was);
        let result = w.run(&steps, &end);
        let now = w.see();
        t.sent += 1;
        match result {
            Ok(()) => {
                assert!(
                    kept(&w, &end, &was, &now),
                    "BROKEN {part}/{i}: {was:?} -> {now:?}"
                );
                t.through += 1;
                t.moved += u64::from(now != was);
                t.paid_ada += u64::from(!end.gets.is_empty());
            }
            Err(why) => {
                assert_eq!(now, was, "refused but something moved, {part}/{i}");
                let why = why.map_or("Stellar".into(), |no| format!("{no:?}"));
                *t.refused.entry(why).or_default() += 1;
            }
        }
        was = now;
    }
    t
}

#[test]
fn twenty_thousand_random_attacks() {
    let parts: std::vec::Vec<_> = (0..PARTS)
        .map(|part| std::thread::spawn(move || attack(part)))
        .collect();
    let mut all = Tally::default();
    for part in parts {
        let t = part.join().unwrap();
        all.sent += t.sent;
        all.through += t.through;
        all.moved += t.moved;
        all.paid_ada += t.paid_ada;
        for (why, n) in t.refused {
            *all.refused.entry(why).or_default() += n;
        }
    }
    println!(
        "robot thief: {} requests, {} went through, {} moved money, {} paid Ada, 0 broken endings",
        all.sent, all.through, all.moved, all.paid_ada
    );
    println!("refused: {:?}", all.refused);
    assert_eq!(all.sent, REQUESTS);
    assert!(
        all.moved > 100 && all.paid_ada > 100,
        "the test proves nothing"
    );
}

/// The judge itself must be able to say no.
#[test]
fn the_judge_notices_a_theft() {
    let w = World::new();
    let was = w.see();
    let end = w.end(None, &[]);
    assert!(kept(&w, &end, &was, &was));
    for spoil in [
        |s: &mut State| s.usd -= 1,
        |s: &mut State| s.points -= 1,
        |s: &mut State| s.saved -= 1,
        |s: &mut State| s.owed += 1,
        |s: &mut State| s.pool_saved -= 1,
        |s: &mut State| s.pool_owed += 1,
        |s: &mut State| s.allowed += 1,
        |s: &mut State| s.helper = true,
        |s: &mut State| s.controller_same = false,
    ] {
        let mut now = was.clone();
        spoil(&mut now);
        assert!(!kept(&w, &end, &was, &now));
    }
}
