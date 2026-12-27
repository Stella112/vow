//! Since protocol 28 somebody else can own an app's code and swap it at any moment (CAP-85).
use crate::world::*;
use soroban_sdk::{
    contract, contractimpl, vec, Address, Bytes, BytesN, ContractExecutable, ContractExecutableRef,
    Env, String as Text, Symbol, Vec,
};
use vow_wallet::*;

const CODE: &[u8] = include_bytes!("../../fixtures/other_code.wasm");

#[contract]
pub struct Fleet;

#[contractimpl]
impl Fleet {
    pub fn aim(e: Env, hash: BytesN<32>) {
        let tag = Text::from_str(&e, "app");
        e.executable_refs().set(&tag, &hash);
    }
    pub fn make(e: Env, hash: BytesN<32>) -> Address {
        Self::aim(e.clone(), hash);
        let code = ContractExecutable::ExternalRef(ContractExecutableRef {
            owner: e.current_contract_address(),
            tag: Text::from_str(&e, "app"),
        });
        e.deployer()
            .with_current_contract([1u8; 32])
            .deploy_contract(code, ())
    }
}

struct Shared {
    w: World,
    fleet: Address,
    app: Address,
    good: BytesN<32>,
    bad: BytesN<32>,
}

impl Shared {
    fn new() -> Shared {
        let w = World::new();
        let e = &w.e;
        // The same program with an extra empty section: works the same, different fingerprint.
        let mut other = CODE.to_vec();
        other.extend([0, 3, 1, b'x', 1]);
        let upload = |b: &[u8]| e.deployer().upload_contract_wasm(Bytes::from_slice(e, b));
        let (good, bad) = (upload(CODE), upload(&other));
        assert_ne!(good, bad);
        let fleet = e.register(Fleet, ());
        let app = FleetClient::new(e, &fleet).make(&good);
        for (at, name, f) in [(&app, "Shared App", "put"), (&fleet, "Fleet", "aim")] {
            let change = Change::AddApp(w.new_app(at, name, &[f], false, None));
            let id = w.propose(&change).unwrap();
            w.later(CHANGE_WAIT);
            w.client().apply(&id);
        }
        Shared {
            fleet,
            app,
            good,
            bad,
            w,
        }
    }
    fn put(&self) -> Step {
        let e = &self.w.e;
        let word = |s| self.w.v(Symbol::new(e, s));
        self.w
            .step(&self.app, "put", vec![e, word("a"), word("b")], Vec::new(e))
    }
    fn aim(&self, hash: &BytesN<32>) -> Step {
        let e = &self.w.e;
        self.w.step(
            &self.fleet,
            "aim",
            vec![e, self.w.v(hash.clone())],
            Vec::new(e),
        )
    }
    fn run(&self, steps: Vec<Step>) -> Outcome {
        self.w.run(&steps, &self.w.end(None, &[]))
    }
}

#[test]
fn shared_code_changed_by_its_owner() {
    let s = Shared::new();
    let e = &s.w.e;
    assert_eq!(s.run(vec![e, s.put()]), Ok(()));
    FleetClient::new(e, &s.fleet).aim(&s.bad);
    assert_eq!(s.run(vec![e, s.put()]), Err(Some(No::CodeChanged)));
}

#[test]
fn code_swapped_then_swapped_back_inside_one_payment() {
    let s = Shared::new();
    let e = &s.w.e;
    let trick = vec![e, s.aim(&s.bad), s.put(), s.aim(&s.good)];
    assert_eq!(s.run(trick), Err(Some(No::CodeChanged)));
    // Swapped by the last step.
    let trick = vec![e, s.put(), s.aim(&s.bad)];
    assert_eq!(s.run(trick), Err(Some(No::CodeChanged)));
    assert_eq!(s.run(vec![e, s.put()]), Ok(()));
}

#[test]
fn app_code_changed() {
    let w = World::new();
    w.e.register_at(&w.shop, CODE, ());
    let end = w.end(Some(450 * U), &[(&w.shop, 50 * U)]);
    let steps = vec![&w.e, w.buy(50 * U)];
    assert_eq!(w.run(&steps, &end), Err(Some(No::CodeChanged)));
}

#[test]
fn reader_contract_changed() {
    let w = World::new();
    let mut end = w.end(Some(800 * U), &[]);
    end.lines.push_back(w.line(&w.pool, 1000, false, 0));
    let steps = vec![&w.e, w.pool(&w.wallet, 3, 300 * U)];
    w.e.register_at(&w.pool_reader, CODE, ());
    w.refused(&steps, &end, No::CodeChanged);
    place_at(
        &w.e,
        &w.pool_reader,
        "blend_reader",
        vow_blend_reader::BlendReader,
        (),
    );
    assert_eq!(w.run(&steps, &end), Ok(()));
}
