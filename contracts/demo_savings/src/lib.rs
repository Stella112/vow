//! DEMO ONLY. A tiny savings and loan app for one coin. It is not Blend and has no
//! interest, collateral or safety rules. Like Blend, money goes wherever `to` says.
#![no_std]
use soroban_sdk::{
    contract, contractimpl, contracttype, map, token::TokenClient, Address, Env, Map,
};
use vow_position::Position;

const DAY: u32 = 17_280;

#[contracttype]
enum Key {
    Admin,
    Coin,
    Saved(Address),
    Owed(Address),
}

#[contract]
pub struct DemoSavings;

fn get(e: &Env, key: &Key) -> i128 {
    e.storage().persistent().get(key).unwrap_or(0)
}

fn set(e: &Env, key: &Key, amount: i128) {
    e.storage().persistent().set(key, &amount);
    e.storage().persistent().extend_ttl(key, 7 * DAY, 30 * DAY);
    e.storage().instance().extend_ttl(7 * DAY, 30 * DAY);
}

fn coin(e: &Env) -> TokenClient<'_> {
    let coin: Address = e.storage().instance().get(&Key::Coin).unwrap();
    TokenClient::new(e, &coin)
}

#[contractimpl]
impl DemoSavings {
    pub fn __constructor(e: Env, admin: Address, coin: Address) {
        e.storage().instance().set(&Key::Admin, &admin);
        e.storage().instance().set(&Key::Coin, &coin);
    }

    pub fn admin(e: Env) -> Address {
        e.storage().instance().get(&Key::Admin).unwrap()
    }

    pub fn deposit(e: Env, from: Address, amount: i128) {
        from.require_auth();
        assert!(amount > 0);
        coin(&e).transfer(&from, e.current_contract_address(), &amount);
        let key = Key::Saved(from);
        set(&e, &key, get(&e, &key) + amount);
    }

    pub fn withdraw(e: Env, from: Address, to: Address, amount: i128) {
        from.require_auth();
        let key = Key::Saved(from);
        let saved = get(&e, &key);
        assert!(amount > 0 && amount <= saved);
        set(&e, &key, saved - amount);
        coin(&e).transfer(&e.current_contract_address(), &to, &amount);
    }

    pub fn borrow(e: Env, from: Address, to: Address, amount: i128) {
        from.require_auth();
        assert!(amount > 0);
        let key = Key::Owed(from);
        set(&e, &key, get(&e, &key) + amount);
        coin(&e).transfer(&e.current_contract_address(), &to, &amount);
    }

    /// The reader the wallet uses. Here the app can read itself.
    pub fn look(e: Env, app: Address, who: Address) -> Position {
        assert!(app == e.current_contract_address());
        let mut debt = Map::new(&e);
        let owed = get(&e, &Key::Owed(who.clone()));
        if owed > 0 {
            debt.set(0, owed);
        }
        Position {
            keep: map![&e, (0, get(&e, &Key::Saved(who)))],
            debt,
        }
    }
}
