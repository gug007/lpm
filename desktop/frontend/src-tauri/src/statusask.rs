// Questions a sub-agent asks on its session's behalf.
//
// A sub-agent's hooks run under its session's id, so its question lands on the
// session's own status key, while its tool calls — gated out so they can't speak
// for the session (hooks/claude.rs) — say nothing there. Taken as a plain
// Waiting, the next report of the main thread (a tool call of its own, the turn
// pausing on that sub-agent, a teammate lead stopping) replaced it: the tab read
// "working" or "finished" with the dialog still open, the 6 s reminder rang
// "needs you" a second time, and once the main thread went quiet the sweep took
// the badge away altogether. So a Waiting remembers who asked — `main`, or the
// sub-agent's id — and the main thread's reports end only its own question. A
// sub-agent's question ends with that sub-agent's next report (`--answered`),
// its stop, the user's answer (agentturn.rs) or the session's end.
//
// Questions asked while one is open wait behind it: the agent shows them one at
// a time, first come first served, so the first asker is the one on screen.
use crate::status::{Asker, StatusEntry, MAIN_ASKER, STATUS_DONE, STATUS_ERROR, STATUS_WAITING};

#[derive(Debug, PartialEq)]
pub enum Route {
    /// Store and announce the report as usual.
    Publish,
    /// Keep the Waiting on show, now waiting for these.
    Amend(Vec<Asker>),
    /// The report changes nothing.
    Ignore,
}

/// Where `incoming` goes, given what `existing` shows. `answered` is the id of
/// the sub-agent that sent it, for a sub-agent's report.
pub fn route(
    existing: Option<&StatusEntry>,
    incoming: &StatusEntry,
    answered: Option<&str>,
) -> Route {
    let open = existing.filter(|e| e.value == STATUS_WAITING && e.pane_id == incoming.pane_id);
    if let Some(asker) = answered {
        let Some(open) = open.filter(|e| e.asked_by(asker)) else {
            return Route::Ignore;
        };
        return left(answered_first(&open.askers, asker));
    }
    if incoming.value == STATUS_WAITING {
        return match open {
            Some(open) => Route::Amend(joined(&open.askers, &incoming.askers)),
            None => Route::Publish,
        };
    }
    match open {
        // A call starting answers nothing, and its report can land after the
        // question asked behind it: each hook delivers in the background. A
        // form is left to its own reports, which are all it takes.
        Some(open)
            if incoming.tool && open.askers.iter().any(|a| a.id == MAIN_ASKER && !a.form) =>
        {
            Route::Ignore
        }
        Some(open) if incoming.value == STATUS_DONE => left(without(&open.askers, MAIN_ASKER)),
        Some(open) if incoming.value != STATUS_ERROR => {
            left(answered_first(&open.askers, MAIN_ASKER))
        }
        _ => Route::Publish,
    }
}

/// [`route`] for a prompt the person sent, which starts the main thread anew: none
/// of its questions is left.
pub fn prompted(existing: Option<&StatusEntry>, incoming: &StatusEntry) -> Route {
    match existing.filter(|e| e.value == STATUS_WAITING && e.pane_id == incoming.pane_id) {
        Some(open) => left(without(&open.askers, MAIN_ASKER)),
        None => Route::Publish,
    }
}

/// Where the end of sub-agent `child` leaves `open`: it asks nothing any more.
pub fn stopped(open: &StatusEntry, child: &str) -> Route {
    if open.value != STATUS_WAITING || !open.asked_by(child) {
        return Route::Ignore;
    }
    left(without(&open.askers, child))
}

fn left(askers: Vec<Asker>) -> Route {
    if askers.is_empty() {
        Route::Publish
    } else {
        Route::Amend(askers)
    }
}

/// `askers` once the first question `id` asked is answered: another of its own
/// can still be waiting its turn.
fn answered_first(askers: &[Asker], id: &str) -> Vec<Asker> {
    let mut rest = askers.to_vec();
    if let Some(at) = rest.iter().position(|a| a.id == id) {
        rest.remove(at);
    }
    rest
}

fn without(askers: &[Asker], gone: &str) -> Vec<Asker> {
    askers.iter().filter(|a| a.id != gone).cloned().collect()
}

