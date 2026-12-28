//! The price check beside the unchanged wallet contract. Both feeds are SIMULATED here.
#[allow(dead_code)]
#[path = "../../../wallet/tests/it/world.rs"]
mod world;

use soroban_sdk::{
    testutils::Address as _, token::StellarAssetClient, vec, Address, BytesN, Symbol, Val, Vec,
};
use vow_demo_feed::{DemoFeed, DemoFeedClient, PriceData};
use vow_demo_market::{DemoMarket, DemoMarketClient, Market};
use vow_fair_price::{FairPrice, FairPriceClient, Feeds, Unfair};
use vow_wallet::{Change, End, Keep, Step};
use world::{place_at, World, CHANGE_WAIT, U};

/// Eleven cents for one coin, with 14 decimals.
const PRICE: i128 = 11_000_000_000_000;
const HOUR: u64 = 3600;

struct Shop {
    w: World,
    reflector: Address,
    chainlink: Address,
    fair: Address,
    honest: Address,
    greedy: Address,
}

impl Shop {
    /// A wallet that knows an honest market, one that keeps nine tenths, and the check.
    fn new() -> Shop {
        let w = World::new();
        let e = w.e.clone();
        let feed = || e.register(DemoFeed, (Address::generate(&e),));
        let (reflector, chainlink) = (feed(), feed());
        let xlm = Symbol::new(&e, "XLM");
        let at = || Address::generate(&e);
        let feeds = Feeds {
            reflector: reflector.clone(),
            symbol: xlm.clone(),
            chainlink: chainlink.clone(),
            data_id: BytesN::from_array(&e, &[1; 32]),
        };
        let fair = place_at(&e, &at(), "fair_price", FairPrice, (feeds,));
        let market = |cut: u32| {
            let m = Market {
                feed: reflector.clone(),
                symbol: xlm.clone(),
                takes: w.usd.clone(),
                gives: w.points.clone(),
                cut,
            };
            let place = place_at(&e, &at(), "demo_market", DemoMarket, (m,));
            e.mock_all_auths();
            StellarAssetClient::new(&e, &w.points).mint(&place, &(100_000 * U));
            e.set_auths(&[]);
            place
        };
        let (honest, greedy) = (market(0), market(900));
        let s = Shop {
            w,
            reflector,
            chainlink,
            fair,
            honest,
            greedy,
        };
        for (app, name, can) in [
            (&s.honest, "Market", "swap"),
            (&s.greedy, "Lucky Swap", "swap"),
            (&s.fair, "Fair Price", "check"),
        ] {
            let app = s.w.new_app(app, name, &[can], false, None);
            let id = s.w.propose(&Change::AddApp(app)).unwrap();
            s.w.later(CHANGE_WAIT + 1);
            s.w.client().apply(&id);
        }
        s.fresh(PRICE, PRICE);
        s
    }

    fn say(&self, feed: &Address, price: i128, ago: i64, decimals: u32) {
        let timestamp = self.w.e.ledger().timestamp().saturating_add_signed(-ago);
        self.set(feed, Some(PriceData { price, timestamp }), decimals);
    }

    fn set(&self, feed: &Address, last: Option<PriceData>, decimals: u32) {
        self.w.e.mock_all_auths();
        DemoFeedClient::new(&self.w.e, feed).set(&last, &decimals);
        self.w.e.set_auths(&[]);
    }

    fn fresh(&self, reflector: i128, chainlink: i128) {
        self.say(&self.reflector, reflector, 200, 14);
        self.say(&self.chainlink, chainlink, 20 * HOUR as i64, 14);
    }

    fn check(&self, paid: i128, got: i128) -> Result<(), Unfair> {
        let fair = FairPriceClient::new(&self.w.e, &self.fair);
        match fair.try_check(&paid, &got) {
            Ok(_) => Ok(()),
            Err(why) => Err(why.unwrap()),
        }
    }

    /// Swap 50 dollars. As on VOW's page, the ending is built from the SHOP'S OWN price.
    fn swap(&self, shop: &Address, checked: bool) -> (Vec<Step>, End) {
        let (w, e) = (&self.w, &self.w.e);
        let least = 50 * DemoMarketClient::new(e, shop).price() * 99 / 100;
        let have = w.see();
        let args: Vec<Val> = vec![e, w.v(w.wallet.clone()), w.v(50 * U)];
        let mut steps = vec![
            e,
            w.step(shop, "swap", args, vec![e, w.may_send(shop, 50 * U)]),
        ];
        if checked {
            let args = vec![e, w.v(50 * U), w.v(least)];
            steps.push_back(w.step(&self.fair, "check", args, Vec::new(e)));
        }
        let mut end = w.end(Some(have.usd - 50 * U), &[]);
        let keep = Keep {
            least: have.points + least,
            most_out: 0,
        };
        end.coins.set(w.points.clone(), keep);
        (steps, end)
    }
}

#[test]
fn an_honest_price_goes_through() {
    let s = Shop::new();
    let was = s.w.see();
    let (steps, end) = s.swap(&s.honest, true);
    assert_eq!(s.w.run(&steps, &end), Ok(()));
    let now = s.w.see();
    assert_eq!(was.usd - now.usd, 50 * U);
    // 50 dollars at 11 cents.
    assert_eq!((now.points - was.points) / U, 454);
}

/// The hole that the check closes. The wallet alone keeps its promise, but the promise is terrible.
#[test]
fn without_the_check_a_terrible_price_goes_through() {
    let s = Shop::new();
    let was = s.w.see();
    let (steps, end) = s.swap(&s.greedy, false);
    assert_eq!(s.w.run(&steps, &end), Ok(()));
    assert_eq!((s.w.see().points - was.points) / U, 45);
}

