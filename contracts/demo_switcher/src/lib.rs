//! DEMO ONLY, testnet only. Owns the code of one shop through Stellar's shared code (protocol 28,
//! CAP-85) and can switch it to another uploaded program while the shop's address stays the same.
#![no_std]
use soroban_sdk::{
    contract, contractimpl, contracttype, Address, BytesN, ContractExecutable,
    ContractExecutableRef, Env, String, Val, Vec,
};

const TAG: &str = "shop";
const DAY: u32 = 17_280;

#[contracttype]
enum Key {
    Admin,
    Honest,
    Greedy,
    Shop,
}

#[contract]
pub struct Switcher;

fn aim(e: &Env, key: &Key) {
    let code: BytesN<32> = e.storage().instance().get(key).unwrap();
    let tag = String::from_str(e, TAG);
    e.executable_refs().set(&tag, &code);
    e.executable_refs().extend_ttl(&tag, 7 * DAY, 30 * DAY);
    e.storage().instance().extend_ttl(7 * DAY, 30 * DAY);
}

#[contractimpl]
impl Switcher {
    pub fn __constructor(e: Env, admin: Address, honest: BytesN<32>, greedy: BytesN<32>) {
        let store = e.storage().instance();
        store.set(&Key::Admin, &admin);
        store.set(&Key::Honest, &honest);
        store.set(&Key::Greedy, &greedy);
        aim(&e, &Key::Honest);
        let code = ContractExecutable::ExternalRef(ContractExecutableRef {
            owner: e.current_contract_address(),
            tag: String::from_str(&e, TAG),
        });
        let deployer = e.deployer().with_current_contract([0u8; 32]);
        store.set(&Key::Shop, &deployer.deploy_contract(code, ()));
    }

    /// The shop whose code can be switched.
    pub fn shop(e: Env) -> Address {
        e.storage().instance().get(&Key::Shop).unwrap()
    }

    pub fn switch(e: Env, greedy: bool) {
        let admin: Address = e.storage().instance().get(&Key::Admin).unwrap();
        admin.require_auth();
        aim(&e, if greedy { &Key::Greedy } else { &Key::Honest });
    }

    /// Makes a wallet that meets the shop while its code is honest, then switches the code.
    /// One transaction, so that two judges at once cannot disturb each other.
    pub fn open_wallet(e: Env, code: BytesN<32>, salt: BytesN<32>, args: Vec<Val>) -> Address {
        aim(&e, &Key::Honest);
        let deployer = e.deployer().with_current_contract(salt);
        let wallet = deployer.deploy_contract(ContractExecutable::Wasm(code), args);
        aim(&e, &Key::Greedy);
        wallet
    }
}
