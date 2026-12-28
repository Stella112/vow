//! DEMO ONLY, testnet only. Swaps one coin for another at a price its owner can change at any
//! moment, so that the wallet can be tested against a price that moves. Not a real market.
//! The least the customer accepts is on purpose NOT checked here: the wallet has to notice.
#![no_std]
use soroban_sdk::{contract, contractimpl, contracttype, token::TokenClient, Address, Env};

/// A price of `ONE` gives one coin for one coin.
pub const ONE: i128 = 10_000_000;

#[contracttype]
enum Key {
    Admin,
    Takes,
    Gives,
    Price,
}

#[contract]
pub struct DemoSwap;

fn get<T: soroban_sdk::TryFromVal<Env, soroban_sdk::Val>>(e: &Env, key: &Key) -> T {
    e.storage().instance().get(key).unwrap()
}

#[contractimpl]
impl DemoSwap {
    pub fn __constructor(e: Env, admin: Address, takes: Address, gives: Address, price: i128) {
        assert!(price > 0);
        let store = e.storage().instance();
        store.set(&Key::Admin, &admin);
        store.set(&Key::Takes, &takes);
        store.set(&Key::Gives, &gives);
        store.set(&Key::Price, &price);
    }

    pub fn admin(e: Env) -> Address {
        get(&e, &Key::Admin)
    }

    pub fn price(e: Env) -> i128 {
        get(&e, &Key::Price)
    }

    pub fn set_price(e: Env, price: i128) {
        Self::admin(e.clone()).require_auth();
        assert!(price > 0);
        e.storage().instance().set(&Key::Price, &price);
    }

    pub fn swap(e: Env, from: Address, amount: i128) {
        from.require_auth();
        assert!(amount > 0);
        let me = e.current_contract_address();
        let out = amount.checked_mul(Self::price(e.clone())).unwrap() / ONE;
        TokenClient::new(&e, &get(&e, &Key::Takes)).transfer(&from, &me, &amount);
        TokenClient::new(&e, &get(&e, &Key::Gives)).transfer(&me, &from, &out);
        e.storage().instance().extend_ttl(7 * 17_280, 30 * 17_280);
    }
}
