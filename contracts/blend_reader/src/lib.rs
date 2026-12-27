//! Turns a Blend pool's `get_positions` into numbers the wallet can protect.
//! Blend keeps shares by reserve number. Shares are compared, never a price.
#![no_std]
use soroban_sdk::{contract, contractclient, contractimpl, contracttype, Address, Env, Map};
use vow_position::Position;

/// Collateral of reserve `n` is reported as `COLLATERAL + n`, plain supply as `n`.
pub const COLLATERAL: u32 = 1000;

/// Same shape as `Positions` in blend-contracts-v2, pool/src/pool/user.rs.
#[contracttype]
#[derive(Clone)]
pub struct Positions {
    pub liabilities: Map<u32, i128>,
    pub collateral: Map<u32, i128>,
    pub supply: Map<u32, i128>,
}

#[contractclient(name = "PoolClient")]
pub trait Pool {
    fn get_positions(e: Env, address: Address) -> Positions;
}

#[contract]
pub struct BlendReader;

#[contractimpl]
impl BlendReader {
    pub fn look(e: Env, app: Address, who: Address) -> Position {
        let p = PoolClient::new(&e, &app).get_positions(&who);
        let mut keep = p.supply;
        for (id, shares) in p.collateral.iter() {
            keep.set(COLLATERAL + id, shares);
        }
        Position {
            keep,
            debt: p.liabilities,
        }
    }
}