/// `askers` with `more` behind them. An MCP form takes the place of the approval
/// that opened it.
fn joined(askers: &[Asker], more: &[Asker]) -> Vec<Asker> {
    let mut all = askers.to_vec();
    for asker in more.iter().filter(|a| !askers.contains(a)) {
        match all.first_mut() {
            Some(first) if asker.held && first.id == asker.id => *first = asker.clone(),
            _ => all.push(asker.clone()),
        }
    }
    all
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::status::STATUS_RUNNING;

    fn entry(value: &str, askers: &[&str]) -> StatusEntry {
        StatusEntry {
            key: "claude_code_s1".into(),
            value: value.into(),
            askers: askers.iter().map(|a| Asker::from(*a)).collect(),
            ..Default::default()
        }
    }

    fn amend(askers: &[&str]) -> Route {
        Route::Amend(askers.iter().map(|a| Asker::from(*a)).collect())
    }

    fn form(id: &str) -> Asker {
        Asker {
            form: true,
            ..id.into()
        }
    }

    fn held(id: &str) -> Asker {
        Asker {
            held: true,
            ..id.into()
        }
    }

    // wl-w9c: the main thread's own tool calls ran on while a sub-agent's dialog
    // stayed open, and each one turned the badge back to working.
    #[test]
    fn the_main_thread_working_on_leaves_a_sub_agents_question_open() {
        let asked = entry(STATUS_WAITING, &["a7"]);
        assert_eq!(
            route(Some(&asked), &entry(STATUS_RUNNING, &[]), None),
            amend(&["a7"])
        );
        assert_eq!(
            route(Some(&asked), &entry(STATUS_DONE, &[]), None),
            amend(&["a7"])
        );
    }

    #[test]
    fn the_main_thread_answers_its_own_question() {
        let asked = entry(STATUS_WAITING, &[MAIN_ASKER]);
        assert_eq!(
            route(Some(&asked), &entry(STATUS_RUNNING, &[]), None),
            Route::Publish
        );
        let both = entry(STATUS_WAITING, &[MAIN_ASKER, "a7"]);
        assert_eq!(
            route(Some(&both), &entry(STATUS_RUNNING, &[]), None),
            amend(&["a7"])
        );
    }

    // A Notification can't say who it is for: such a Waiting is the main
    // thread's to end, as every Waiting used to be.
    #[test]
    fn a_question_nobody_claimed_ends_with_any_report() {
        let asked = entry(STATUS_WAITING, &[]);
        assert_eq!(
            route(Some(&asked), &entry(STATUS_RUNNING, &[]), None),
            Route::Publish
        );
    }

    #[test]
    fn a_sub_agent_carrying_on_ends_only_its_own_question() {
        let asked = entry(STATUS_WAITING, &["a7", "a9"]);
        assert_eq!(
            route(Some(&asked), &entry(STATUS_RUNNING, &[]), Some("a7")),
            amend(&["a9"])
        );
        let one = entry(STATUS_WAITING, &["a9"]);
        assert_eq!(
            route(Some(&one), &entry(STATUS_RUNNING, &[]), Some("a9")),
            Route::Publish
        );
        assert_eq!(
            route(Some(&one), &entry(STATUS_RUNNING, &[]), Some("a7")),
            Route::Ignore
        );
    }

    // A sub-agent's tool calls are gated out of the session's state; only one
    // that answers an open question of its own says anything.
    #[test]
    fn a_sub_agents_report_with_nothing_open_changes_nothing() {
        let working = entry(STATUS_RUNNING, &[]);
        assert_eq!(
            route(Some(&working), &entry(STATUS_RUNNING, &[]), Some("a7")),
            Route::Ignore
        );
        assert_eq!(
            route(None, &entry(STATUS_RUNNING, &[]), Some("a7")),
            Route::Ignore
        );
    }

    // The 6 s permission_prompt reminder carries no agent id: it must neither
    // ring again nor take the question from the sub-agent that asked it.
    #[test]
    fn a_second_question_joins_the_open_one() {
        let asked = entry(STATUS_WAITING, &["a7"]);
        assert_eq!(
            route(Some(&asked), &entry(STATUS_WAITING, &[]), None),
            amend(&["a7"])
        );
        assert_eq!(
            route(Some(&asked), &entry(STATUS_WAITING, &[MAIN_ASKER]), None),
            amend(&["a7", MAIN_ASKER])
        );
        assert_eq!(
            route(None, &entry(STATUS_WAITING, &["a7"]), None),
            Route::Publish
        );
    }

    // Two calls in one message: the second's PreToolUse landed after the
    // question it asked, and the chat lost the question to "Running".
    #[test]
    fn a_call_starting_leaves_the_main_threads_question_open() {
        let started = StatusEntry {
            tool: true,
            ..entry(STATUS_RUNNING, &[])
        };
        let asked = entry(STATUS_WAITING, &[MAIN_ASKER]);
        assert_eq!(route(Some(&asked), &started, None), Route::Ignore);
        let both = entry(STATUS_WAITING, &[MAIN_ASKER, "a7"]);
        assert_eq!(route(Some(&both), &started, None), Route::Ignore);
        let unclaimed = entry(STATUS_WAITING, &[]);
        assert_eq!(route(Some(&unclaimed), &started, None), Route::Publish);
        let form = StatusEntry {
            askers: vec![form(MAIN_ASKER)],
            ..asked.clone()
        };
        assert_eq!(route(Some(&form), &started, None), Route::Publish);
        assert_eq!(
            route(Some(&asked), &entry(STATUS_RUNNING, &[]), None),
            Route::Publish
        );
    }

    #[test]
    fn a_failed_turn_is_shown_whoever_was_asking() {
        let asked = entry(STATUS_WAITING, &["a7"]);
        assert_eq!(
            route(Some(&asked), &entry(STATUS_ERROR, &[]), None),
            Route::Publish
        );
    }

    #[test]
    fn a_question_behind_another_keeps_what_kind_it_is() {
        let asked = entry(STATUS_WAITING, &["a7"]);
        let color = StatusEntry {
            askers: vec![form(MAIN_ASKER)],
            ..entry(STATUS_WAITING, &[])
        };
        assert_eq!(
            route(Some(&asked), &color, None),
            Route::Amend(vec!["a7".into(), form(MAIN_ASKER)])
        );
        let build = StatusEntry {
            askers: vec![MAIN_ASKER.into(), form(MAIN_ASKER)],
            ..entry(STATUS_WAITING, &[])
        };
        assert_eq!(
            route(Some(&build), &entry(STATUS_RUNNING, &[]), None),
            Route::Amend(vec![form(MAIN_ASKER)]),
            "its next question waits on"
        );
        assert_eq!(
            route(Some(&build), &entry(STATUS_DONE, &[]), None),
            Route::Publish
        );
        assert_eq!(
            prompted(Some(&build), &entry(STATUS_RUNNING, &[])),
            Route::Publish
        );
        let beside = StatusEntry {
            askers: vec![MAIN_ASKER.into(), "a7".into()],
            ..build
        };
        assert_eq!(
            prompted(Some(&beside), &entry(STATUS_RUNNING, &[])),
            amend(&["a7"])
        );
    }

    #[test]
    fn an_mcp_form_takes_the_place_of_the_approval_that_opened_it() {
        let asked = entry(STATUS_WAITING, &[MAIN_ASKER, "a7"]);
        let opened = StatusEntry {
            askers: vec![held(MAIN_ASKER)],
            ..entry(STATUS_WAITING, &[])
        };
        assert_eq!(
            route(Some(&asked), &opened, None),
            Route::Amend(vec![held(MAIN_ASKER), "a7".into()])
        );
    }

    #[test]
    fn a_sub_agent_that_stopped_asks_nothing() {
        let asked = entry(STATUS_WAITING, &["a7", "a9"]);
        assert_eq!(stopped(&asked, "a7"), amend(&["a9"]));
        assert_eq!(stopped(&asked, "a1"), Route::Ignore);
        let one = entry(STATUS_WAITING, &["a7"]);
        assert_eq!(stopped(&one, "a7"), Route::Publish);
        assert_eq!(stopped(&entry(STATUS_RUNNING, &[]), "a7"), Route::Ignore);
    }
}
