// The question after a report says an agent went back to work.
//
// Claude asks to make several calls together, says so of them all at the start
// and shows their questions one at a time. Any of them finishing ends the wait for
// every one, so the tab read "working" with a question open until Claude's own
// reminder, 6 s later — and a phone, which shows a question only while its agent
// waits, hid it that long. The screen tells the two cases apart:
//
// - Nothing answered the question since it was reported, and it is still up: a
//   call that needed no answer finished beside it. The wait goes on as it was,
//   with no second chime and the same alert on the phone.
// - The question was answered: a look at the screen says at once when the next one
//   takes its place.
use crate::agentkind::AgentKind;
use crate::remote::Asked;
use crate::rt::AppHandle;
use crate::status::{
    now_millis, StatusEntry, StatusStore, MAIN_ASKER, STATUS_RUNNING, STATUS_WAITING,
};
use std::collections::HashMap;
use std::sync::{Arc, LazyLock, Mutex};
use std::time::Duration;
use tauri::Manager;

/// The looks, each this long after the last: past the moment the answered
/// question takes to leave the screen, and again for a slow one to come up.
pub const LOOKS: [Duration; 3] = [
    Duration::from_millis(350),
    Duration::from_millis(500),
    Duration::from_millis(1_000),
];
/// A question can still be drawn this long after the key that answered it.
pub(crate) const REDRAW_MS: i64 = 300;

/// When a key that can answer a question last went to each terminal, and what its
/// screen asked then.
static ANSWERED: LazyLock<Mutex<HashMap<String, (i64, Option<Asked>)>>> =
    LazyLock::new(Default::default);

pub fn answered(app: &AppHandle, pane: &str, at: i64) {
    let asked = crate::remote::asked_on_screen(app, pane);
    let before = ANSWERED
        .lock()
        .unwrap()
        .insert(pane.to_string(), (at, asked.clone()));
    if let (Some((since, Some(before))), Some(asked)) = (before, asked) {
        if asked.another(&before) {
            crate::nextinline::answered_since(app, pane, since);
        }
    }
}

/// What `pane`'s screen asked when the last key that can answer it went in.
pub fn last_asked(pane: &str) -> Option<Asked> {
    last_answer(pane).1
}

fn last_answer(pane: &str) -> (i64, Option<Asked>) {
    ANSWERED
        .lock()
        .unwrap()
        .get(pane)
        .cloned()
        .unwrap_or_default()
}

pub(crate) fn answered_at(pane: &str) -> i64 {
    last_answer(pane).0
}

/// Whether `next`, published over `last`, says its agent went back to work from
/// a question of its own.
pub fn ends_wait(last: &StatusEntry, next: &StatusEntry) -> bool {
    next.value == STATUS_RUNNING
        && !next.pane_id.is_empty()
        && crate::status::is_agent_key(&next.key)
        && last.value == STATUS_WAITING
        && last.pane_id == next.pane_id
}

/// Whether the question `asked` waits for is on screen with nothing answered since.
pub fn still_open(app: &AppHandle, asked: &StatusEntry) -> bool {
    unanswered(asked, answered_at(&asked.pane_id))
        && crate::remote::asks_on_screen(app, &asked.pane_id)
}

/// `working` ends the wait `asked` reported, unless its question is still open.
/// A `prompt` the person sent always ends it.
pub fn wait_ends(
    app: &AppHandle,
    store: &StatusStore,
    project: &str,
    asked: StatusEntry,
    working: StatusEntry,
    prompt: bool,
) {
    if !prompt && still_open(app, &asked) {
        return follow(app, asked, Some(working));
    }
    crate::socketsrv::publish(app, store, project, working);
    if crate::remote::sees_screens(app) {
        follow(app, asked, None);
    }
}

/// A window saw the Claude on `terminal_id`, reported at work, ask something. In
/// auto mode it says nothing as it asks for an approval, only its reminder 6 s
/// later.
#[tauri::command(async)]
pub fn agent_asks(app: AppHandle, terminal_id: String) {
    let pty = app.state::<crate::pty::PtyState>();
    let Some(project) = crate::pty::project_of(&pty, &terminal_id) else {
        return;
    };
    if !asks_next(&app, &terminal_id) {
        return;
    }
    let since_answer = now_millis() - answered_at(&terminal_id);
    let store = app.state::<Arc<StatusStore>>();
    for working in store.live_agent_entries_on(&project, &terminal_id) {
        if at_work(&working, since_answer) && !crate::donehold::idle(&project, &working.key) {
            let asked = asking(working.clone(), &working);
            crate::socketsrv::publish(&app, &store, &project, asked);
        }
    }
}

/// Whether `pane` asks another question than the one last answered. That one can
/// stay on screen for a while: until a slow terminal draws again, and while the
/// agent runs its hooks.
pub fn asks_next(app: &AppHandle, pane: &str) -> bool {
    let (at, asked) = last_answer(pane);
    let drew = crate::pty::session(&app.state::<crate::pty::PtyState>(), pane)
        .is_none_or(|s| s.last_output() > at);
    drew && crate::remote::asks_anew(app, pane, asked.as_ref())
}

fn at_work(entry: &StatusEntry, since_answer: i64) -> bool {
    entry.value == STATUS_RUNNING
        && AgentKind::of_key(&entry.key) == Some(AgentKind::Claude)
        && since_answer >= REDRAW_MS
}

fn unanswered(asked: &StatusEntry, answered_at: i64) -> bool {
    answered_at < asked.timestamp
}

