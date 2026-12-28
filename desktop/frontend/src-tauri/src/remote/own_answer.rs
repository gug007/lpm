//! Answers in the user's own words that a phone wrote into a question. Claude
//! puts one back in its input box when the question is cancelled, behind the
//! chat, where the next message would be added to it, so it comes out of there.
//! The desktop's chat does the same from its xterm (src/conversation/ownAnswer.ts).
use super::agent_screen::{gone, input_on_screen, is_claude, on_screen, until};
use super::RemoteHub;
use crate::agent_rewind as screen;
use crate::rt::AppHandle;
use std::collections::HashMap;
use std::sync::{LazyLock, Mutex};
use std::time::{Duration, Instant};

const ESC: &str = "\x1b";
/// Claude puts the answer back as the question closes, well inside this.
const RETURNS: Duration = Duration::from_millis(1500);
/// Esc twice empties Claude's input box; Ctrl+C would too, but arms quitting.
const SECOND_ESC: Duration = Duration::from_millis(100);
const EMPTIES: Duration = Duration::from_millis(500);
/// In vim mode Esc leaves the text where it is. There Ctrl+U clears a row at a time
/// while words are typed, and all but its last letter otherwise.
const TYPING: &str = "-- INSERT --";
const CLEARS_TYPING: &str = "\x15";
const CLEARS: &str = "\x15\x0b";
/// Claude takes a longer run of keys for pasted text.
const KEYS_AT_ONCE: usize = 16;
const CLEARS_FOR: Duration = Duration::from_millis(1500);
const DRAWS: Duration = Duration::from_millis(200);
/// More than a form of questions can ask for.
const KEPT: usize = 8;

static WRITTEN: LazyLock<Mutex<HashMap<String, Vec<String>>>> = LazyLock::new(Default::default);

pub(super) fn note(terminal: &str, text: &str) {
    let mut written = WRITTEN.lock().unwrap();
    let answers = written.entry(terminal.to_string()).or_default();
    answers.push(text.to_string());
    let extra = answers.len().saturating_sub(KEPT);
    answers.drain(..extra);
}

/// The question on `terminal` was cancelled.
pub(super) fn clear(hub: &RemoteHub, app: &AppHandle, terminal: &str) {
    let Some(answers) = WRITTEN.lock().unwrap().remove(terminal) else {
        return;
    };
    if !is_claude(hub, terminal) {
        return;
    }
    let (hub, app, terminal) = (hub.clone(), app.clone(), terminal.to_string());
    std::thread::spawn(move || {
        let back = until(RETURNS, || {
            input_on_screen(&hub, &terminal).filter(|row| put_back(row, &answers))
        });
        if back.is_none() {
            return;
        }
        let typing = on_screen(&hub, &terminal)
            .iter()
            .any(|row| row.trim_start().starts_with(TYPING));
        let _ = empty(
            typing,
            &|| input_on_screen(&hub, &terminal).is_some_and(|row| put_back(&row, &answers)),
            &|keys| crate::pty::remote_write(&app, &terminal, keys).map_err(|_| gone()),
        );
    });
}

/// Empties Claude's input box while it still `holds` the answer.
fn empty(
    typing: bool,
    holds: &dyn Fn() -> bool,
    press: &dyn Fn(&str) -> Result<(), String>,
) -> Result<(), String> {
    let emptied = || (!holds()).then_some(());
    if !typing {
        press(ESC)?;
        std::thread::sleep(SECOND_ESC);
        press(ESC)?;
        if until(EMPTIES, emptied).is_some() {
            return Ok(());
        }
    }
    let clears = if typing { CLEARS_TYPING } else { CLEARS };
    let end = Instant::now() + CLEARS_FOR;
    while holds() && Instant::now() < end {
        press(&clears.repeat(KEYS_AT_ONCE / clears.len()))?;
        until(DRAWS, emptied);
    }
    Ok(())
}

fn put_back(row: &str, answers: &[String]) -> bool {
    answers.iter().any(|answer| screen::sent(row, answer))
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::cell::{Cell, RefCell};

    #[test]
    fn only_an_answer_written_from_the_phone_comes_out_of_the_input() {
        let answers = vec!["Georgia".to_string(), "Teal,\nlike the logo".to_string()];
        assert!(put_back("Georgia", &answers));
        assert!(put_back("Teal,", &answers));
        assert!(!put_back("fix the tests", &answers));
    }

    #[test]
    fn keeps_the_latest_answers_of_each_terminal() {
        for i in 0..KEPT + 3 {
            note("own-answer-test", &format!("answer {i}"));
        }
        let kept = WRITTEN.lock().unwrap().remove("own-answer-test").unwrap();
        assert_eq!(kept.len(), KEPT);
        assert_eq!(kept[0], "answer 3");
    }

    /// What `empty` presses while a box of `rows` rows empties by one with each `clears`.
    fn emptied(typing: bool, rows: usize, clears: &str) -> Vec<String> {
        let left = Cell::new(rows);
        let pressed = RefCell::new(Vec::new());
        empty(typing, &|| left.get() > 0, &|keys| {
            pressed.borrow_mut().push(keys.to_string());
            left.set(left.get().saturating_sub(keys.matches(clears).count()));
            Ok(())
        })
        .unwrap();
        pressed.into_inner()
    }

    #[test]
    fn esc_twice_empties_the_box() {
        assert_eq!(emptied(false, 2, ESC), [ESC, ESC]);
    }

    #[test]
    fn in_vim_mode_the_box_is_emptied_with_keys_vim_takes() {
        let typing = "\x15".repeat(16);
        assert_eq!(emptied(true, 20, "\x15"), [typing.clone(), typing]);
        let normal = "\x15\x0b".repeat(8);
        assert_eq!(emptied(false, 3, CLEARS), [ESC, ESC, normal.as_str()]);
    }
}
