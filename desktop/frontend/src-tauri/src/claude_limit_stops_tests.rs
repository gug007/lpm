use super::*;
use crate::claude_pool_pick::{Skipped, Window};

const NOW: i64 = 1_800_000_000;

fn limit_view(offer: Option<Offer>, first_free: Option<FirstFree>) -> StopView {
    StopView {
        kind: Kind::Limit,
        account: "default".into(),
        account_label: "Main login".into(),
        window: Some(Win::Weekly),
        model: None,
        resets_at: NOW + 2 * 86_400 + 14 * 3600,
        offer,
        first_free,
        agent: None,
    }
}

fn member(id: &str, five_hour: f64, weekly: f64) -> Member {
    Member {
        id: id.into(),
        signed_in: true,
        five_hour: Some(Window {
            used: five_hour,
            resets_at: NOW + 3600,
        }),
        weekly: Some(Window {
            used: weekly,
            resets_at: NOW + 86_400,
        }),
        ..Default::default()
    }
}

fn pick(id: &str, kind: PickKind, skipped: Vec<Skipped>) -> Pick {
    Pick {
        id: id.into(),
        kind,
        skipped,
    }
}

fn tab(project: &str, terminal: &str, account: &str, stop: Stop) -> TabStop {
    TabStop {
        project: project.into(),
        terminal: terminal.into(),
        session: format!("s-{terminal}"),
        account: account.into(),
        stop,
    }
}

#[test]
fn one_limit_is_the_same_window_of_the_same_account() {
    let weekly = |until| Stop::Limit {
        window: Win::Weekly,
        until,
    };
    let five = Stop::Limit {
        window: Win::FiveHour,
        until: NOW,
    };
    let own = tab("app", "a", "default", weekly(NOW));
    let stops = [
        own.clone(),
        tab("web", "b", "default", weekly(NOW + 60)),
        tab("docs", "c", "default", five),
        tab("site", "d", "acct-2", weekly(NOW)),
        tab("blog", "e", "default", Stop::Hold),
    ];
    assert_eq!(
        sharing(&own, &stops),
        BTreeSet::from(["app".to_string(), "web".to_string()])
    );
    let held = &stops[4];
    assert_eq!(sharing(held, &stops), BTreeSet::from(["blog".to_string()]));
}

#[test]
fn the_main_login_goes_by_its_name_once_it_has_one() {
    let names = HashMap::from([(MAIN_LOGIN.to_string(), "Personal".to_string())]);
    assert_eq!(label(MAIN_LOGIN, &names), "Personal");
    assert_eq!(label(MAIN_LOGIN, &HashMap::new()), "Main login");
}

#[test]
fn spans_read_like_the_usage_meters() {
    assert_eq!(span(NOW + 12 * 60, NOW).as_deref(), Some("12m"));
    assert_eq!(span(NOW + 80 * 60, NOW).as_deref(), Some("1h 20m"));
    assert_eq!(span(NOW + 2 * 3600, NOW).as_deref(), Some("2h"));
    assert_eq!(span(NOW + 62 * 3600, NOW).as_deref(), Some("2d 14h"));
    assert_eq!(span(NOW - 5, NOW), None);
    assert_eq!(span(0, NOW), None);
}

#[test]
fn an_account_with_room_is_offered_with_its_usage() {
    let (offer, first) = offer_from(
        Some((
            pick("acct-2", PickKind::First, vec![]),
            member("acct-2", 18.4, 41.0),
        )),
        NOW,
        |_| "Claude 2".into(),
    );
    let offer = offer.expect("an offer");
    assert_eq!(offer.account, "acct-2");
    assert_eq!(offer.five_hour, Some(18.0));
    assert_eq!(offer.weekly, Some(41.0));
    assert!(!offer.near && first.is_none());
}

#[test]
fn with_every_account_stopped_the_first_to_reset_is_named() {
    let skipped = vec![Skipped {
        id: "acct-2".into(),
        skip: Skip::Hit {
            window: Some(Win::FiveHour),
            resets_at: NOW + 80 * 60,
        },
    }];
    let (offer, first) = offer_from(
        Some((
            pick("acct-2", PickKind::SoonestReset, skipped),
            member("acct-2", 100.0, 50.0),
        )),
        NOW,
        |_| "Claude 2".into(),
    );
    assert!(offer.is_none());
    let first = first.expect("the first to reset");
    assert_eq!(
        (first.label.as_str(), first.resets_at),
        ("Claude 2", NOW + 80 * 60)
    );
}

#[test]
fn a_signed_out_fallback_offers_nothing() {
    let (offer, first) = offer_from(
        Some((
            pick("acct-3", PickKind::Fallback, vec![]),
            member("acct-3", 0.0, 0.0),
        )),
        NOW,
        |_| "Claude 3".into(),
    );
    assert!(offer.is_none() && first.is_none());
}

#[test]
fn notifications_say_what_the_tab_offers() {
    let offer = Offer {
        account: "acct-2".into(),
        label: "Claude 2".into(),
        five_hour: Some(18.0),
        weekly: Some(41.0),
        near: false,
    };
    assert_eq!(
        sentence(&limit_view(Some(offer), None), NOW, "Tap"),
        "Main login hit its weekly limit. Tap to continue on Claude 2."
    );
    let first = FirstFree {
        account: "acct-2".into(),
        label: "Claude 2".into(),
        resets_at: NOW + 80 * 60,
    };
    assert_eq!(
        sentence(&limit_view(None, Some(first)), NOW, "Tap"),
        "Main login hit its weekly limit. Every account is at a limit; Claude 2 resets first, in 1h 20m."
    );
    assert_eq!(
        sentence(&limit_view(None, None), NOW, "Tap"),
        "Main login hit its weekly limit. It resets in 2d 14h."
    );
}

#[test]
fn holds_and_model_limits_point_elsewhere() {
    let hold = StopView {
        kind: Kind::Hold,
        window: None,
        resets_at: 0,
        ..limit_view(None, None)
    };
    assert_eq!(
        sentence(&hold, NOW, "Tap"),
        "Main login was put on hold. Account switching is paused."
    );
    let model = StopView {
        kind: Kind::Model,
        model: Some("Opus".into()),
        window: None,
        ..limit_view(None, None)
    };
    assert_eq!(
        sentence(&model, NOW, "Tap"),
        "Main login hit its weekly Opus limit. Tap to switch models."
    );
}

#[test]
fn a_five_hour_limit_says_so() {
    let v = StopView {
        window: Some(Win::FiveHour),
        ..limit_view(None, None)
    };
    assert_eq!(headline(&v), "Main login hit its 5-hour limit");
}
