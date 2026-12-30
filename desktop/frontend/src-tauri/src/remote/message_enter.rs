//! The Enter that sends a message already typed for an agent. A phone, a paired
//! computer or a busy window presses it by a copy of the screen that can run behind,
//! and again when nothing seems to come of it. By the time it gets here the agent may
//! ask something, and would take it as the answer: so the screen as it is now decides.
//! Or it may have quit, and its shell would run the message.
use super::{agent_screen, dialog, shells_turn, RemoteHub};
use crate::rt::AppHandle;
use std::collections::HashMap;
use std::sync::{LazyLock, Mutex};
use std::time::{Duration, Instant};
use tauri::Manager;

const ENTER: &str = "\r";
/// Ctrl+Enter. Claude takes a message at once with it, and keeps one sent with Enter
/// for later while it works.
pub(crate) const SEND_NOW: &str = "\x1b[13;5u";
/// The agents whose questions are read off their screen. In another one's message box
/// a numbered message reads like a question.
const READ: [&str; 3] = ["claude", "codex", "opencode"];
/// How long an agent may take to act on an Enter. Two held up on the way arrive
/// together, before the first one shows.
const TAKES: Duration = Duration::from_millis(500);
/// A Mac that was held up has what its agents printed meanwhile still to read, so an
/// Enter pressed again waits for the terminal to go quiet.
const QUIET: Duration = Duration::from_millis(250);
const QUIET_CEILING: Duration = Duration::from_millis(1500);

struct Pressed {
    at: Instant,
    /// What Claude's box held then, without its line wraps.
    held: String,
}

static LAST: LazyLock<Mutex<HashMap<String, Pressed>>> = LazyLock::new(Default::default);

/// Sends what's typed on `terminal` with `key`, unless its agent asks something or has
/// just quit, or it's pressed `again` though the first one went through.
pub(crate) fn press(app: &AppHandle, terminal: &str, key: &str, again: bool) -> Result<(), String> {
    let key = sends(key);
    if !again || dialog::kept(app).is_none() {
        return decide(app, terminal, key, again);
    }
    let (app, terminal) = (app.clone(), terminal.to_string());
    std::thread::spawn(move || {
        if let Some(hub) = dialog::kept(&app) {
            catch_up(&hub, &terminal);
        }
        let _ = decide(&app, &terminal, key, true);
    });
    Ok(())
}

/// `press` for a guest of a shared tab, whose host may keep no screens: the window that
/// draws the terminal says then, which takes a moment.
pub(crate) fn press_for_guest(
    app: &AppHandle,
    terminal: &str,
    key: &str,
    again: bool,
) -> Result<(), String> {
    let read = app
        .try_state::<RemoteHub>()
        .is_some_and(|hub| READ.contains(&agent(&hub, terminal).as_str()));
    if read && dialog::kept(app).is_none() && dialog::asks_on_screen(app, terminal) {
        return Ok(());
    }
    press(app, terminal, key, again)
}

fn sends(key: &str) -> &'static str {
    if key == SEND_NOW {
        SEND_NOW
    } else {
        ENTER
    }
}

fn decide(app: &AppHandle, terminal: &str, key: &str, again: bool) -> Result<(), String> {
    if shells_turn::just_got(app, terminal) {
        shells_turn::drop_line(app, terminal);
        return Err(shells_turn::EXITED.into());
    }
    if let Some(hub) = dialog::kept(app) {
        let agent = agent(&hub, terminal);
        let asks = READ.contains(&agent.as_str()) && dialog::asks_now(&hub, terminal);
        let held = (agent == "claude")
            .then(|| agent_screen::unwrapped(&agent_screen::box_text(&hub, terminal)));
        let mut last = LAST.lock().unwrap();
        let before = last.get(terminal);
        let goes = !asks
            && (!again
                || pressed_for_nothing(
                    before.map(|p| (p.at.elapsed(), p.held.as_str())),
                    held.as_deref(),
                ));
        if goes || !again {
            let held = held.unwrap_or_default();
            let at = Instant::now();
            last.insert(terminal.to_string(), Pressed { at, held });
        }
        if !goes {
            return Ok(());
        }
    }
    crate::pty::remote_write(app, terminal, key)
}

