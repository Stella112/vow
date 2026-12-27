//! The wallet's address book: which apps and names it knows, and how they get in.
use crate::types::{App, Change, End, Key, NewApp, No, Reader};
use soroban_sdk::{vec, Address, Bytes, Env, Error, Executable, IntoVal, String, Symbol, Vec};
use vow_position::Position;

const MAX_NAME: u32 = 32;
const MAX_DECIMALS: u32 = 18;

/// The fingerprint of the code a contract runs right now. An account or an empty address has none.
pub fn code_of(e: &Env, at: &Address) -> Result<Bytes, No> {
    match at.executable() {
        Some(Executable::Wasm(hash)) => Ok(hash.into()),
        Some(Executable::StellarAsset) => Ok(Bytes::from_slice(e, b"stellar asset")),
        _ => Err(No::UnknownApp),
    }
}

pub fn app(e: &Env, at: &Address) -> Result<App, No> {
    e.storage()
        .instance()
        .get(&Key::App(at.clone()))
        .ok_or(No::UnknownApp)
}

/// The app if it still runs the code it had when the owner added it. Its reader too.
pub fn unchanged(e: &Env, at: &Address) -> Result<App, No> {
    let app = app(e, at)?;
    if code_of(e, at) != Ok(app.code.clone()) {
        return Err(No::CodeChanged);
    }
    for reader in app.reader.iter() {
        if code_of(e, &reader.at) != Ok(reader.code.clone()) {
            return Err(No::CodeChanged);
        }
    }
    Ok(app)
}

pub fn balance(e: &Env, coin: &Address, who: &Address) -> Result<i128, No> {
    let args = (who.clone(),).into_val(e);
    match e.try_invoke_contract::<i128, Error>(coin, &Symbol::new(e, "balance"), args) {
        Ok(Ok(n)) => Ok(n),
        _ => Err(No::CannotRead),
    }
}

pub fn read_position(
    e: &Env,
    reader: &Address,
    app: &Address,
    who: &Address,
) -> Result<Position, No> {
    let args = (app.clone(), who.clone()).into_val(e);
    match e.try_invoke_contract::<Position, Error>(reader, &Symbol::new(e, "look"), args) {
        Ok(Ok(position)) => Ok(position),
        _ => Err(No::CannotRead),
    }
}

/// Rules that hold for an ending whoever wrote it. `say` and `run` both use this,
/// so an ending that breaks them is never read aloud.
pub fn check_end(e: &Env, end: &End) -> Result<(), No> {
    let me = e.current_contract_address();
    for (coin, keep) in end.coins.iter() {
        if !app(e, &coin)?.coin || keep.least < 0 || keep.most_out < 0 {
            return Err(No::BadEnding);
        }
    }
    for (i, g) in (0u32..).zip(end.gets.iter()) {
        if !app(e, &g.coin)?.coin || g.amount <= 0 || g.who == me {
            return Err(No::BadEnding);
        }
        if end
            .gets
            .iter()
            .skip(i as usize + 1)
            .any(|x| x.who == g.who && x.coin == g.coin)
        {
            return Err(No::BadEnding);
        }
    }
    for (i, l) in (0u32..).zip(end.lines.iter()) {
        if app(e, &l.app)?.reader.is_empty() || l.amount < 0 || l.by < 0 {
            return Err(No::BadEnding);
        }
        if end
            .lines
            .iter()
            .skip(i as usize + 1)
            .any(|x| x.app == l.app && x.id == l.id && x.debt == l.debt)
        {
            return Err(No::BadEnding);
        }
    }
    Ok(())
}

/// Letters, single spaces, hyphens and apostrophes only. No digits or full stops, so a
/// name can never sound like an amount or like the end of a sentence.
fn plain_name(e: &Env, name: &String) -> Result<Bytes, No> {
    let text = name.to_bytes();
    if text.is_empty() || text.len() > MAX_NAME {
        return Err(No::BadName);
    }
    let mut lower = Bytes::new(e);
    let mut before = b' ';
    for c in text.iter() {
        let ok =
            c.is_ascii_alphabetic() || ((c == b' ' || c == b'-' || c == b'\'') && before != b' ');
        if !ok {
            return Err(No::BadName);
        }
        lower.push_back(c.to_ascii_lowercase());
        before = c;
    }
    let reserved = Bytes::from_slice(e, b"somebody new");
    if before == b' ' || (lower.len() >= 12 && lower.slice(0..12) == reserved) {
        return Err(No::BadName);
    }
    Ok(lower)
}

