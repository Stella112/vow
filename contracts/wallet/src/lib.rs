//! VOW wallet. The owner signs an ENDING, never a set of instructions. If the real result
//! breaks that ending, the whole transaction is undone. Not audited. Testnet only.
#![no_std]

mod book;
mod guard;
mod passkey;
mod types;
mod words;

pub use passkey::base64url;
pub use types::*;

use soroban_sdk::{
    auth::{Context, CustomAccountInterface},
    contract, contractimpl,
    crypto::Hash,
    Address, BytesN, Env, Map, String, Symbol, Vec,
};

/// An approval may be used for at most this many seconds.
pub const LONGEST_YES: u64 = 300;
const MOST_WAITING: u32 = 20;
const DAY: u32 = 17_280;

#[contract]
pub struct Wallet;

/// Keeps the wallet alive on the ledger. Called by everything that changes state.
fn stay_alive(e: &Env) {
    e.storage().instance().extend_ttl(30 * DAY, 90 * DAY);
}

fn setup(e: &Env) -> Result<Setup, No> {
    e.storage().instance().get(&Key::Setup).ok_or(No::NotSetUp)
}

fn waiting(e: &Env) -> Map<u32, Waiting> {
    let list = e.storage().instance().get(&Key::Changes);
    list.unwrap_or_else(|| Map::new(e))
}

#[contractimpl]
impl Wallet {
    pub fn __constructor(
        e: Env,
        owner: BytesN<65>,
        setup: Setup,
        apps: Vec<NewApp>,
        names: Vec<NewName>,
    ) -> Result<(), No> {
        let me = e.current_contract_address();
        if owner.get_unchecked(0) != 4
            || setup.recovery == me
            || setup.change_wait == 0
            || setup.recovery_wait == 0
        {
            return Err(No::BadChange);
        }
        let store = e.storage().instance();
        store.set(&Key::Owner, &owner);
        store.set(&Key::Setup, &setup);
        for app in apps.iter() {
            let change = Change::AddApp(app);
            book::make_change(&e, &change, &book::check_change(&e, &change)?)?;
        }
        for name in names.iter() {
            let change = Change::AddName(name);
            book::make_change(&e, &change, &book::check_change(&e, &change)?)?;
        }
        stay_alive(&e);
        Ok(())
    }

    /// Makes the calls in `steps`, or undoes all of them if they do not finish as `end` says.
    pub fn run(e: Env, steps: Vec<Step>, end: End) -> Result<(), No> {
        e.current_contract_address().require_auth();
        let now = e.ledger().timestamp();
        if now > end.until {
            return Err(No::TooLate);
        }
        if end.until > now.saturating_add(LONGEST_YES) {
            return Err(No::TooLong);
        }
        if end.rules != Self::rules(e.clone()) {
            return Err(No::OldRules);
        }
        // Persistent storage: an old number is archived but never forgotten. If this payment is
        // refused, writing the number is undone too, so the owner can try again.
        let paid = Key::Paid(end.id.clone());
        if e.storage().persistent().has(&paid) {
            return Err(No::AlreadyPaid);
        }
        e.storage().persistent().set(&paid, &true);
        stay_alive(&e);
        guard::run(&e, &steps, &end)
    }

    /// The exact sentence for an ending, written from the same value the owner signs.
    pub fn say(e: Env, end: End) -> Result<String, No> {
        book::check_end(&e, &end)?;
        words::ending(&e, &end)
    }

    /// Asks to add or remove an app or a name. Returns the number of the waiting change.
    pub fn propose(e: Env, change: Change) -> Result<u32, No> {
        e.current_contract_address().require_auth();
        let app = book::check_change(&e, &change)?;
        let mut list = waiting(&e);
        if list.len() >= MOST_WAITING {
            return Err(No::BadChange);
        }
        let store = e.storage().instance();
        let id: u32 = store.get(&Key::NextChange).unwrap_or(1);
        let ready = e.ledger().timestamp() + setup(&e)?.change_wait;
        list.set(id, Waiting { change, app, ready });
        store.set(&Key::NextChange, &(id + 1));
        store.set(&Key::Changes, &list);
        stay_alive(&e);
        Ok(id)
    }