/// Whether the Enter pressed `before` did nothing: it had its time, and Claude's box
/// still holds that message. Once Claude takes one, its box is empty, or has the words
/// it set aside back, or what's being typed next.
fn pressed_for_nothing(before: Option<(Duration, &str)>, held: Option<&str>) -> bool {
    let (gone, was) = before.unwrap_or((Duration::MAX, ""));
    gone >= TAKES && held.is_none_or(|now| still(was, now))
}

/// Claude may draw the end of a message a moment later, or fold a long paste or an
/// image's path into its label.
fn still(was: &str, now: &str) -> bool {
    let labels =
        |text: &str| text.matches("[Image#").count() + text.matches("[Pastedtext#").count();
    !now.is_empty() && (now.starts_with(was) || labels(now) > labels(was))
}

/// The agent CLI `terminal` runs, "" for none: a tab over SSH has no session to go by.
fn agent(hub: &RemoteHub, terminal: &str) -> String {
    let cli = hub.inner.clis.lock().unwrap().get(terminal).cloned();
    cli.filter(|cli| !cli.is_empty())
        .or_else(|| hub.agent_session(terminal).map(|s| s.provider))
        .unwrap_or_default()
}

fn catch_up(hub: &RemoteHub, terminal: &str) {
    let from = Instant::now();
    let (mut printed, mut quiet) = (hub.printed(terminal), from);
    while quiet.elapsed() < QUIET && from.elapsed() < QUIET_CEILING {
        std::thread::sleep(agent_screen::POLL);
        let now = hub.printed(terminal);
        if now != printed {
            (printed, quiet) = (now, Instant::now());
        }
    }
}

pub(super) fn forget(terminal: &str) {
    LAST.lock().unwrap().remove(terminal);
}

#[cfg(test)]
mod tests {
    use super::*;

    const LATER: Duration = Duration::from_millis(1300);

    fn held(rows: &[&str]) -> String {
        let rule = "─".repeat(40);
        let mut screen = vec![rule.clone()];
        screen.extend(rows.iter().map(|row| row.to_string()));
        screen.extend([rule, "  ? for shortcuts".into()]);
        agent_screen::unwrapped(&agent_screen::typed(&screen))
    }

    #[test]
    fn only_the_keys_that_send_are_pressed() {
        assert_eq!(sends(SEND_NOW), SEND_NOW);
        for other in ["\r", "", "\x03", "rm -rf ."] {
            assert_eq!(sends(other), ENTER, "{other}");
        }
    }

    #[test]
    fn one_that_was_swallowed_goes_again() {
        let box_ = held(&["❯ Release the new", "  cart"]);
        assert!(pressed_for_nothing(
            Some((LATER, &box_)),
            Some(&held(&["❯ Release the new cart"]))
        ));
        assert!(pressed_for_nothing(None, Some(&box_)));
        assert!(pressed_for_nothing(Some((LATER, "")), None));
    }

    #[test]
    fn a_shell_command_counts_as_held() {
        let box_ = held(&["! npm test"]);
        assert_eq!(box_, "npmtest");
        assert!(pressed_for_nothing(Some((LATER, &box_)), Some(&box_)));
    }

    #[test]
    fn one_that_went_through_does_not_go_again() {
        let was = held(&["❯ Release the new cart"]);
        for now in ["❯ ", "❯ A note I had started", "❯ also ren"] {
            assert!(
                !pressed_for_nothing(Some((LATER, &was)), Some(&held(&[now]))),
                "{now}"
            );
        }
    }

    #[test]
    fn one_drawn_differently_since_is_the_same_message() {
        for (was, now) in [
            ("❯ /tmp/cart.png Fix this", "❯ [Image #1] Fix this"),
            ("❯ First line of the log", "❯ [Pasted text #1 +30 lines]"),
            ("❯ Release the", "❯ Release the new cart"),
        ] {
            let (was, now) = (held(&[was]), held(&[now]));
            assert!(
                pressed_for_nothing(Some((LATER, &was)), Some(&now)),
                "{now}"
            );
        }
        let label = held(&["❯ [Image #1] Fix this"]);
        assert!(!pressed_for_nothing(
            Some((LATER, &label)),
            Some(&held(&["❯ A note"]))
        ));
    }

    #[test]
    fn two_that_arrive_together_count_as_one() {
        assert!(!pressed_for_nothing(
            Some((Duration::from_millis(3), "Fixit")),
            Some("Fixit")
        ));
    }
}
