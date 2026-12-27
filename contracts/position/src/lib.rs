//! The one answer every reader contract gives: what the owner has inside an app.
#![no_std]
use soroban_sdk::{contracttype, Map};

/// `keep` holds numbers that may not fall (savings). `debt` holds numbers that may not rise.
#[contracttype]
#[derive(Clone, Debug, PartialEq)]
pub struct Position {
    pub keep: Map<u32, i128>,
    pub debt: Map<u32, i128>,
}
