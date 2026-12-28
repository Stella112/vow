//! DEMO ONLY, testnet only. Sells one coin for another at the price Reflector gives, less a cut.
//! With a cut of nothing it is honest. With a big cut it is a swap with a terrible price.
//! Nobody can change it. What the customer should get is on purpose NOT checked here.
#![no_std]
use soroban_sdk::{
    contract, contractclient, contractimpl, contracttype, token::TokenClient, Address, Env, Symbol,
};

/// A price of `ONE` gives one coin for one dollar.
pub const ONE: i128 = 10_000_000;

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

/// The shape of SEP-40, which Reflector follows.
#[contractclient(name = "FeedClient")]
pub trait Feed {
    fn decimals(e: Env) -> u32;
    fn lastprice(e: Env, asset: Asset) -> Option<PriceData>;
}

#[contracttype]
#[derive(Clone)]
pub struct Market {
    pub feed: Address,
    /// The coin it gives, as the feed calls it.
    pub symbol: Symbol,
    pub takes: Address,
    pub gives: Address,
    /// What the shop keeps, in thousandths.
    pub cut: u32,
}

#[contracttype]
enum Key {
    Market,
}

#[contract]
pub struct DemoMarket;

fn market(e: &Env) -> Market {
    e.storage().instance().get(&Key::Market).unwrap()
}

#[contractimpl]
impl DemoMarket {
    pub fn __constructor(e: Env, market: Market) {
        assert!(market.cut < 1000);
        e.storage().instance().set(&Key::Market, &market);
    }

    /// How much of its coin it gives for one dollar.
    pub fn price(e: Env) -> i128 {
        let m = market(&e);
        let feed = FeedClient::new(&e, &m.feed);
        let last = feed.lastprice(&Asset::Other(m.symbol)).unwrap();
        assert!(last.price > 0);
        let one = 10i128.pow(feed.decimals());
        ONE * one / last.price * i128::from(1000 - m.cut) / 1000
    }

    pub fn swap(e: Env, from: Address, amount: i128) {
        from.require_auth();
        assert!(amount > 0);
        let (me, m) = (e.current_contract_address(), market(&e));
        let out = amount.checked_mul(Self::price(e.clone())).unwrap() / ONE;
        TokenClient::new(&e, &m.takes).transfer(&from, &me, &amount);
        TokenClient::new(&e, &m.gives).transfer(&me, &from, &out);
        e.storage().instance().extend_ttl(7 * 17_280, 30 * 17_280);
    }
}
