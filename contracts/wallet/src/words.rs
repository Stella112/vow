//! Every sentence the owner hears about an ending or a change is written here, on chain.
use crate::{
    book,
    types::{Change, End, Key, No},
};
use soroban_sdk::{xdr::ToXdr, Address, Bytes, Env, String, Symbol};

fn number(out: &mut Bytes, mut n: u128) {
    let mut digits = [0u8; 39];
    let mut at = digits.len();
    loop {
        at -= 1;
        digits[at] = b'0' + (n % 10) as u8;
        n /= 10;
        if n == 0 {
            break;
        }
    }
    out.extend_from_slice(&digits[at..]);
}

/// 500000000 with 7 decimals is written "50". Never negative: `book::check_end` refuses that.
fn amount(out: &mut Bytes, n: i128, decimals: u32) {
    let unit = 10u128.pow(decimals);
    let n = n.unsigned_abs();
    number(out, n / unit);
    let mut rest = n % unit;
    if rest > 0 {
        out.push_back(b'.');
        let mut place = unit / 10;
        while rest > 0 {
            out.push_back(b'0' + (rest / place) as u8);
            rest %= place;
            place /= 10;
        }
    }
}

/// Twenty digits made from the whole address, in groups of four so they can be heard.
/// Fewer could be matched by a thief who tries many addresses.
fn code(e: &Env, out: &mut Bytes, who: &Address) {
    let hash = e.crypto().sha256(&who.clone().to_xdr(e)).to_array();
    let mut n = 0u128;
    for byte in &hash[..16] {
        n = (n << 8) | u128::from(*byte);
    }
    n %= 100_000_000_000_000_000_000;
    out.extend_from_slice(b", code");
    let mut place = 10_000_000_000_000_000_000u128;
    for i in 0..20 {
        if i % 4 == 0 {
            out.push_back(b' ');
        }
        out.push_back(b'0' + (n / place % 10) as u8);
        place /= 10;
    }
}

fn name(e: &Env, out: &mut Bytes, who: &Address) {
    match e
        .storage()
        .instance()
        .get::<_, String>(&Key::Name(who.clone()))
    {
        Some(known) => out.append(&known.to_bytes()),
        None => {
            out.extend_from_slice(b"SOMEBODY NEW");
            code(e, out, who);
        }
    }
}

/// A contract cannot read a symbol's letters directly, so take them from its XDR:
/// four bytes of type, four of length, then the letters.
fn symbol(e: &Env, out: &mut Bytes, s: &Symbol) {
    let xdr = s.to_xdr(e);
    let len = xdr.get_unchecked(7) as u32;
    out.append(&xdr.slice(8..8 + len));
}

pub fn ending(e: &Env, end: &End) -> Result<String, No> {
    let mut out = Bytes::new(e);
    for g in end.gets.iter() {
        name(e, &mut out, &g.who);
        out.extend_from_slice(b" gets ");
        amount(&mut out, g.amount, book::app(e, &g.coin)?.decimals);
        out.push_back(b' ');
        name(e, &mut out, &g.coin);
        out.extend_from_slice(b". ");
    }
    for (coin, keep) in end.coins.iter() {
        let decimals = book::app(e, &coin)?.decimals;
        out.extend_from_slice(b"You pay at most ");
        amount(&mut out, keep.most_out, decimals);
        out.push_back(b' ');
        name(e, &mut out, &coin);
        out.extend_from_slice(b" and keep at least ");
        amount(&mut out, keep.least, decimals);
        out.extend_from_slice(b". ");
    }
    for line in end.lines.iter() {
        out.extend_from_slice(if line.debt {
            b"Your debt number "
        } else {
            b"Your savings number "
        });
        number(&mut out, line.id.into());
        out.extend_from_slice(b" in ");
        name(e, &mut out, &line.app);
        out.extend_from_slice(if line.debt { b" ends at " } else { b" end at " });
        let decimals = book::app(e, &line.app)?.decimals;
        amount(&mut out, line.amount, decimals);
        out.extend_from_slice(if line.debt {
            b" units or less, and rises by at most "
        } else {
            b" units or more, and fall by at most "
        });
        amount(&mut out, line.by, decimals);
        // An app may count shares instead of coins, as Blend does.
        out.extend_from_slice(b" units");
        out.extend_from_slice(b". ");
    }
    out.extend_from_slice(b"Nothing else changes.");
    Ok(out.into())
}

pub fn change(e: &Env, change: &Change) -> String {
    let mut out = Bytes::new(e);
    match change {
        Change::AddApp(new) => {
            out.extend_from_slice(b"Add the app ");
            out.append(&new.name.to_bytes());
            code(e, &mut out, &new.at);
            out.extend_from_slice(b". The wallet may ask it to: ");
            for (i, f) in new.can.iter().enumerate() {
                if i > 0 {
                    out.extend_from_slice(b", ");
                }
                symbol(e, &mut out, &f);
            }
            out.extend_from_slice(if new.coin {
                b". It is a coin with "
            } else {
                b". It is not a coin. Its numbers have "
            });
            number(&mut out, new.decimals.into());
            out.extend_from_slice(b" decimal places. ");
            match &new.reader {
                Some(reader) => {
                    out.extend_from_slice(b"Your savings there are read by ");
                    name(e, &mut out, reader);
                    out.push_back(b'.');
                }
                None if new.coin => out.extend_from_slice(b"No savings are read there."),
                None => out.extend_from_slice(
                    b"Warning: nothing reads your savings there, so this wallet cannot protect them.",
                ),
            }
        }
        Change::RemoveApp(at) => {
            out.extend_from_slice(b"Remove the app ");
            name(e, &mut out, at);
            out.push_back(b'.');
        }
        Change::AddName(new) => {
            out.extend_from_slice(b"Give the name ");
            out.append(&new.name.to_bytes());
            out.extend_from_slice(b" to ");
            name(e, &mut out, &new.who);
            out.push_back(b'.');
        }
        Change::RemoveName(who) => {
            out.extend_from_slice(b"Forget the name ");
            name(e, &mut out, who);
            out.push_back(b'.');
        }
    }
    out.into()
}
