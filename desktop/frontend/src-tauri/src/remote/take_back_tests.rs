use super::*;
use std::cell::RefCell;

const RULE: &str = "────────────────────────────────────────────────────────────";
const HISTORY: &str = "─── History 3/3 ────────────────────────────────────────────";

fn boxed(rows: &[&str], rule: &str) -> Vec<String> {
    let mut drawn = vec!["✳ Fixing links…".to_string(), rule.to_string()];
    drawn.push(format!("❯ {}", rows.first().unwrap_or(&"")));
    drawn.extend(rows.iter().skip(1).map(|row| format!("  {row}")));
    drawn.extend([RULE.to_string(), "  ⏵⏵ auto mode on".to_string()]);
    drawn
}

/// Claude Code with `queue` waiting and "Fix the links" sent before.
struct Claude {
    queue: Vec<&'static str>,
    screen: RefCell<Vec<String>>,
    did: RefCell<Vec<String>>,
}

fn claude(queue: &[&'static str], typed: &[&str]) -> Claude {
    Claude {
        queue: queue.to_vec(),
        screen: RefCell::new(boxed(typed, RULE)),
        did: RefCell::default(),
    }
}

impl Claude {
    fn did(&self) -> Vec<String> {
        self.did.borrow().clone()
    }
}

impl Terminal for Claude {
    fn rows(&self) -> Vec<String> {
        self.screen.borrow().clone()
    }

    fn typed(&self) -> Vec<String> {
        self.rows()
    }

    fn press(&self, keys: &str) -> Result<(), String> {
        *self.screen.borrow_mut() = match keys {
            UP if self.queue.is_empty() => boxed(&["Fix the links"], HISTORY),
            UP => boxed(&self.queue, RULE),
            _ => boxed(&[], RULE),
        };
        let clears = keys.starts_with(CLEAR_LINE);
        self.did
            .borrow_mut()
            .push(if clears { "clear" } else { keys }.to_string());
        Ok(())
    }

    fn send(&self, prompt: &str) -> Result<(), String> {
        self.did.borrow_mut().push(format!("send {prompt}"));
        Ok(())
    }
}

fn take(claude: &Claude, queued: &[&str], at: usize) -> &'static str {
    let queued: Vec<String> = queued.iter().map(|text| text.to_string()).collect();
    take_back(claude, &queued, at).unwrap()
}

#[test]
fn takes_one_out_and_types_the_others_again_in_their_order() {
    let it = claude(&["Skip the tests", "Leave the guide", "Then push"], &[]);
    let queued = ["Skip the tests", "Leave the guide", "Then push"];
    assert_eq!(take(&it, &queued, 1), "taken");
    let did = [UP, "clear", "send Skip the tests", "send Then push"];
    assert_eq!(it.did(), did);
}

#[test]
fn leaves_what_claude_read_and_its_history_alone() {
    let it = claude(&[], &[]);
    assert_eq!(take(&it, &["Leave the guide"], 0), "read");
    assert_eq!(it.did(), [UP, DOWN]);
}

#[test]
fn queues_everything_again_when_a_message_it_doesnt_know_waits_too() {
    let it = claude(&["Typed in the terminal", "Leave the guide"], &[]);
    assert_eq!(take(&it, &["Leave the guide"], 0), "mixed");
    assert_eq!(it.did(), [UP, "\r"]);
}

#[test]
fn presses_nothing_over_a_question_and_sets_a_draft_aside() {
    let asking = claude(&["Leave the guide"], &[]);
    *asking.screen.borrow_mut() = ["Do you want to proceed?", "❯ 1. Yes", "  2. No"]
        .map(String::from)
        .to_vec();
    assert_eq!(take(&asking, &["Leave the guide"], 0), "covered");
    assert!(asking.did().is_empty());

    let drafted = claude(&["Leave the guide"], &["half a thought"]);
    assert_eq!(take(&drafted, &["Leave the guide"], 0), "taken");
    assert_eq!(drafted.did(), [SET_ASIDE, UP, "clear"]);
}

#[test]
fn reads_wrapped_rows_pictures_and_long_pastes_as_what_was_sent() {
    let holds = |held: &str, queued: &[&str]| {
        let queued: Vec<String> = queued.iter().map(|text| text.to_string()).collect();
        holds_queued(held, &queued)
    };
    assert!(holds(
        "fix the typo in\nthe readme (please)",
        &["fix the typo in the readme (please)"]
    ));
    assert!(holds(
        "[Image #2] what is this",
        &["[Image #1] what is this"]
    ));
    assert!(holds(
        "Read this\n[Pasted text #1 +9 lines]",
        &["Read this", "a\nb\nc"]
    ));
    assert!(!holds("fix the tests", &["fix the typo"]));
    assert!(!holds("fix the typo", &["fix the typo", "then push"]));
    assert!(!holds(
        "fix the typo\n[Pasted text #1 +9 lines]",
        &["fix the typo"]
    ));
}

#[test]
fn a_suggestion_under_claudes_cursor_isnt_text() {
    let drawn = |input: &str| {
        let mut grid = crate::termgrid::Grid::new(60, 6);
        grid.track_faint();
        let rows = format!("{RULE}\r\n❯ {input}\r\n{RULE}");
        crate::termvt::Parser::default().feed(rows.as_bytes(), &mut grid);
        screen::input(&grid.screen_rows())
    };
    let hint = "\x1b[7mP\x1b[0;2mress up to edit queued messages\x1b[0m";
    assert_eq!(drawn(hint), None);
    assert_eq!(drawn("\x1b[7m/\x1b[0mstatus").as_deref(), Some("/status"));
}
