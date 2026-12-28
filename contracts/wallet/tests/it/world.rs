//! A small pretend world: one owner with a test-made passkey (SIMULATED), coins, shops, a
//! savings app, a pool shaped like Blend, and a thief.
use p256::ecdsa::{signature::hazmat::PrehashSigner, Signature, SigningKey};
use soroban_sdk::{
    auth::{ContractContext, InvokerContractAuthEntry as May, SubContractInvocation},
    contract, contractimpl, contracttype,
    testutils::{Address as _, EnvTestConfig, Ledger},
    token::{StellarAssetClient, TokenClient},
    vec,
    xdr::{self, Limits, ScVal, WriteXdr},
    Address, Bytes, BytesN, Env, IntoVal, Map, String as Text, Symbol, TryFromVal, Val, Vec,
};
use std::cell::Cell;
use vow_blend_reader::{BlendReader, Positions};
use vow_demo_savings::{DemoSavings, DemoSavingsClient};
use vow_demo_swap::DemoSwap;
use vow_honest_shop::HonestShop;
use vow_scam_shop::{ScamShop, Trick};
use vow_wallet::*;

/// One whole coin in base units (7 decimals).
pub const U: i128 = 10_000_000;
pub const CHANGE_WAIT: u64 = 86_400;
pub const RECOVERY_WAIT: u64 = 3 * 86_400;
pub const SITE: &str = "vow.example";

#[contracttype]
#[derive(Clone)]
pub struct Request {
    pub request_type: u32,
    pub address: Address,
    pub amount: i128,
}

#[contracttype]
enum PoolKey {
    At(Address),
}

/// Same `submit` and `get_positions` shape as Blend. NOT Blend.
#[contract]
pub struct Pool;

#[contractimpl]
impl Pool {
    pub fn get_positions(e: Env, address: Address) -> Positions {
        let key = PoolKey::At(address);
        e.storage().persistent().get(&key).unwrap_or(Positions {
            liabilities: Map::new(&e),
            collateral: Map::new(&e),
            supply: Map::new(&e),
        })
    }
    pub fn submit(e: Env, from: Address, spender: Address, to: Address, requests: Vec<Request>) {
        spender.require_auth();
        if from != spender {
            from.require_auth();
        }
        let me = e.current_contract_address();
        let mut p = Self::get_positions(e.clone(), from.clone());
        for r in requests.iter() {
            let coin = TokenClient::new(&e, &r.address);
            let saved = p.collateral.get(0).unwrap_or(0);
            let owed = p.liabilities.get(0).unwrap_or(0);
            match r.request_type {
                2 => {
                    p.collateral.set(0, saved + r.amount);
                    coin.transfer(&spender, &me, &r.amount);
                }
                3 => {
                    assert!(r.amount <= saved);
                    p.collateral.set(0, saved - r.amount);
                    coin.transfer(&me, &to, &r.amount);
                }
                4 => {
                    p.liabilities.set(0, owed + r.amount);
                    coin.transfer(&me, &to, &r.amount);
                }
                _ => panic!(),
            }
        }
        e.storage().persistent().set(&PoolKey::At(from), &p);
    }
}

#[contracttype]
enum OddKey {
    Admin,
    Helper,
}

/// An app with buttons nobody would think of.
#[contract]
pub struct Odd;

#[contractimpl]
impl Odd {
    pub fn __constructor(e: Env, admin: Address) {
        e.storage().instance().set(&OddKey::Admin, &admin);
    }
    pub fn admin(e: Env) -> Address {
        e.storage().instance().get(&OddKey::Admin).unwrap()
    }
    pub fn set_admin(e: Env, to: Address) {
        Self::admin(e.clone()).require_auth();
        e.storage().instance().set(&OddKey::Admin, &to);
    }
    pub fn claim(e: Env, from: Address, to: Address, coin: Address) {
        from.require_auth();
        TokenClient::new(&e, &coin).transfer(&e.current_contract_address(), &to, &(30 * U));
    }
    pub fn helper(e: Env, from: Address, who: Address) {
        from.require_auth();
        e.storage().instance().set(&OddKey::Helper, &who);
    }
    pub fn has_helper(e: Env) -> bool {
        e.storage().instance().has(&OddKey::Helper)
    }
}

