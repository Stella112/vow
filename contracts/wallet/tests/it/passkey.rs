use crate::world::*;
use soroban_sdk::{
    auth::{Context, ContractContext},
    vec, Address, BytesN, IntoVal, Symbol, Vec,
};
use vow_wallet::*;

pub fn context(w: &World, contract: &Address, f: &str) -> Context {
    Context::Contract(ContractContext {
        contract: contract.clone(),
        fn_name: Symbol::new(&w.e, f),
        args: Vec::new(&w.e),
    })
}

/// Asks the wallet's own `__check_auth`. `Err(None)`: the signature check itself stopped it.
pub fn ask(w: &World, lie: Lie, calls: &Vec<Context>) -> Outcome {
    let payload = BytesN::from_array(&w.e, &[9; 32]);
    let answer = w.answers(payload.to_array(), lie).into_val(&w.e);
    w.e.try_invoke_contract_check_auth::<No>(&w.wallet, &payload, answer, calls)
        .map_err(|why| why.ok())
}

#[test]
fn spoiled_answers_are_refused_for_the_right_reason() {
    let w = World::new();
    let run = vec![&w.e, context(&w, &w.wallet, "run")];
    assert_eq!(ask(&w, Lie::None, &run), Ok(()));
    for (lie, why) in [
        (Lie::WrongSite, Some(No::WrongSite)),
        (Lie::SubAddress, Some(No::WrongSite)),
        (Lie::InsideAnotherPage, Some(No::WrongSite)),
        (Lie::NotUnlocked, Some(No::BadPasskeyAnswer)),
        (Lie::OtherPayload, Some(No::BadPasskeyAnswer)),
        (Lie::NotAnApproval, Some(No::BadPasskeyAnswer)),
        (Lie::OwnerMissing, Some(No::NeedBoth)),
        (Lie::OneTooMany, Some(No::NeedBoth)),
        (Lie::OwnerAsPartner, Some(No::NeedBoth)),
        (Lie::WrongKey, None),
        (Lie::HighS, None),
    ] {
        assert_eq!(ask(&w, lie, &run), Err(why));
    }
}

#[test]
fn spoiled_answers_move_no_money() {
    let w = World::new();
    let steps = vec![&w.e, w.send(&w.usd, &w.ada, 50 * U)];
    let end = w.end(Some(0), &[(&w.ada, 50 * U)]);
    let was = w.see();
    for lie in [
        Lie::WrongSite,
        Lie::SubAddress,
        Lie::InsideAnotherPage,
        Lie::NotUnlocked,
        Lie::OtherPayload,
        Lie::NotAnApproval,
        Lie::WrongKey,
        Lie::HighS,
        Lie::OtherWallet,
        Lie::OtherNetwork,
    ] {
        assert_eq!(
            w.run_with(&w.yes(&steps, &end, lie), &steps, &end),
            Err(None)
        );
        assert_eq!(w.see(), was);
    }
    for good in [Lie::None, Lie::OldSignatureType] {
        let end = w.end(Some(0), &[(&w.ada, 50 * U)]);
        assert_eq!(w.run_with(&w.yes(&steps, &end, good), &steps, &end), Ok(()));
    }
}

#[test]
fn a_finger_opens_only_four_buttons() {
    let w = World::new();
    for f in ["run", "propose", "cancel", "stop_recovery"] {
        assert_eq!(
            ask(&w, Lie::None, &vec![&w.e, context(&w, &w.wallet, f)]),
            Ok(())
        );
    }
    let run = context(&w, &w.wallet, "run");
    for calls in [
        vec![&w.e],
        vec![&w.e, context(&w, &w.wallet, "ask_recovery")],
        vec![&w.e, context(&w, &w.usd, "transfer")],
        vec![&w.e, context(&w, &w.usd, "run")],
        vec![&w.e, run.clone(), context(&w, &w.usd, "transfer")],
        vec![&w.e, run.clone(), run],
    ] {
        assert_eq!(ask(&w, Lie::None, &calls), Err(Some(No::OnlyEndings)));
    }
}
