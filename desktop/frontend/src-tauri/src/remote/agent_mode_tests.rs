use super::*;
use std::cell::Cell;

/// A Claude whose ⇧⇥ goes round `modes`, from the first.
struct Claude {
    modes: &'static [Option<Mode>],
    at: Cell<usize>,
    presses: Cell<usize>,
}

impl Claude {
    fn new(modes: &'static [Option<Mode>]) -> Self {
        Claude {
            modes,
            at: Cell::new(0),
            presses: Cell::new(0),
        }
    }

    fn go(&self, want: Mode) -> Result<Mode, String> {
        go_round(
            want,
            || self.modes[self.at.get()],
            || {
                self.presses.set(self.presses.get() + 1);
                self.at.set((self.at.get() + 1) % self.modes.len());
                Ok(())
            },
            |read| read(),
        )
    }
}

const ALL: &[Option<Mode>] = &[
    Some(Mode::Auto),
    Some(Mode::Ask),
    Some(Mode::AcceptEdits),
    Some(Mode::Plan),
];

#[test]
fn it_presses_until_the_screen_says_the_mode() {
    let claude = Claude::new(ALL);
    assert_eq!(claude.go(Mode::Plan), Ok(Mode::Plan));
    assert_eq!(claude.presses.get(), 3);
    assert_eq!(claude.go(Mode::Plan), Ok(Mode::Plan));
    assert_eq!(claude.presses.get(), 3);
}

#[test]
fn a_mode_claude_lacks_leaves_it_as_it_was() {
    let claude = Claude::new(&ALL[1..]);
    let refused = claude.go(Mode::Auto).unwrap_err();
    assert_eq!(refused, "Claude Code has no Auto mode here.");
    assert_eq!(claude.at.get(), 0);
}

#[test]
fn a_question_is_never_answered_with_the_key() {
    let asking = Claude::new(&[None]);
    assert_eq!(asking.go(Mode::Plan).unwrap_err(), COVERED);
    assert_eq!(asking.presses.get(), 0);

    let asks_on_the_way = Claude::new(&[Some(Mode::Plan), None, Some(Mode::Ask)]);
    assert_eq!(asks_on_the_way.go(Mode::Ask).unwrap_err(), UNCONFIRMED);
    assert_eq!(asks_on_the_way.presses.get(), 1);
}

#[test]
fn auto_is_offered_where_the_tab_has_been_in_it() {
    let tab = "agent-mode-test";
    assert!(!noted(tab, Mode::Plan).auto);
    assert!(noted(tab, Mode::Auto).auto);
    assert!(noted(tab, Mode::Plan).auto);
    forget(tab);
    assert!(!noted(tab, Mode::Plan).auto);
}
