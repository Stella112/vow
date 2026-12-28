//! SIMULATED price feed, testnet only. Its owner sets any price and any time, to test what the
//! price check does with a feed that is old, silent or wrong. It answers like both real feeds.
#![no_std]
use soroban_sdk::{contract, contractimpl, contracttype, Address, BytesN, Env, Symbol, I256};

#[contracttype]
#[derive(Clone)]
pub enum Asset {
    Stellar(Address),
    Other(Symbol),
}

#[contracttype]
#[derive(Clone)]
pub struct PriceData {
    pub price: i128,
    pub timestamp: u64,
}

#[contracttype]
#[derive(Clone)]
pub struct Round {
    pub answer: I256,
    pub round_id: u64,
    pub timestamp: u64,
}

#[contracttype]
enum Key {
    Owner,
    Last,
    Decimals,
}

#[contract]
pub struct DemoFeed;

#[contractimpl]
impl DemoFeed {
    pub fn __constructor(e: Env, owner: Address) {
        e.storage().instance().set(&Key::Owner, &owner);
        e.storage().instance().set(&Key::Decimals, &14u32);
    }

    /// Nothing makes the feed silent.
    pub fn set(e: Env, last: Option<PriceData>, decimals: u32) {
        let store = e.storage().instance();
        store.get::<_, Address>(&Key::Owner).unwrap().require_auth();
        store.set(&Key::Last, &last);
        store.set(&Key::Decimals, &decimals);
    }

    /// Like Reflector.
    pub fn decimals(e: Env) -> u32 {
        e.storage().instance().get(&Key::Decimals).unwrap()
    }

    /// Like Reflector.
    pub fn lastprice(e: Env, _asset: Asset) -> Option<PriceData> {
        e.storage().instance().get(&Key::Last).flatten()
    }

    /// Like Chainlink, which fails when it has no price.
    pub fn latest_round(e: Env, _data_id: BytesN<32>, decimals: u32) -> Round {
        assert!(decimals == 14);
        let last = Self::lastprice(e.clone(), Asset::Other(Symbol::new(&e, "any"))).unwrap();
        Round {
            answer: I256::from_i128(&e, last.price),
            round_id: 1,
            timestamp: last.timestamp,
        }
    }
}