#[test]
fn a_terrible_price_is_refused_and_nothing_moves() {
    let s = Shop::new();
    let was = s.w.see();
    let (steps, end) = s.swap(&s.greedy, true);
    assert!(s.w.run(&steps, &end).is_err());
    assert_eq!(s.w.see(), was);
    let least = 50 * DemoMarketClient::new(&s.w.e, &s.greedy).price() * 99 / 100;
    assert_eq!(s.check(50 * U, least), Err(Unfair::BadPrice));
}

#[test]
fn two_percent_is_the_limit() {
    let s = Shop::new();
    // One dollar for one coin makes the sums easy.
    s.fresh(100_000_000_000_000, 100_000_000_000_000);
    assert_eq!(s.check(100 * U, 98 * U), Ok(()));
    assert_eq!(s.check(100 * U, 98 * U - 1), Err(Unfair::BadPrice));
    assert_eq!(s.check(100 * U, 500 * U), Ok(()));
    assert_eq!(s.check(100 * U, 0), Err(Unfair::BadPrice));
    assert_eq!(s.check(100 * U, -U), Err(Unfair::BadPrice));
    assert_eq!(s.check(0, U), Err(Unfair::BadPrice));
    assert_eq!(s.check(-U, 0), Err(Unfair::BadPrice));
    assert_eq!(s.check(i128::MAX, U), Err(Unfair::BadPrice));
    assert_eq!(s.check(U, i128::MAX), Err(Unfair::BadPrice));
}

#[test]
fn feeds_that_disagree_are_refused() {
    let s = Shop::new();
    for (a, b, result) in [
        (PRICE, PRICE + PRICE / 50, Ok(())),
        (PRICE + PRICE / 50, PRICE, Ok(())),
        (PRICE, PRICE + PRICE / 50 + 1, Err(Unfair::Disagree)),
        (PRICE / 10, PRICE, Err(Unfair::Disagree)),
        (PRICE, PRICE / 10, Err(Unfair::Disagree)),
        (PRICE, i128::MAX, Err(Unfair::Disagree)),
    ] {
        s.fresh(a, b);
        assert_eq!(s.check(50 * U, 460 * U), result, "{a} {b}");
    }
    let was = s.w.see();
    s.fresh(PRICE, PRICE / 10);
    let (steps, end) = s.swap(&s.honest, true);
    assert!(s.w.run(&steps, &end).is_err());
    assert_eq!(s.w.see(), was);
}

/// While the feeds agree, a swap at the price of either one is never refused, not even with the
/// one percent that the page leaves for a price that moves.
#[test]
fn an_honest_swap_is_never_refused_while_the_feeds_agree() {
    let s = Shop::new();
    for (a, b) in [
        (PRICE, PRICE + PRICE / 50),
        (PRICE + PRICE / 50, PRICE),
        (PRICE, PRICE),
    ] {
        s.fresh(a, b);
        let (steps, end) = s.swap(&s.honest, true);
        assert_eq!(s.w.run(&steps, &end), Ok(()));
    }
}

#[test]
fn a_feed_that_is_old_or_ahead_of_its_time_is_refused() {
    let s = Shop::new();
    let old = Err(Unfair::NoPrice);
    let good = 500 * U;
    for (feed, limit) in [(&s.reflector, 900), (&s.chainlink, 25 * HOUR as i64)] {
        for (ago, result) in [
            (0, Ok(())),
            (limit, Ok(())),
            (limit + 1, old),
            (-limit, Ok(())),
            (-limit - 1, old),
        ] {
            s.fresh(PRICE, PRICE);
            s.say(feed, PRICE, ago, 14);
            assert_eq!(s.check(50 * U, good), result, "{ago}");
        }
    }
    s.fresh(PRICE, PRICE);
    s.say(&s.reflector, PRICE, 901, 14);
    let was = s.w.see();
    let (steps, end) = s.swap(&s.honest, true);
    assert!(s.w.run(&steps, &end).is_err());
    assert_eq!(s.w.see(), was);
}

#[test]
fn a_feed_that_is_silent_or_says_nonsense_is_refused() {
    let s = Shop::new();
    for feed in [&s.reflector, &s.chainlink] {
        for price in [0, -1, i128::MIN] {
            s.fresh(PRICE, PRICE);
            s.say(feed, price, 0, 14);
            assert_eq!(s.check(50 * U, 500 * U), Err(Unfair::NoPrice), "{price}");
        }
        s.fresh(PRICE, PRICE);
        s.set(feed, None, 14);
        assert_eq!(s.check(50 * U, 500 * U), Err(Unfair::NoPrice));
    }
    // Reflector with other decimals than it had.
    s.fresh(PRICE, PRICE);
    s.say(&s.reflector, PRICE, 0, 7);
    assert_eq!(s.check(50 * U, 500 * U), Err(Unfair::NoPrice));
}

/// The wallet may ask it for `check` and for nothing else, and gives it no permission.
#[test]
fn a_shop_cannot_use_it_for_something_else() {
    let s = Shop::new();
    let (w, e) = (&s.w, &s.w.e);
    let (_, end) = s.swap(&s.honest, true);
    for f in ["swap", "transfer", "__constructor"] {
        let step = w.step(&s.fair, f, vec![e, w.v(U), w.v(U)], Vec::new(e));
        w.refused(&vec![e, step], &end, vow_wallet::No::NotAllowedThere);
    }
}
