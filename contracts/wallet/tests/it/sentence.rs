use crate::world::*;
use soroban_sdk::vec;
use std::collections::BTreeSet;
use vow_wallet::*;

#[test]
fn the_sentence_from_the_plan() {
    let w = World::new();
    let end = w.end(Some(450 * U), &[(&w.ada, 50 * U)]);
    let said = text(&w.client().say(&end));
    println!("{said}");
    assert_eq!(
        said,
        "Ada gets 50 dollars. You pay at most 50 dollars and keep at least 450. Nothing else changes."
    );
}

#[test]
fn amounts_are_spoken_exactly() {
    let w = World::new();
    for (n, said) in [
        (0, "0"),
        (1, "0.0000001"),
        (U, "1"),
        (U / 2, "0.5"),
        (U + 1, "1.0000001"),
        (123_450_000, "12.345"),
        (100 * U, "100"),
        (i128::MAX, "17014118346046923173168730371588.4105727"),
    ] {
        let mut end = w.end(None, &[]);
        let keep = Keep {
            least: n,
            most_out: n,
        };
        end.coins.set(w.usd.clone(), keep);
        let sentence = text(&w.client().say(&end));
        assert_eq!(
            sentence,
            format!(
                "You pay at most {said} dollars and keep at least {said}. Nothing else changes."
            )
        );
    }
}

#[test]
fn a_stranger_is_called_somebody_new() {
    let w = World::new();
    let end = w.end(Some(450 * U), &[(&w.thief, 50 * U)]);
    let said = text(&w.client().say(&end));
    println!("{said}");
    assert!(said.starts_with("SOMEBODY NEW, code "));
    // Twelve digits could be matched by a thief trying addresses. Twenty is out of reach.
    let code = said.split(" gets ").next().unwrap();
    assert_eq!(code.chars().filter(char::is_ascii_digit).count(), 20);
}

/// Changes one field at a time. If two sentences were equal, something would be left unsaid.
#[test]
fn every_field_that_can_hurt_is_said() {
    let w = World::new();
    let base = || {
        let mut end = w.end(Some(450 * U), &[(&w.ada, 50 * U)]);
        end.lines.push_back(w.line(&w.savings, 0, false, 100 * U));
        end
    };
    let mut endings = std::vec![base()];
    let mut add = |change: &dyn Fn(&mut End)| {
        let mut end = base();
        change(&mut end);
        endings.push(end);
    };
    let get = |end: &End| end.gets.get_unchecked(0);
    let keep = |least: i128, most_out: i128| Keep { least, most_out };
    add(&|end| end.coins.set(w.usd.clone(), keep(449 * U, 50 * U)));
    add(&|end| end.coins.set(w.usd.clone(), keep(450 * U, 51 * U)));
    add(&|end| end.coins.set(w.points.clone(), keep(0, 0)));
    add(&|end| end.coins = soroban_sdk::map![&w.e, (w.points.clone(), keep(450 * U, 50 * U))]);
    add(&|end| end.coins = soroban_sdk::Map::new(&w.e));
    add(&|end| {
        end.gets.set(
            0,
            Get {
                who: w.thief.clone(),
                ..get(end)
            },
        )
    });
    add(&|end| {
        end.gets.set(
            0,
            Get {
                amount: 49 * U,
                ..get(end)
            },
        )
    });
    add(&|end| {
        end.gets.set(
            0,
            Get {
                coin: w.points.clone(),
                ..get(end)
            },
        )
    });
    add(&|end| end.gets = vec![&w.e]);
    add(&|end| end.lines.set(0, w.line(&w.pool, 0, false, 100 * U)));
    add(&|end| end.lines.set(0, w.line(&w.savings, 1, false, 100 * U)));
    add(&|end| end.lines.set(0, w.line(&w.savings, 0, true, 100 * U)));
    add(&|end| end.lines.set(0, w.line(&w.savings, 0, false, 99 * U)));
    for by in [0, 7] {
        add(&|end| {
            let line = end.lines.get_unchecked(0);
            end.lines.set(0, Line { by, ..line });
        });
        add(&|end| {
            let line = w.line(&w.savings, 0, true, 100 * U);
            end.lines.set(0, Line { by, ..line });
        });
    }
    add(&|end| end.lines = vec![&w.e]);
    let said: BTreeSet<String> = endings
        .iter()
        .map(|end| text(&w.client().say(end)))
        .collect();
    assert_eq!(said.len(), endings.len());
    println!(
        "{} endings, {} different sentences",
        endings.len(),
        said.len()
    );
}

#[test]
fn every_field_of_a_change_is_said() {
    let w = World::new();
    let base = || {
        w.new_app(
            &w.any_reader,
            "New App",
            &["put"],
            false,
            Some(&w.any_reader),
        )
    };
    let mut all = std::vec![base()];
    let mut add = |change: &dyn Fn(&mut NewApp)| {
        let mut app = base();
        change(&mut app);
        all.push(app);
    };
    add(&|a| a.at = w.pool_reader.clone());
    add(&|a| a.name = soroban_sdk::String::from_str(&w.e, "Other App"));
    add(&|a| {
        a.can = w
            .new_app(&w.any_reader, "x", &["put", "take"], false, None)
            .can
    });
    add(&|a| a.decimals = 6);
    add(&|a| a.reader = None);
    let said: BTreeSet<String> = all
        .iter()
        .map(|a| text(&w.client().say_change(&Change::AddApp(a.clone()))))
        .collect();
    for s in &said {
        println!("{s}");
    }
    assert_eq!(said.len(), all.len());

    // `coin` cannot be changed alone: the wallet asks the contract, and never reads out a lie.
    let coin = |at, coin| w.new_app(at, "New App", &["transfer"], coin, None);
    for (at, lie) in [(&w.any_reader, true), (&w.fake, false)] {
        let change = Change::AddApp(coin(at, lie));
        assert_eq!(w.client().try_say_change(&change), Err(Ok(No::BadChange)));
        let truth = text(&w.client().say_change(&Change::AddApp(coin(at, !lie))));
        assert_eq!(truth.contains("It is a coin"), !lie);
    }
}