/// Looks at the screen `asked` came from. With the agent's next report `held`
/// back its question was still open, and the report goes out once it isn't; else
/// the agent is reported waiting again once the next question is up.
fn follow(app: &AppHandle, asked: StatusEntry, held: Option<StatusEntry>) {
    let app = app.clone();
    std::thread::spawn(move || {
        let store = app.state::<Arc<StatusStore>>();
        let pane = &asked.pane_id;
        for pause in LOOKS {
            std::thread::sleep(pause);
            let Some(project) = crate::pty::project_of(&app.state::<crate::pty::PtyState>(), pane)
            else {
                return;
            };
            let Some(now) = store
                .get(&project, &asked.key)
                .filter(|now| goes_on(now, &asked, held.is_some()))
            else {
                return;
            };
            let asks = if held.is_some() {
                crate::remote::asks_on_screen(&app, pane)
            } else {
                asks_next(&app, pane)
            };
            if due(held.is_some(), asks, now_millis() - answered_at(pane)) {
                let next = held.unwrap_or_else(|| asking(now, &asked));
                crate::socketsrv::publish(&app, &store, &project, next);
                return;
            }
        }
    });
}

/// Whether nothing was reported since the looks at `asked`'s screen began.
fn goes_on(now: &StatusEntry, asked: &StatusEntry, held: bool) -> bool {
    now.pane_id == asked.pane_id
        && if held {
            now.value == STATUS_WAITING && now.timestamp == asked.timestamp
        } else {
            now.value == STATUS_RUNNING
        }
}

/// Whether a look that found the screen asking, or not, has something to report.
fn due(held: bool, asks: bool, since_answer: i64) -> bool {
    if held {
        !asks
    } else {
        asks && since_answer >= REDRAW_MS
    }
}

/// The next question, from whoever asked the last one.
fn asking(working: StatusEntry, last: &StatusEntry) -> StatusEntry {
    let asker = last.askers.first().map_or(MAIN_ASKER, |a| a.id.as_str());
    let askers = vec![asker.into()];
    StatusEntry {
        key: working.key,
        value: STATUS_WAITING.into(),
        icon: "bell".into(),
        color: "#f59e0b".into(),
        priority: working.priority,
        timestamp: now_millis(),
        pane_id: working.pane_id,
        reporter_pid: working.reporter_pid,
        askers,
        ..Default::default()
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::status::Asker;

    fn entry(key: &str, value: &str, pane: &str) -> StatusEntry {
        StatusEntry {
            key: key.into(),
            value: value.into(),
            pane_id: pane.into(),
            timestamp: 1_000,
            ..Default::default()
        }
    }

    fn claude(value: &str) -> StatusEntry {
        entry("claude_code_s1", value, "p-1")
    }

    #[test]
    fn only_an_agent_going_back_to_work_ends_a_wait() {
        let (asked, working) = (claude(STATUS_WAITING), claude(STATUS_RUNNING));
        assert!(ends_wait(&asked, &working));
        assert!(!ends_wait(&working, &working));
        assert!(!ends_wait(&asked, &asked));
        assert!(!ends_wait(
            &asked,
            &entry("claude_code_s1", STATUS_RUNNING, "p-2")
        ));
        assert!(!ends_wait(
            &entry("build", STATUS_WAITING, "p-1"),
            &entry("build", STATUS_RUNNING, "p-1")
        ));
    }

    // A slow call finishing beside an open permission prompt rang for it again,
    // once for every such call.
    #[test]
    fn a_call_finishing_beside_an_open_question_leaves_the_wait_as_it_was() {
        let asked = claude(STATUS_WAITING);
        assert!(unanswered(&asked, 0));
        assert!(unanswered(&asked, 999));
        assert!(!unanswered(&asked, 1_200));

        assert!(!due(true, true, 60_000));
        assert!(due(true, false, 60_000));
        assert!(goes_on(&asked, &asked, true));
        let newer = StatusEntry {
            timestamp: 2_000,
            ..asked.clone()
        };
        assert!(!goes_on(&newer, &asked, true));
        assert!(!goes_on(&claude(STATUS_RUNNING), &asked, true));
    }

    #[test]
    fn the_next_question_is_reported_once_the_answered_one_had_time_to_go() {
        assert!(due(false, true, REDRAW_MS));
        assert!(!due(false, true, REDRAW_MS - 1));
        assert!(!due(false, false, 60_000));
        let asked = claude(STATUS_WAITING);
        assert!(goes_on(&claude(STATUS_RUNNING), &asked, false));
        assert!(!goes_on(&asked, &asked, false));
    }

    #[test]
    fn a_question_seen_on_screen_is_news_only_of_a_claude_at_work() {
        assert!(at_work(&claude(STATUS_RUNNING), REDRAW_MS));
        assert!(!at_work(&claude(STATUS_RUNNING), REDRAW_MS - 1));
        assert!(!at_work(&claude(STATUS_WAITING), 60_000));
        assert!(!at_work(&entry("codex_s1", STATUS_RUNNING, "p-1"), 60_000));
        let working = claude(STATUS_RUNNING);
        let asked = asking(working.clone(), &working);
        assert_eq!(asked.value, STATUS_WAITING);
        assert_eq!(asked.askers, [Asker::from(MAIN_ASKER)]);
    }

    #[test]
    fn the_next_question_comes_from_whoever_asked_the_last() {
        let next = asking(claude(STATUS_RUNNING), &claude(STATUS_WAITING));
        assert_eq!(next.value, STATUS_WAITING);
        assert_eq!(next.pane_id, "p-1");
        assert_eq!(next.askers, [Asker::from(MAIN_ASKER)]);
        assert!(!next.form && !next.held);

        let sub_agents = StatusEntry {
            askers: vec!["a7".into()],
            ..claude(STATUS_WAITING)
        };
        assert_eq!(
            asking(claude(STATUS_RUNNING), &sub_agents).askers,
            [Asker::from("a7")]
        );
    }
}