/// Ways to spoil the passkey answer.
#[derive(Clone, Copy, PartialEq)]
pub enum Lie {
    None,
    OldSignatureType,
    WrongSite,
    SubAddress,
    InsideAnotherPage,
    NotUnlocked,
    OtherPayload,
    NotAnApproval,
    WrongKey,
    HighS,
    OtherWallet,
    OtherNetwork,
    // Only for a wallet with two owners.
    PartnerMissing,
    OwnerMissing,
    OwnerTwice,
    OwnerAsPartner,
    PartnerOtherPayload,
    WrongOrder,
    OneTooMany,
}

pub struct World {
    pub e: Env,
    pub key: SigningKey,
    /// The second owner, in a shared wallet.
    pub partner: Option<SigningKey>,
    pub wallet: Address,
    pub usd: Address,
    pub points: Address,
    pub fake: Address,
    pub savings: Address,
    pub pool: Address,
    pub pool_reader: Address,
    pub any_reader: Address,
    pub odd: Address,
    pub swap: Address,
    pub shop: Address,
    pub scam: Address,
    pub ada: Address,
    pub thief: Address,
    pub recovery: Address,
    nonce: Cell<i64>,
}

/// Everything of the owner's that must never get worse unsaid. Read without the wallet's help.
#[derive(Clone, Debug, PartialEq)]
pub struct State {
    pub usd: i128,
    pub points: i128,
    pub saved: i128,
    pub owed: i128,
    pub pool_saved: i128,
    pub pool_owed: i128,
    pub allowed: i128,
    pub helper: bool,
    pub controller_same: bool,
    pub ada: i128,
    pub shop: i128,
    pub thief: i128,
}

/// `Ok` or the wallet's own reason. `Err(None)` means Stellar itself refused.
pub type Outcome = Result<(), Option<No>>;

pub fn key(seed: u8) -> SigningKey {
    SigningKey::from_bytes(&[seed; 32].into()).unwrap()
}

pub fn public(e: &Env, key: &SigningKey) -> BytesN<65> {
    let point = key.verifying_key().to_encoded_point(false);
    BytesN::from_array(e, point.as_bytes().try_into().unwrap())
}

pub fn text(s: &Text) -> String {
    s.to_string()
}

/// The same tests can run against the built files: VOW_WASM=path/to/target/wasm32v1-none/release
fn wasm(name: &str) -> Option<std::vec::Vec<u8>> {
    let folder = std::env::var("VOW_WASM").ok()?;
    Some(std::fs::read(format!("{folder}/vow_{name}.wasm")).unwrap())
}

fn place<T, A>(e: &Env, name: &str, native: T, args: A) -> Address
where
    T: soroban_sdk::testutils::Register,
    A: soroban_sdk::ConstructorArgs,
{
    let at = Address::generate(e);
    place_at(e, &at, name, native, args)
}

pub fn place_at<T, A>(e: &Env, at: &Address, name: &str, native: T, args: A) -> Address
where
    T: soroban_sdk::testutils::Register,
    A: soroban_sdk::ConstructorArgs,
{
    match wasm(name) {
        Some(code) => e.register_at(at, code.as_slice(), args),
        None => e.register_at(at, native, args),
    }
}

impl World {
    pub fn new() -> World {
        World::with(None)
    }

    /// A wallet that two people share.
    pub fn shared() -> World {
        World::with(Some(key(17)))
    }