    /// Makes a change count once its wait is over. Anybody may call this: the owner already agreed.
    pub fn apply(e: Env, id: u32) -> Result<(), No> {
        let mut list = waiting(&e);
        let item = list.get(id).ok_or(No::NothingWaiting)?;
        if e.ledger().timestamp() < item.ready {
            return Err(No::MustWait);
        }
        // The app must still be the one the owner heard about.
        let app = book::check_change(&e, &item.change)?;
        if app != item.app {
            return Err(No::CodeChanged);
        }
        book::make_change(&e, &item.change, &app)?;
        list.remove(id);
        e.storage().instance().set(&Key::Changes, &list);
        stay_alive(&e);
        Ok(())
    }

    pub fn cancel(e: Env, id: u32) -> Result<(), No> {
        e.current_contract_address().require_auth();
        let mut list = waiting(&e);
        list.remove(id).ok_or(No::NothingWaiting)?;
        e.storage().instance().set(&Key::Changes, &list);
        stay_alive(&e);
        Ok(())
    }

    pub fn say_change(e: Env, change: Change) -> Result<String, No> {
        book::check_change(&e, &change)?;
        Ok(words::change(&e, &change))
    }

    /// The recovery address asks for a new passkey. Asking again starts the wait again.
    pub fn ask_recovery(e: Env, new_key: BytesN<65>) -> Result<(), No> {
        let setup = setup(&e)?;
        setup.recovery.require_auth();
        if new_key.get_unchecked(0) != 4 {
            return Err(No::BadChange);
        }
        let ready = e.ledger().timestamp() + setup.recovery_wait;
        let ask = Recovery {
            key: new_key,
            ready,
        };
        e.storage().instance().set(&Key::Recovery, &ask);
        stay_alive(&e);
        Ok(())
    }

    /// Anybody may finish it once the wait is over. Changes the old key was waiting for are dropped.
    pub fn finish_recovery(e: Env) -> Result<(), No> {
        let store = e.storage().instance();
        let ask: Recovery = store.get(&Key::Recovery).ok_or(No::NothingWaiting)?;
        if e.ledger().timestamp() < ask.ready {
            return Err(No::MustWait);
        }
        store.set(&Key::Owner, &ask.key);
        store.remove(&Key::Recovery);
        store.remove(&Key::Changes);
        book::new_rules(&e);
        stay_alive(&e);
        Ok(())
    }

    pub fn stop_recovery(e: Env) -> Result<(), No> {
        e.current_contract_address().require_auth();
        let store = e.storage().instance();
        if !store.has(&Key::Recovery) {
            return Err(No::NothingWaiting);
        }
        store.remove(&Key::Recovery);
        stay_alive(&e);
        Ok(())
    }

    // What the page needs to show. None of these change anything.

    /// Part of every ending. A yes given under older rules is refused.
    pub fn rules(e: Env) -> u32 {
        e.storage().instance().get(&Key::Rules).unwrap_or(0)
    }

    pub fn app(e: Env, at: Address) -> Option<App> {
        e.storage().instance().get(&Key::App(at))
    }

    pub fn name(e: Env, who: Address) -> Option<String> {
        e.storage().instance().get(&Key::Name(who))
    }

    pub fn changes(e: Env) -> Map<u32, Waiting> {
        waiting(&e)
    }

    pub fn recovery(e: Env) -> Option<Recovery> {
        e.storage().instance().get(&Key::Recovery)
    }
}

#[contractimpl]
impl CustomAccountInterface for Wallet {
    type Signature = Passkey;
    type Error = No;

    /// One passkey answer approves exactly one call, and only one of these four on this wallet.
    fn __check_auth(
        e: Env,
        payload: Hash<32>,
        answer: Passkey,
        calls: Vec<Context>,
    ) -> Result<(), No> {
        let allowed = ["run", "propose", "cancel", "stop_recovery"];
        match (calls.len(), calls.first()) {
            (1, Some(Context::Contract(call)))
                if call.contract == e.current_contract_address()
                    && allowed.iter().any(|f| call.fn_name == Symbol::new(&e, f)) => {}
            _ => return Err(No::OnlyEndings),
        }
        passkey::check(&e, &payload, &answer)
    }
}