fn free_name(e: &Env, who: &Address, name: &String) -> Result<(), No> {
    let store = e.storage().instance();
    let lower = plain_name(e, name)?;
    if store.has(&Key::Taken(lower)) || store.has(&Key::Name(who.clone())) {
        return Err(No::NameTaken);
    }
    Ok(())
}

fn meet(e: &Env, new: &NewApp) -> Result<App, No> {
    let me = e.current_contract_address();
    if new.at == me || new.can.is_empty() || new.decimals > MAX_DECIMALS {
        return Err(No::BadChange);
    }
    if new.can.contains(Symbol::new(e, "approve")) {
        return Err(No::NotAllowedThere);
    }
    if e.storage().instance().has(&Key::App(new.at.clone())) {
        return Err(No::BadChange);
    }
    free_name(e, &new.at, &new.name)?;
    let code = code_of(e, &new.at)?;
    if !new.coin && balance(e, &new.at, &me).is_ok() {
        // It keeps balances, so it is a coin. Said otherwise, nobody would watch the balance.
        return Err(No::BadChange);
    }
    if new.coin {
        // The website cannot be allowed to choose this: it would change every amount read aloud.
        let real =
            e.try_invoke_contract::<u32, Error>(&new.at, &Symbol::new(e, "decimals"), Vec::new(e));
        if real != Ok(Ok(new.decimals)) {
            return Err(No::BadChange);
        }
    }
    let mut reader = Vec::new(e);
    if let Some(at) = &new.reader {
        let code = code_of(e, at)?;
        read_position(e, at, &new.at, &me)?;
        reader.push_back(Reader {
            at: at.clone(),
            code,
        });
    }
    Ok(App {
        can: new.can.clone(),
        coin: new.coin,
        decimals: new.decimals,
        code,
        reader,
    })
}

/// Checks a change without making it. For a new app, returns what the wallet sees today.
pub fn check_change(e: &Env, change: &Change) -> Result<Vec<App>, No> {
    let store = e.storage().instance();
    match change {
        Change::AddApp(new) => return Ok(vec![e, meet(e, new)?]),
        Change::RemoveApp(at) => {
            app(e, at)?;
        }
        Change::AddName(new) => {
            if new.who == e.current_contract_address() {
                return Err(No::BadChange);
            }
            free_name(e, &new.who, &new.name)?;
        }
        Change::RemoveName(who) => {
            // An app keeps its name until the app itself is removed.
            if !store.has(&Key::Name(who.clone())) || store.has(&Key::App(who.clone())) {
                return Err(No::BadChange);
            }
        }
    }
    Ok(Vec::new(e))
}

fn set_name(e: &Env, who: &Address, name: &String) -> Result<(), No> {
    let store = e.storage().instance();
    store.set(&Key::Taken(plain_name(e, name)?), who);
    store.set(&Key::Name(who.clone()), name);
    Ok(())
}

fn forget_name(e: &Env, who: &Address) -> Result<(), No> {
    let store = e.storage().instance();
    let name: String = store.get(&Key::Name(who.clone())).ok_or(No::BadChange)?;
    store.remove(&Key::Taken(plain_name(e, &name)?));
    store.remove(&Key::Name(who.clone()));
    Ok(())
}

/// Every yes given before this moment stops counting.
pub fn new_rules(e: &Env) {
    let store = e.storage().instance();
    let rules: u32 = store.get(&Key::Rules).unwrap_or(0);
    store.set(&Key::Rules, &(rules + 1));
}

/// Makes a change that `check_change` has just accepted.
pub fn make_change(e: &Env, change: &Change, app: &Vec<App>) -> Result<(), No> {
    new_rules(e);
    let store = e.storage().instance();
    match change {
        Change::AddApp(new) => {
            store.set(
                &Key::App(new.at.clone()),
                &app.first().ok_or(No::BadChange)?,
            );
            set_name(e, &new.at, &new.name)
        }
        Change::RemoveApp(at) => {
            store.remove(&Key::App(at.clone()));
            forget_name(e, at)
        }
        Change::AddName(new) => set_name(e, &new.who, &new.name),
        Change::RemoveName(who) => forget_name(e, who),
    }
}
