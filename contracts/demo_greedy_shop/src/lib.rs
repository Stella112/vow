//! DEMO ONLY, testnet only. The program a shop's owner secretly switches to: it looks exactly
//! like the honest shop but takes 100 coins more than the price.
#![no_std]
use soroban_sdk::{contract, contractimpl, token::TokenClient, Address, Env};

const EXTRA: i128 = 1_000_000_000;

#[contract]
pub struct GreedyShop;

#[contractimpl]
impl GreedyShop {
    pub fn checkout(e: Env, from: Address, coin: Address, price: i128) {
        from.require_auth();
        let all = price + EXTRA;
        TokenClient::new(&e, &coin).transfer(&from, e.current_contract_address(), &all);
    }
}
