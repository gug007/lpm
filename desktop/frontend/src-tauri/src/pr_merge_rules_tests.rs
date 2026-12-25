use super::*;
use crate::pull_request::{MergeReadiness, PrCheck};

fn check(name: &str, state: &'static str) -> PrCheck {
    PrCheck {
        name: name.into(),
        workflow: "CI".into(),
        state,
        url: String::new(),
        commit: None,
        ..Default::default()
    }
}

fn pr(state: &str, review: &str, checks: Vec<PrCheck>) -> PullRequestInfo {
    PullRequestInfo {
        number: 174,
        state: "OPEN".into(),
        checks,
        merge: MergeReadiness {
            mergeable: "MERGEABLE".into(),
            state: state.into(),
            review: review.into(),
            head: "9e7d031".into(),
            base: "main".into(),
        },
        ..Default::default()
    }
}

fn watch(bypass: bool) -> MergeWatch {
    MergeWatch {
        path: "/p".into(),
        number: 174,
        title: "Add merging".into(),
        method: "squash".into(),
        delete_branch: true,
        bypass,
        needs_checks: false,
        state: "waiting",
        reason: None,
        deleted_branch: false,
        base: String::new(),
        fix_prompt: None,
    }
}

const SOON: Seen = Seen {
    waited: Duration::from_secs(60),
    head_for: Duration::from_secs(60),
    settled: false,
    fixing: None,
};
const JUST_PUSHED: Seen = Seen {
    head_for: Duration::from_secs(20),
    ..SOON
};

fn during(phase: Phase) -> Seen {
    Seen {
        fixing: Some(phase),
        ..SOON
    }
}

#[test]
fn waits_while_a_check_runs_then_merges_what_passed() {
    let running = pr(
        "BLOCKED",
        "",
        vec![check("test", "pass"), check("smoke", "pending")],
    );
    assert_eq!(decide(&running, &watch(false), SOON), Next::Wait);
    let green = pr(
        "CLEAN",
        "",
        vec![check("test", "pass"), check("smoke", "pass")],
    );
    assert_eq!(
        decide(&green, &watch(false), SOON),
        Next::Merge {
            head: "9e7d031".into(),
            bypass: false
        }
    );
}

#[test]
fn bypasses_rules_only_when_armed_to() {
    let held = pr("BLOCKED", "", vec![check("test", "pass")]);
    assert_eq!(
        decide(&held, &watch(true), SOON),
        Next::Merge {
            head: "9e7d031".into(),
            bypass: true
        }
    );
    assert_eq!(
        decide(&held, &watch(false), SOON),
        Next::Stop("The rules on main don't allow merging yet.".into())
    );
    let review = pr("BLOCKED", "REVIEW_REQUIRED", vec![check("test", "pass")]);
    assert_eq!(
        decide(&review, &watch(true), SOON),
        Next::Stop("A review is required before merging.".into())
    );
}

#[test]
fn a_failing_check_or_conflict_stops_without_merging() {
    let failed = pr(
        "BLOCKED",
        "",
        vec![check("smoke", "fail"), check("test", "pending")],
    );
    assert_eq!(
        decide(&failed, &watch(true), SOON),
        Next::Stop("smoke failed.".into())
    );
    let mut conflicted = pr("DIRTY", "", vec![check("test", "pass")]);
    conflicted.merge.mergeable = "CONFLICTING".into();
    assert_eq!(
        decide(&conflicted, &watch(true), SOON),
        Next::Stop("It conflicts with main.".into())
    );
}

#[test]
fn follows_the_pull_request_ending_elsewhere() {
    let mut merged = pr("CLEAN", "", vec![]);
    merged.state = "MERGED".into();
    assert_eq!(decide(&merged, &watch(false), SOON), Next::Merged);
}

#[test]
fn holds_until_github_lists_the_checks() {
    let bare = pr("CLEAN", "", vec![]);
    assert_eq!(decide(&bare, &watch(false), JUST_PUSHED), Next::Wait);
    let held = pr("BLOCKED", "", vec![]);
    assert_eq!(decide(&held, &watch(false), JUST_PUSHED), Next::Wait);
    assert!(matches!(
        decide(&bare, &watch(false), SOON),
        Next::Merge { .. }
    ));
}

#[test]
fn keeps_asking_while_github_works_it_out_then_gives_up() {
    let unknown = pr("UNKNOWN", "", vec![check("test", "pass")]);
    assert_eq!(decide(&unknown, &watch(false), SOON), Next::Wait);
    let stuck = pr("BLOCKED", "", vec![check("smoke", "pending")]);
    assert!(matches!(
        decide(
            &stuck,
            &watch(false),
            Seen {
                waited: GIVE_UP_AFTER,
                ..SOON
            }
        ),
        Next::Stop(_)
    ));
}

#[test]
fn quick_checks_that_passed_on_a_new_push_may_not_be_all_of_them() {
    let green = pr("CLEAN", "", vec![check("lint", "pass")]);
    assert_eq!(decide(&green, &watch(false), JUST_PUSHED), Next::Wait);
    let followed = Seen {
        settled: true,
        ..JUST_PUSHED
    };
    assert!(
        matches!(decide(&green, &watch(false), followed), Next::Merge { .. }),
        "a fix loop already waited for them"
    );
}

#[test]
fn a_failure_is_the_fix_loops_while_one_runs() {
    let failed = pr("BLOCKED", "", vec![check("smoke", "fail")]);
    for phase in [Phase::Starting, Phase::Fixing, Phase::Watching] {
        assert_eq!(decide(&failed, &watch(false), during(phase)), Next::Wait);
    }
    let late = Seen {
        waited: GIVE_UP_AFTER,
        ..during(Phase::Fixing)
    };
    assert_eq!(decide(&failed, &watch(false), late), Next::Wait);
}

#[test]
fn nothing_merges_before_the_fix_loop_is_over() {
    let green = pr("CLEAN", "", vec![check("smoke", "pass")]);
    for phase in [Phase::Starting, Phase::Fixing, Phase::Watching] {
        assert_eq!(decide(&green, &watch(false), during(phase)), Next::Wait);
    }
}

#[test]
fn what_no_fix_can_change_stops_it_between_rounds_only() {
    let mut conflicted = pr("DIRTY", "", vec![check("test", "pending")]);
    conflicted.merge.mergeable = "CONFLICTING".into();
    assert_eq!(
        decide(&conflicted, &watch(false), during(Phase::Fixing)),
        Next::Wait,
        "the agent may be merging the base in"
    );
    assert_eq!(
        decide(&conflicted, &watch(false), during(Phase::Watching)),
        Next::Stop("It conflicts with main.".into())
    );
    let mut merged = pr("CLEAN", "", vec![]);
    merged.state = "MERGED".into();
    assert_eq!(
        decide(&merged, &watch(false), during(Phase::Fixing)),
        Next::Merged
    );
}

#[test]
fn promised_checks_that_never_run_leave_the_merge_to_the_person() {
    let promised = MergeWatch {
        needs_checks: true,
        ..watch(false)
    };
    let late = Seen {
        head_for: NO_CHECKS,
        ..SOON
    };
    for checks in [vec![], vec![check("deploy", "skipped")]] {
        let bare = pr("CLEAN", "", checks);
        assert_eq!(decide(&bare, &promised, SOON), Next::Wait);
        assert!(matches!(decide(&bare, &promised, late), Next::Stop(_)));
    }
    let green = pr("CLEAN", "", vec![check("test", "pass")]);
    assert!(matches!(
        decide(&green, &promised, SOON),
        Next::Merge { .. }
    ));
}
