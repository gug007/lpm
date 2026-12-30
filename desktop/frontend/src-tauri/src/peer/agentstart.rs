//! Where an agent's command starts in what its shell prints (agentexec.rs). The
//! login shell says what the account's startup files say first, on the same
//! stdout and stderr, so its line says a word of lpm's own on both before the
//! command: everything up to that word is the shell's, and is left out.
use crate::shellpath::is_job_control_notice;

/// A shell that has said this much without the word won't say it.
const MOST: usize = 256 * 1024;

pub(super) struct Start {
    word: String,
    /// The command's stderr goes to its stdout, so what it prints keeps its order.
    together: bool,
}

impl Start {
    pub(super) fn new() -> Self {
        Start {
            word: format!("lpm-{}", uuid::Uuid::new_v4()),
            together: false,
        }
    }

    pub(super) fn together(self, together: bool) -> Self {
        Start { together, ..self }
    }

    /// `command` as a login shell's line, after the word. It runs in a subshell so
    /// an `exit` in it ends only the subshell: exiting the interactive login shell
    /// itself makes bash print "logout".
    pub(super) fn line(&self, command: &str) -> String {
        let say = format!("printf '\\n%s\\n' {}", self.word);
        let to = if self.together { " 2>&1" } else { "" };
        format!("{say} && {say} >&2 && ( {command}\n){to}")
    }

    pub(super) fn filter(&self) -> Filter {
        Filter {
            word: Some(format!("\n{}\n", self.word).into_bytes()),
            held: Vec::new(),
        }
    }
}

/// One stream of a shell, without what it printed before the command.
pub(super) struct Filter {
    /// Still to come.
    word: Option<Vec<u8>>,
    held: Vec<u8>,
}

impl Filter {
    pub(super) fn pass(&mut self, bytes: &[u8]) -> Vec<u8> {
        let Some(word) = &self.word else {
            return bytes.to_vec();
        };
        let seen = self.held.len().saturating_sub(word.len());
        self.held.extend_from_slice(bytes);
        let found = self.held[seen..]
            .windows(word.len())
            .position(|window| window == word);
        match found {
            Some(at) => {
                let after = self.held.split_off(seen + at + word.len());
                self.word = None;
                self.held.clear();
                after
            }
            None if self.held.len() > MOST => self.rest(),
            None => Vec::new(),
        }
    }

    /// What is held when the shell never got to the command: it says why, after
    /// the lines an interactive one prints for want of a terminal.
    pub(super) fn rest(&mut self) -> Vec<u8> {
        self.word = None;
        let mut held = std::mem::take(&mut self.held);
        while let Some(end) = held.iter().position(|&b| b == b'\n') {
            let line = String::from_utf8_lossy(&held[..end]);
            if !is_job_control_notice(line.trim_end_matches('\r')) {
                break;
            }
            held.drain(..=end);
        }
        held
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn what_the_shell_says_before_the_command_is_left_out() {
        let start = Start::new();
        let mut out = start.filter();
        assert!(out.pass(b"Welcome back!\n\x1b]1337;User=me\x07").is_empty());
        let (a, b) = start.word.split_at(9);
        assert!(out.pass(format!("\n{a}").as_bytes()).is_empty());
        assert_eq!(out.pass(format!("{b}\n\n1.4.0\n").as_bytes()), b"\n1.4.0\n");
        assert_eq!(out.pass(b"more"), b"more");
        assert!(out.rest().is_empty());
    }

    #[test]
    fn the_word_in_a_traced_line_is_not_the_start() {
        let start = Start::new();
        let mut err = start.filter();
        let traced = format!("+ {}\n", start.line("true"));
        assert!(err.pass(traced.as_bytes()).is_empty());
        assert_eq!(err.pass(format!("\n{}\nyes", start.word).as_bytes()), b"yes");
    }

    #[test]
    fn a_shell_that_never_got_to_the_command_says_why() {
        let mut err = Start::new().filter();
        let notices = "bash: cannot set terminal process group (-1): Inappropriate ioctl for \
            device\nbash: no job control in this shell\n";
        assert!(err.pass(notices.as_bytes()).is_empty());
        assert!(err.pass(b"cd: no such folder\nmore").is_empty());
        assert_eq!(err.rest(), b"cd: no such folder\nmore");
    }

    #[test]
    fn a_shell_that_only_prints_is_not_held_for_good() {
        let mut out = Start::new().filter();
        let line = vec![b'x'; MOST];
        assert!(out.pass(&line).is_empty());
        assert_eq!(out.pass(b"!").len(), MOST + 1);
        assert_eq!(out.pass(b"now"), b"now");
    }
}
