//! DEMO ONLY. An honest shop: it takes exactly the price, once.
#![no_std]
use soroban_sdk::{contract, contractimpl, token::TokenClient, Address, Env};

#[contract]
pub struct HonestShop;

#[contractimpl]
impl HonestShop {
    pub fn checkout(e: Env, from: Address, coin: Address, price: i128) {
        from.require_auth();
        TokenClient::new(&e, &coin).transfer(&from, e.current_contract_address(), &price);
    }
}