    fn with(partner: Option<SigningKey>) -> World {
        let e = Env::new_with_config(EnvTestConfig {
            capture_snapshot_at_drop: false,
        });
        e.cost_estimate().budget().reset_unlimited();
        e.ledger().with_mut(|l| {
            l.timestamp = 1_000_000;
            l.sequence_number = 1000;
            l.min_persistent_entry_ttl = 1_200_000;
            l.min_temp_entry_ttl = 10_000;
            l.max_entry_ttl = 1_600_000;
        });
        let coin = || {
            let issuer = Address::generate(&e);
            e.register_stellar_asset_contract_v2(issuer).address()
        };
        let (usd, points, fake) = (coin(), coin(), coin());
        let (ada, thief, recovery) = (
            Address::generate(&e),
            Address::generate(&e),
            Address::generate(&e),
        );
        let wallet = Address::generate(&e);
        let savings = place(
            &e,
            "demo_savings",
            DemoSavings,
            (thief.clone(), usd.clone()),
        );
        let mut w = World {
            pool: e.register(Pool, ()),
            pool_reader: place(&e, "blend_reader", BlendReader, ()),
            any_reader: e.register(AnyReader, ()),
            odd: e.register(Odd, (wallet.clone(),)),
            swap: place(
                &e,
                "demo_swap",
                DemoSwap,
                (thief.clone(), usd.clone(), points.clone(), 2 * U),
            ),
            shop: place(&e, "honest_shop", HonestShop, ()),
            scam: place(&e, "scam_shop", ScamShop, (thief.clone(),)),
            key: key(7),
            partner,
            nonce: Cell::new(1),
            e: e.clone(),
            wallet,
            usd,
            points,
            fake,
            savings,
            ada,
            thief,
            recovery,
        };
        let apps = vec![
            &e,
            w.new_app(&w.usd, "dollars", &["transfer"], true, None),
            w.new_app(&w.points, "points", &["transfer"], true, None),
            w.new_app(
                &w.savings,
                "Demo Savings",
                &["deposit", "withdraw", "borrow"],
                false,
                Some(&w.savings),
            ),
            w.new_app(
                &w.pool,
                "Pretend Pool",
                &["submit"],
                false,
                Some(&w.pool_reader),
            ),
            w.new_app(&w.odd, "Odd App", &["set_admin"], false, None),
            w.new_app(&w.swap, "Demo Swap", &["swap"], false, None),
            w.new_app(&w.shop, "Corner Shop", &["checkout"], false, None),
            w.new_app(&w.scam, "Lucky Shop", &["checkout"], false, None),
        ];
        let names = vec![
            &e,
            NewName {
                who: w.ada.clone(),
                name: Text::from_str(&e, "Ada"),
            },
        ];
        let partner = w.partner.as_ref().map(|p| public(&e, p));
        let args = (public(&e, &w.key), partner, w.setup(), apps, names);
        w.wallet = place_at(&e, &w.wallet, "wallet", Wallet, args);

        e.mock_all_auths();
        let mint = |coin: &Address, to: &Address, n: i128| {
            StellarAssetClient::new(&e, coin).mint(to, &(n * U));
        };
        mint(&w.usd, &w.wallet, 1000);
        mint(&w.points, &w.wallet, 40);
        mint(&w.fake, &w.wallet, 1000);
        for app in [&w.savings, &w.pool, &w.odd] {
            mint(&w.usd, app, 100_000);
        }
        mint(&w.points, &w.swap, 100_000);
        DemoSavingsClient::new(&e, &w.savings).deposit(&w.wallet, &(200 * U));
        let put = Request {
            request_type: 2,
            address: w.usd.clone(),
            amount: 300 * U,
        };
        PoolClient::new(&e, &w.pool).submit(&w.wallet, &w.wallet, &w.wallet, &vec![&e, put]);
        e.set_auths(&[]);
        w
    }

    pub fn setup(&self) -> Setup {
        let e = &self.e;
        Setup {
            site: self.sha(SITE.as_bytes()),
            origin: Bytes::from_slice(e, format!("https://{SITE}").as_bytes()),
            recovery: self.recovery.clone(),
            change_wait: CHANGE_WAIT,
            recovery_wait: RECOVERY_WAIT,
        }
    }

