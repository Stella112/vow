//! Runs the steps and proves that the ending the owner approved is the ending that happened.
use crate::{
    book,
    types::{End, No, Step},
};
use soroban_sdk::{
    auth::InvokerContractAuthEntry, contracttype, Address, Env, Error, Map, Symbol, Val, Vec,
};
use vow_position::Position;

/// What the wallet can see of one app: coin balance, savings and debts, and who controls it.
#[contracttype]
#[derive(Clone)]
pub struct Seen {
    pub at: Address,
    pub balance: Option<i128>,
    pub position: Position,
    pub controller: Option<Address>,
}

/// Coins call it `admin`, Blend calls it `get_admin`. Many apps have neither.
fn controller(e: &Env, at: &Address) -> Option<Address> {
    ["admin", "get_admin"].iter().find_map(|f| {
        e.try_invoke_contract::<Address, Error>(at, &Symbol::new(e, f), Vec::new(e))
            .ok()?
            .ok()
    })
}

fn see(e: &Env, me: &Address, at: &Address) -> Result<Seen, No> {
    let app = book::unchanged(e, at)?;
    Ok(Seen {
        at: at.clone(),
        balance: match app.coin {
            true => Some(book::balance(e, at, me)?),
            false => None,
        },
        position: match app.reader.first() {
            Some(reader) => book::read_position(e, &reader.at, at, me)?,
            None => Position {
                keep: Map::new(e),
                debt: Map::new(e),
            },
        },
        controller: controller(e, at),
    })
}

fn see_all(e: &Env, me: &Address, touched: &Vec<Address>) -> Result<Vec<Seen>, No> {
    let mut all = Vec::new(e);
    for at in touched.iter() {
        all.push_back(see(e, me, &at)?);
    }
    Ok(all)
}

fn all_unchanged(e: &Env, touched: &Vec<Address>) -> Result<(), No> {
    for at in touched.iter() {
        book::unchanged(e, &at)?;
    }
    Ok(())
}

fn touch(touched: &mut Vec<Address>, at: &Address) {
    if !touched.contains(at) {
        touched.push_back(at.clone());
    }
}

fn allow(e: &Env, touched: &mut Vec<Address>, at: &Address, f: &Symbol) -> Result<(), No> {
    if *at == e.current_contract_address() || *f == Symbol::new(e, "approve") {
        return Err(No::NotAllowedThere);
    }
    if !book::app(e, at)?.can.contains(f) {
        return Err(No::NotAllowedThere);
    }
    touch(touched, at);
    Ok(())
}

fn allow_nested(
    e: &Env,
    touched: &mut Vec<Address>,
    may: &Vec<InvokerContractAuthEntry>,
) -> Result<(), No> {
    for entry in may.iter() {
        match entry {
            InvokerContractAuthEntry::Contract(call) => {
                allow(e, touched, &call.context.contract, &call.context.fn_name)?;
                allow_nested(e, touched, &call.sub_invocations)?;
            }
            // Creating contracts.
            _ => return Err(No::NotAllowedThere),
        }
    }
    Ok(())
}

fn promised(end: &End, app: &Address, id: u32, debt: bool) -> Option<i128> {
    end.lines
        .iter()
        .find(|l| l.app == *app && l.id == id && l.debt == debt)
        .map(|l| l.amount)
}

/// Savings may not fall and debts may not rise, except as far as the ending says.
fn position_holds(end: &End, app: &Address, was: &Position, now: &Position) -> bool {
    let kept = was.keep.iter().all(|(id, was)| {
        now.keep.get(id).unwrap_or(0) >= promised(end, app, id, false).unwrap_or(was)
    });
    let owed = now.debt.iter().all(|(id, now)| {
        let was = was.debt.get(id).unwrap_or(0);
        now <= promised(end, app, id, true).unwrap_or(was)
    });
    // A floor counts even for savings that did not exist before.
    let floors = end
        .lines
        .iter()
        .filter(|l| l.app == *app && !l.debt)
        .all(|l| now.keep.get(l.id).unwrap_or(0) >= l.amount);
    kept && owed && floors
}

fn check_app(end: &End, was: &Seen, now: &Seen) -> Result<(), No> {
    if was.controller != now.controller {
        return Err(No::ControllerChanged);
    }
    if let (Some(was_n), Some(now_n)) = (was.balance, now.balance) {
        if now_n < end.coins.get(was.at.clone()).unwrap_or(was_n) {
            return Err(No::DifferentEnding);
        }
    }
    if !position_holds(end, &was.at, &was.position, &now.position) {
        return Err(No::DifferentEnding);
    }
    Ok(())
}

pub fn run(e: &Env, steps: &Vec<Step>, end: &End) -> Result<(), No> {
    let me = e.current_contract_address();
    book::check_end(e, end)?;

    // Every app a step or a nested permission can reach, and every app the ending names.
    let mut touched = Vec::new(e);
    for step in steps.iter() {
        allow(e, &mut touched, &step.to, &step.f)?;
        allow_nested(e, &mut touched, &step.may)?;
    }
    for coin in end.coins.keys().iter() {
        touch(&mut touched, &coin);
    }
    for get in end.gets.iter() {
        touch(&mut touched, &get.coin);
    }
    for line in end.lines.iter() {
        touch(&mut touched, &line.app);
    }

    all_unchanged(e, &touched)?;
    let was = see_all(e, &me, &touched)?;
    let mut had = Vec::new(e);
    for get in end.gets.iter() {
        had.push_back(book::balance(e, &get.coin, &get.who)?);
    }

    for step in steps.iter() {
        // Somebody else may own an app's code and can swap it between two steps.
        all_unchanged(e, &touched)?;
        e.authorize_as_current_contract(step.may);
        let _: Val = e.invoke_contract(&step.to, &step.f, step.args);
    }

    all_unchanged(e, &touched)?;
    let now = see_all(e, &me, &touched)?;
    for (was, now) in was.iter().zip(now.iter()) {
        check_app(end, &was, &now)?;
    }
    for (get, had) in end.gets.iter().zip(had.iter()) {
        let got = book::balance(e, &get.coin, &get.who)?.checked_sub(had);
        if got.is_none_or(|n| n < get.amount) {
            return Err(No::DifferentEnding);
        }
    }
    // Once more, in case the act of reading changed something.
    all_unchanged(e, &touched)
}
