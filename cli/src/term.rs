//! The terminal a person is at: how wide it is, and asking them something.

use crate::style::Style;
use std::io::IsTerminal;

/// How wide this terminal is. None when nothing here is one.
pub fn width() -> Option<usize> {
    terminal_size::terminal_size().map(|(width, _)| width.0.into())
}

/// Whether someone is there to answer: both ends are a terminal, and the
/// command isn't one whose output a program reads.
pub fn can_ask(as_json: bool) -> bool {
    !as_json && std::io::stdin().is_terminal() && std::io::stderr().is_terminal()
}

/// Colors for what goes to stdout, none once it is piped or redirected.
pub fn stdout_style() -> Style {
    Style {
        on: std::io::stdout().is_terminal(),
    }
}

/// Colors for what goes to stderr, whose reader isn't stdout's.
pub fn stderr_style() -> Style {
    Style {
        on: std::io::stderr().is_terminal(),
    }
}

#[derive(Clone, Copy, PartialEq)]
pub enum Default {
    Yes,
    No,
}

/// Asks `question` on stderr. Enter takes the default; no more input is a no.
pub fn confirmed(question: &str, default: Default) -> bool {
    let choices = match default {
        Default::Yes => "[Y/n]",
        Default::No => "[y/N]",
    };
    write_stderr(&format!("{question} {choices} "));
    let mut answer = String::new();
    match std::io::stdin().read_line(&mut answer) {
        Ok(read) if read > 0 => is_yes(&answer, default),
        _ => {
            write_stderr("\n");
            false
        }
    }
}

fn is_yes(answer: &str, default: Default) -> bool {
    match answer.trim().to_lowercase().as_str() {
        "" => default == Default::Yes,
        "y" | "yes" => true,
        _ => false,
    }
}

pub fn write_stderr(text: &str) {
    crate::printing::write_to("stderr", std::io::stderr(), format_args!("{text}"));
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn enter_takes_the_default_and_anything_unclear_is_a_no() {
        assert!(is_yes("\n", Default::Yes) && !is_yes("\n", Default::No));
        for yes in ["y\n", "Y\r\n", " yes "] {
            assert!(is_yes(yes, Default::No), "{yes:?}");
        }
        for no in ["n\n", "no", "sure", "yeah no\n", "1"] {
            assert!(!is_yes(no, Default::Yes), "{no:?}");
        }
    }
}