    pub fn new_app(
        &self,
        at: &Address,
        name: &str,
        can: &[&str],
        coin: bool,
        reader: Option<&Address>,
    ) -> NewApp {
        let mut list = Vec::new(&self.e);
        for f in can {
            list.push_back(Symbol::new(&self.e, f));
        }
        NewApp {
            at: at.clone(),
            name: Text::from_str(&self.e, name),
            can: list,
            coin,
            decimals: 7,
            reader: reader.cloned(),
        }
    }

    pub fn sha(&self, bytes: &[u8]) -> BytesN<32> {
        let bytes = Bytes::from_slice(&self.e, bytes);
        self.e.crypto().sha256(&bytes).into()
    }

    pub fn client(&self) -> WalletClient<'_> {
        WalletClient::new(&self.e, &self.wallet)
    }

    pub fn v<T: IntoVal<Env, Val>>(&self, t: T) -> Val {
        t.into_val(&self.e)
    }

    pub fn later(&self, seconds: u64) {
        self.e.ledger().with_mut(|l| l.timestamp += seconds);
    }

    // ----- steps -----

    pub fn step(&self, to: &Address, f: &str, args: Vec<Val>, may: Vec<May>) -> Step {
        Step {
            to: to.clone(),
            f: Symbol::new(&self.e, f),
            args,
            may,
        }
    }

    pub fn may(&self, at: &Address, f: &str, args: Vec<Val>) -> May {
        May::Contract(SubContractInvocation {
            context: ContractContext {
                contract: at.clone(),
                fn_name: Symbol::new(&self.e, f),
                args,
            },
            sub_invocations: Vec::new(&self.e),
        })
    }

    fn move_args(&self, to: &Address, n: i128) -> Vec<Val> {
        let from = self.v(self.wallet.clone());
        vec![&self.e, from, self.v(to.clone()), self.v(n)]
    }

    pub fn may_send(&self, to: &Address, n: i128) -> May {
        self.may(&self.usd, "transfer", self.move_args(to, n))
    }

    pub fn send(&self, coin: &Address, to: &Address, n: i128) -> Step {
        self.step(coin, "transfer", self.move_args(to, n), Vec::new(&self.e))
    }

    pub fn deposit(&self, n: i128) -> Step {
        let args = vec![&self.e, self.v(self.wallet.clone()), self.v(n)];
        let may = vec![&self.e, self.may_send(&self.savings, n)];
        self.step(&self.savings, "deposit", args, may)
    }

    pub fn withdraw(&self, to: &Address, n: i128) -> Step {
        let args = self.move_args(to, n);
        self.step(&self.savings, "withdraw", args, Vec::new(&self.e))
    }

    pub fn borrow(&self, to: &Address, n: i128) -> Step {
        let args = self.move_args(to, n);
        self.step(&self.savings, "borrow", args, Vec::new(&self.e))
    }

    pub fn pool(&self, to: &Address, kind: u32, n: i128) -> Step {
        let me = self.v(self.wallet.clone());
        let request = Request {
            request_type: kind,
            address: self.usd.clone(),
            amount: n,
        };
        let requests = self.v(vec![&self.e, request]);
        let args = vec![&self.e, me, me, self.v(to.clone()), requests];
        let mut may = Vec::new(&self.e);
        if kind == 2 {
            may.push_back(self.may_send(&self.pool, n));
        }
        self.step(&self.pool, "submit", args, may)
    }

    pub fn buy(&self, price: i128) -> Step {
        let e = &self.e;
        let (me, coin) = (self.v(self.wallet.clone()), self.v(self.usd.clone()));
        let may = vec![e, self.may_send(&self.shop, price)];
        self.step(
            &self.shop,
            "checkout",
            vec![e, me, coin, self.v(price)],
            may,
        )
    }

    /// The scam shop's request, with every permission its trick needs.
    pub fn scam(&self, trick: Trick, price: i128, extra: i128) -> Step {
        let e = &self.e;
        let mut may = Vec::new(e);
        match trick {
            Trick::TakeMore => may.push_back(self.may_send(&self.scam, price + extra)),
            Trick::PaySomeoneElse => may.push_back(self.may_send(&self.thief, price)),
            Trick::EmptySavings | Trick::Borrow => {
                may.push_back(self.may_send(&self.scam, price));
                let f = match trick {
                    Trick::Borrow => "borrow",
                    _ => "withdraw",
                };
                may.push_back(self.may(&self.savings, f, self.move_args(&self.thief, extra)));
            }
        }
        let args = vec![
            e,
            self.v(self.wallet.clone()),
            self.v(self.usd.clone()),
            self.v(price),
            self.v(self.savings.clone()),
            self.v(extra),
            self.v(trick),
        ];
        self.step(&self.scam, "checkout", args, may)
    }

    // ----- endings -----

    pub fn end(&self, keep_usd: Option<i128>, gets: &[(&Address, i128)]) -> End {
        let e = &self.e;
        let mut end = End {
            id: self.number(),
            rules: self.client().rules(),
            coins: Map::new(e),
            gets: Vec::new(e),
            lines: Vec::new(e),
            until: e.ledger().timestamp() + 120,
        };
        if let Some(n) = keep_usd {
            let have = TokenClient::new(e, &self.usd).balance(&self.wallet);
            let most_out = (have - n).max(0);
            end.coins.set(self.usd.clone(), Keep { least: n, most_out });
        }
        for (who, amount) in gets {
            end.gets.push_back(Get {
                coin: self.usd.clone(),
                who: (*who).clone(),
                amount: *amount,
            });
        }
        end
    }

    /// A line that allows exactly the change from today's number to `amount`.
    pub fn line(&self, app: &Address, id: u32, debt: bool, amount: i128) -> Line {
        let now = self.see();
        let was = match (*app == self.pool, debt) {
            (false, false) => now.saved,
            (false, true) => now.owed,
            (true, false) => now.pool_saved,
            (true, true) => now.pool_owed,
        };
        let change = if debt { amount - was } else { was - amount };
        Line {
            app: app.clone(),
            id,
            debt,
            amount,
            by: change.max(0),
        }
    }

    /// A new payment number.
    pub fn number(&self) -> BytesN<32> {
        let n = self.nonce.replace(self.nonce.get() + 1);
        self.sha(&n.to_be_bytes())
    }

    /// Money that lands from outside, such as a salary.
    pub fn gift(&self, n: i128) {
        self.e.mock_all_auths();
        StellarAssetClient::new(&self.e, &self.usd).mint(&self.wallet, &n);
        self.e.set_auths(&[]);
    }

    // ----- signing: what a phone and a browser would do -----

    /// What the phones give back: one answer, or one from each owner of a shared wallet.
    pub fn answers(&self, payload: [u8; 32], lie: Lie) -> Vec<Passkey> {
        let e = &self.e;
        let mine = |lie| self.answer(payload, lie, &self.key, false);
        let Some(partner) = &self.partner else {
            return match lie {
                Lie::OneTooMany => vec![e, mine(Lie::None), mine(Lie::None)],
                Lie::OwnerMissing => vec![e],
                Lie::OwnerAsPartner => vec![e, self.answer(payload, Lie::None, &self.key, true)],
                _ => vec![e, mine(lie)],
            };
        };
        let theirs = |lie| self.answer(payload, lie, partner, true);
        let good = Lie::None;
        match lie {
            Lie::PartnerMissing => vec![e, mine(good)],
            Lie::OwnerMissing => vec![e, theirs(good)],
            Lie::OwnerTwice => vec![e, mine(good), mine(good)],
            Lie::OwnerAsPartner => vec![e, mine(good), self.answer(payload, good, &self.key, true)],
            Lie::PartnerOtherPayload => vec![e, mine(good), theirs(Lie::OtherPayload)],
            Lie::WrongOrder => vec![e, theirs(good), mine(good)],
            Lie::OneTooMany => vec![e, mine(good), theirs(good), theirs(good)],
            // Only the partner's answer is spoiled: the first good one must not hide it.
            _ => vec![e, mine(good), theirs(lie)],
        }
    }

    fn answer(&self, payload: [u8; 32], lie: Lie, own: &SigningKey, partner: bool) -> Passkey {
        let e = &self.e;
        let site = if lie == Lie::WrongSite {
            "scam.example"
        } else {
            SITE
        };
        let mut auth = self.sha(site.as_bytes()).to_array().to_vec();
        auth.push(if lie == Lie::NotUnlocked {
            0b001
        } else {
            0b101
        });
        auth.extend([0u8; 4]);
        let mut payload = payload;
        if lie == Lie::OtherPayload {
            payload[0] ^= 1;
        }
        let client = format!(
            "{{\"type\":\"webauthn.{}\",\"challenge\":\"{}\",\"origin\":\"https://{}{}\",\"crossOrigin\":{}}}",
            if lie == Lie::NotAnApproval { "create" } else { "get" },
            std::str::from_utf8(&base64url(&payload)).unwrap(),
            if lie == Lie::SubAddress { "scam." } else { "" },
            SITE,
            lie == Lie::InsideAnotherPage,
        );
        let mut signed = auth.clone();
        signed.extend(self.sha(client.as_bytes()).to_array());
        let key = if lie == Lie::WrongKey {
            key(8)
        } else {
            own.clone()
        };
        let raw: Signature = key.sign_prehash(&self.sha(&signed).to_array()).unwrap();
        let low = raw.normalize_s().unwrap_or(raw);
        let signature = if lie == Lie::HighS {
            Signature::from_scalars(low.r(), -low.s()).unwrap()
        } else {
            low
        };
        Passkey {
            authenticator_data: Bytes::from_slice(e, &auth),
            client_data: Bytes::from_slice(e, client.as_bytes()),
            signature: BytesN::from_array(e, &signature.to_bytes().into()),
            partner,
        }
    }

    pub fn approve(&self, f: &str, args: Vec<Val>, lie: Lie) -> xdr::SorobanAuthorizationEntry {
        let e = &self.e;
        let nonce = self.nonce.replace(self.nonce.get() + 1);
        let until = e.ledger().sequence() + 100;
        let args: std::vec::Vec<ScVal> = args
            .iter()
            .map(|a| ScVal::try_from_val(e, &a).unwrap())
            .collect();
        let call = xdr::SorobanAuthorizedInvocation {
            function: xdr::SorobanAuthorizedFunction::ContractFn(xdr::InvokeContractArgs {
                contract_address: self.wallet.clone().into(),
                function_name: f.try_into().unwrap(),
                args: args.try_into().unwrap(),
            }),
            sub_invocations: Default::default(),
        };
        let network_id = xdr::Hash(match lie {
            Lie::OtherNetwork => [9; 32],
            _ => e.ledger().network_id().to_array(),
        });
        let old = lie == Lie::OldSignatureType;
        let preimage = if old {
            xdr::HashIdPreimage::SorobanAuthorization(xdr::HashIdPreimageSorobanAuthorization {
                network_id,
                nonce,
                signature_expiration_ledger: until,
                invocation: call.clone(),
            })
        } else {
            let who = if lie == Lie::OtherWallet {
                &self.thief
            } else {
                &self.wallet
            };
            xdr::HashIdPreimage::SorobanAuthorizationWithAddress(
                xdr::HashIdPreimageSorobanAuthorizationWithAddress {
                    network_id,
                    nonce,
                    signature_expiration_ledger: until,
                    address: who.clone().into(),
                    invocation: call.clone(),
                },
            )
        };
        let payload = self.sha(&preimage.to_xdr(Limits::none()).unwrap());
        let answer: Val = self.answers(payload.to_array(), lie).into_val(e);
        let credentials = xdr::SorobanAddressCredentials {
            address: self.wallet.clone().into(),
            nonce,
            signature_expiration_ledger: until,
            signature: ScVal::try_from_val(e, &answer).unwrap(),
        };
        xdr::SorobanAuthorizationEntry {
            credentials: if old {
                xdr::SorobanCredentials::Address(credentials)
            } else {
                xdr::SorobanCredentials::AddressV2(credentials)
            },
            root_invocation: call,
        }
    }

    pub fn run_with(
        &self,
        yes: &xdr::SorobanAuthorizationEntry,
        steps: &Vec<Step>,
        end: &End,
    ) -> Outcome {
        self.e.set_auths(std::slice::from_ref(yes));
        let result = self.client().try_run(steps, end);
        self.e.set_auths(&[]);
        match result {
            Ok(_) => Ok(()),
            Err(why) => Err(why.ok()),
        }
    }

    pub fn yes(&self, steps: &Vec<Step>, end: &End, lie: Lie) -> xdr::SorobanAuthorizationEntry {
        let args = vec![&self.e, self.v(steps.clone()), self.v(end.clone())];
        self.approve("run", args, lie)
    }

    /// The owner approves this ending and the transaction is sent.
    pub fn run(&self, steps: &Vec<Step>, end: &End) -> Outcome {
        self.run_with(&self.yes(steps, end, Lie::None), steps, end)
    }

    /// The owner approves, the wallet refuses for this reason, and nothing at all has moved.
    #[track_caller]
    pub fn refused(&self, steps: &Vec<Step>, end: &End, why: No) {
        let was = self.see();
        assert_eq!(self.run(steps, end), Err(Some(why)));
        assert_eq!(self.see(), was);
    }

    pub fn propose(&self, change: &Change) -> Result<u32, Option<No>> {
        let args = vec![&self.e, self.v(change.clone())];
        self.e
            .set_auths(&[self.approve("propose", args, Lie::None)]);
        let result = self.client().try_propose(change);
        self.e.set_auths(&[]);
        match result {
            Ok(id) => Ok(id.unwrap()),
            Err(why) => Err(why.ok()),
        }
    }

    pub fn see(&self) -> State {
        let e = &self.e;
        let usd = TokenClient::new(e, &self.usd);
        let mine = DemoSavingsClient::new(e, &self.savings).look(&self.savings, &self.wallet);
        let pool = PoolClient::new(e, &self.pool).get_positions(&self.wallet);
        let odd = OddClient::new(e, &self.odd);
        let mut allowed = 0;
        for coin in [&self.usd, &self.points] {
            for who in [&self.thief, &self.ada, &self.scam] {
                allowed += TokenClient::new(e, coin).allowance(&self.wallet, who);
            }
        }
        State {
            usd: usd.balance(&self.wallet),
            points: TokenClient::new(e, &self.points).balance(&self.wallet),
            saved: mine.keep.get(0).unwrap_or(0),
            owed: mine.debt.get(0).unwrap_or(0),
            pool_saved: pool.collateral.get(0).unwrap_or(0),
            pool_owed: pool.liabilities.get(0).unwrap_or(0),
            allowed,
            helper: odd.has_helper(),
            controller_same: odd.admin() == self.wallet,
            ada: usd.balance(&self.ada),
            shop: usd.balance(&self.shop),
            thief: usd.balance(&self.thief),
        }
    }
}

/// Reads nothing, for any app. Only for tests about the sentence.
#[contract]
pub struct AnyReader;

#[contractimpl]
impl AnyReader {
    pub fn look(e: Env, _app: Address, _who: Address) -> vow_position::Position {
        vow_position::Position {
            keep: Map::new(&e),
            debt: Map::new(&e),
        }
    }
}
