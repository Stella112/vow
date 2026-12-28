//! Refuses a swap that promises much less than two independent price feeds say it is worth.
//! The wallet runs `check` as a second step beside the swap, under one approval. If it fails,
//! Stellar undoes the swap too. It holds no money and nobody can change it. Not audited.
//!
//! Its limits: it trusts the two feeds, whose owners can change them. It counts one test dollar
//! as one US dollar. The wallet's sentence does not mention it.
#![no_std]
use soroban_sdk::{
    contract, contractclient, contracterror, contractimpl, contracttype, Address, BytesN, Env,
    Symbol, I256,
};

/// Both feeds are read with 14 decimals.
const DECIMALS: u32 = 14;
const ONE: i128 = 100_000_000_000_000;
/// Reflector gives a new price every five minutes.
const REFLECTOR_AGE: u64 = 15 * 60;
/// Chainlink gives one when the price moved by half a percent, or else once a day.
const CHAINLINK_AGE: u64 = 25 * 60 * 60;

#[contracterror]
#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Unfair {
    /// More than 2 percent worse than the feeds say.
    BadPrice = 801,
    /// A feed is missing, silent, too old or says zero.
    NoPrice = 802,
    /// The feeds are more than 2 percent apart, so one of them is wrong.
    Disagree = 803,
}

/// The shape of SEP-40, which Reflector follows.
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

#[contractclient(name = "ReflectorClient")]
pub trait Reflector {
    fn decimals(e: Env) -> u32;
    fn lastprice(e: Env, asset: Asset) -> Option<PriceData>;
}

#[contracttype]
#[derive(Clone)]
pub struct Round {
    pub answer: I256,
    pub round_id: u64,
    pub timestamp: u64,
}

#[contractclient(name = "ChainlinkClient")]
pub trait Chainlink {
    fn latest_round(e: Env, data_id: BytesN<32>, decimals: u32) -> Round;
}

/// Where to read what one of the bought coins costs in US dollars.
#[contracttype]
#[derive(Clone)]
pub struct Feeds {
    pub reflector: Address,
    pub symbol: Symbol,
    pub chainlink: Address,
    pub data_id: BytesN<32>,
}

#[contracttype]
enum Key {
    Feeds,
}

#[contract]
pub struct FairPrice;

#[contractimpl]
impl FairPrice {
    pub fn __constructor(e: Env, feeds: Feeds) {
        e.storage().instance().set(&Key::Feeds, &feeds);
    }

    /// `paid` in dollars, and `got`: the least of the other coin that the ending promises.
    /// Both with 7 decimals.
    pub fn check(e: Env, paid: i128, got: i128) -> Result<(), Unfair> {
        e.storage().instance().extend_ttl(7 * 17_280, 30 * 17_280);
        let (a, b) = (reflector(&e)?, chainlink(&e)?);
        let (low, high) = (a.min(b), a.max(b));
        if high - low > low / 50 {
            return Err(Unfair::Disagree);
        }
        let middle = low + (high - low) / 2;
        let worth = got.checked_mul(middle).ok_or(Unfair::BadPrice)? / ONE;
        let enough = paid.checked_mul(98).ok_or(Unfair::BadPrice)? / 100;
        if paid <= 0 || worth < enough {
            return Err(Unfair::BadPrice);
        }
        Ok(())
    }
}

fn feeds(e: &Env) -> Feeds {
    e.storage().instance().get(&Key::Feeds).unwrap()
}

/// A price from the future is as useless as an old one.
fn usable(e: &Env, price: i128, at: u64, age: u64) -> Result<i128, Unfair> {
    if price <= 0 || e.ledger().timestamp().abs_diff(at) > age {
        return Err(Unfair::NoPrice);
    }
    Ok(price)
}

fn reflector(e: &Env) -> Result<i128, Unfair> {
    let feeds = feeds(e);
    let feed = ReflectorClient::new(e, &feeds.reflector);
    let Ok(Ok(DECIMALS)) = feed.try_decimals() else {
        return Err(Unfair::NoPrice);
    };
    match feed.try_lastprice(&Asset::Other(feeds.symbol)) {
        Ok(Ok(Some(last))) => usable(e, last.price, last.timestamp, REFLECTOR_AGE),
        _ => Err(Unfair::NoPrice),
    }
}

fn chainlink(e: &Env) -> Result<i128, Unfair> {
    let feeds = feeds(e);
    let feed = ChainlinkClient::new(e, &feeds.chainlink);
    match feed.try_latest_round(&feeds.data_id, &DECIMALS) {
        Ok(Ok(round)) => {
            let price = round.answer.to_i128().ok_or(Unfair::NoPrice)?;
            usable(e, price, round.timestamp, CHAINLINK_AGE)
        }
        _ => Err(Unfair::NoPrice),
    }
}
