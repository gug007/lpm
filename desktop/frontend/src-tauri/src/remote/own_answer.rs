//! Answers in the user's own words that a phone wrote into a question. Claude
//! puts one back in its input box when the question is cancelled, behind the
//! chat, where the next message would be added to it, so it comes out of there.
//! The desktop's chat does the same from its xterm (src/conversation/ownAnswer.ts).
use super::agent_screen::{input_on_screen, is_claude, until};
use super::RemoteHub;
use crate::agent_rewind as screen;
use crate::rt::AppHandle;
use std::collections::HashMap;
use std::sync::{LazyLock, Mutex};
use std::time::Duration;

const ESC: &str = "\x1b";
/// Claude puts the answer back as the question closes, well inside this.
const RETURNS: Duration = Duration::from_millis(1500);
/// Esc twice empties Claude's input box; Ctrl+C would too, but arms quitting.
const SECOND_ESC: Duration = Duration::from_millis(100);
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
        if back.is_none() || crate::pty::remote_write(&app, &terminal, ESC).is_err() {
            return;
        }
        std::thread::sleep(SECOND_ESC);
        let _ = crate::pty::remote_write(&app, &terminal, ESC);
    });
}

fn put_back(row: &str, answers: &[String]) -> bool {
    answers.iter().any(|answer| screen::sent(row, answer))
}

#[cfg(test)]
mod tests {
    use super::*;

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
}
