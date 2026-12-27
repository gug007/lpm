//! What a terminal's shell says about the commands typed into it: the line it
//! is about to run (zsh preexec, bash PS0), how the last one ended and the folder
//! it is in now (before each prompt), as private OSCs that shellwrap.rs installs and xterm never
//! draws. The scanner picks them out of the pane's output where the pane runs,
//! so a tab can name what runs in it even while nothing is drawing it; a paired
//! Mac hears the same event forwarded (peer.rs).
use crate::rt::AppHandle;
use serde::Serialize;
use tauri::Emitter;

pub const EVENT: &str = "terminal-command";

const PREFIX: &str = "\x1b]770";
// The hooks cut the line at 200 characters and the folder at 1000; anything much
// longer isn't ours.
const MAX_BODY: usize = 4096;

#[derive(Debug, PartialEq)]
pub enum Mark {
    Start(String),
    End(i32),
}

/// Carries a mark split across output chunks over to the next one.
#[derive(Default)]
pub struct Scanner {
    partial: String,
    running: Option<String>,
    running_since: Option<i64>,
    names: bool,
    last_code: Option<i32>,
    folder: Option<String>,
}

enum Found {
    At(usize, usize),
    Broken,
    Incomplete,
}

impl Scanner {
    /// Feed one chunk of a terminal's output, telling the window about each mark.
    pub fn scan(&mut self, app: &AppHandle, id: &str, text: &str) -> Vec<Mark> {
        if self.partial.is_empty() && !text.contains('\x1b') {
            return Vec::new();
        }
        let marks = self.feed_live(text, crate::status::now_millis);
        for mark in &marks {
            let (command, code) = match mark {
                Mark::Start(line) => (Some(line.clone()), None),
                Mark::End(status) => (None, Some(*status)),
            };
            let at = crate::status::now_millis();
            let _ = app.emit(
                EVENT,
                CommandEvent {
                    id,
                    command,
                    code,
                    folder: code.and(self.folder.as_deref()),
                    at,
                },
            );
        }
        marks
    }

    /// Whether this shell says when it starts a line, not just how one ended.
    pub fn names_commands(&self) -> bool {
        self.names
    }

    /// How the last line ended, while none runs.
    pub fn last_code(&self) -> Option<i32> {
        self.last_code
    }

    /// The folder the shell said it is in, as the system spells it.
    pub fn folder(&self) -> Option<String> {
        self.folder.clone()
    }

    /// The line the shell is running, as far as it was typed while lpm listened.
    pub fn running(&self) -> Option<&str> {
        self.running.as_deref()
    }

    /// When that line started, in millis, if lpm saw it start.
    pub fn running_since(&self) -> Option<i64> {
        self.running_since
    }

    /// [`Self::feed`] for output as it's drawn, so a line that starts in it starts `now`.
    fn feed_live(&mut self, text: &str, now: impl Fn() -> i64) -> Vec<Mark> {
        let marks = self.feed(text);
        match marks.last() {
            Some(Mark::Start(_)) => self.running_since = Some(now()),
            Some(Mark::End(_)) => self.running_since = None,
            None => {}
        }
        marks
    }

    pub fn feed(&mut self, text: &str) -> Vec<Mark> {
        let marks = self.read(text);
        self.names |= marks.iter().any(|m| matches!(m, Mark::Start(_)));
        if let Some(last) = marks.last() {
            (self.running, self.last_code) = match last {
                Mark::Start(line) => (Some(line.clone()), None),
                Mark::End(code) => (None, Some(*code)),
            };
        }
        marks
    }

    fn read(&mut self, text: &str) -> Vec<Mark> {
        let owned;
        let mut s = if self.partial.is_empty() {
            text
        } else {
            self.partial.push_str(text);
            owned = std::mem::take(&mut self.partial);
            owned.as_str()
        };
        let mut marks = Vec::new();
        while let Some(at) = s.find(PREFIX) {
            let rest = &s[at + PREFIX.len()..];
            match terminator(rest) {
                Found::At(end, len) => {
                    let body = &rest[..end];
                    match body.strip_prefix("6;") {
                        Some(folder) => self.folder = crate::termfolder::native(folder),
                        None => marks.extend(parse(body)),
                    }
                    s = &rest[end + len..];
                }
                Found::Broken => s = rest,
                Found::Incomplete => {
                    self.partial = s[at..].to_string();
                    return marks;
                }
            }
        }
        self.partial = trailing_prefix(s).to_string();
        marks
    }
}

fn terminator(rest: &str) -> Found {
    let bytes = rest.as_bytes();
    for (i, &b) in bytes.iter().enumerate() {
        if i > MAX_BODY {
            return Found::Broken;
        }
        match b {
            0x07 => return Found::At(i, 1),
            0x1b => {
                return match bytes.get(i + 1) {
                    Some(b'\\') => Found::At(i, 2),
                    Some(_) => Found::Broken,
                    None => Found::Incomplete,
                }
            }
            _ => {}
        }
    }
    Found::Incomplete
}

/// `3;<line>` or `4;<status>`: what follows the shared `ESC ] 770`.
fn parse(body: &str) -> Option<Mark> {
    match body.split_once(';')? {
        ("3", line) => Some(Mark::Start(line.to_string())),
        ("4", status) => status.trim().parse().ok().map(Mark::End),
        _ => None,
    }
}

/// The end of a chunk that could be the start of the next mark.
fn trailing_prefix(s: &str) -> &str {
    (1..PREFIX.len())
        .rev()
        .find(|&n| s.ends_with(&PREFIX[..n]))
        .map_or("", |n| &s[s.len() - n..])
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
struct CommandEvent<'a> {
    id: &'a str,
    #[serde(skip_serializing_if = "Option::is_none")]
    command: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    code: Option<i32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    folder: Option<&'a str>,
    at: i64,
}

#[cfg(test)]
mod tests {
    use super::*;

    fn feed_all(chunks: &[&str]) -> Vec<Mark> {
        let mut scanner = Scanner::default();
        chunks.iter().flat_map(|c| scanner.feed(c)).collect()
    }

    #[test]
    fn reads_a_command_and_how_it_ended() {
        assert_eq!(
            feed_all(&["$ pnpm test\r\n\x1b]7703;pnpm test\x07 ✓ 9 passed\r\n\x1b]7704;0\x07$ "]),
            vec![Mark::Start("pnpm test".into()), Mark::End(0)],
        );
    }

    #[test]
    fn knows_what_runs_until_it_ends() {
        let mut scanner = Scanner::default();
        assert_eq!(scanner.running(), None);
        scanner.feed("$ npm install\r\n\x1b]7703;npm install\x07");
        scanner.feed("added 1 package");
        assert_eq!(scanner.running(), Some("npm install"));
        scanner.feed("\x1b]7704;0\x07$ ");
        assert_eq!(scanner.running(), None);
    }

    #[test]
    fn knows_since_when_a_line_it_saw_start_runs() {
        let mut scanner = Scanner::default();
        scanner.feed("$ make\r\n\x1b]7703;make\x07");
        assert_eq!(scanner.running_since(), None);
        scanner.feed_live("\x1b]7704;0\x07$ make\r\n\x1b]7703;make\x07", || 5);
        assert_eq!(scanner.running_since(), Some(5));
        scanner.feed_live("cc main.c", || 9);
        assert_eq!(scanner.running_since(), Some(5));
        scanner.feed_live("\x1b]7704;0\x07$ ", || 12);
        assert_eq!(scanner.running_since(), None);
    }

    #[test]
    fn a_shell_that_only_says_how_lines_end_names_none() {
        let mut scanner = Scanner::default();
        scanner.feed("\x1b]7704;0\x07$ make\r\n\x1b]7704;2\x07$ ");
        assert!(!scanner.names_commands());
        scanner.feed("\x1b]7703;make\x07");
        assert!(scanner.names_commands());
    }

    #[cfg(unix)]
    #[test]
    fn knows_the_folder_of_the_last_prompt() {
        let mut scanner = Scanner::default();
        assert_eq!(scanner.folder(), None);
        let marks = scanner.feed("\x1b]7706;/srv/my app\x07\x1b]7704;0\x07$ ");
        assert_eq!(marks, vec![Mark::End(0)]);
        assert_eq!(scanner.folder().as_deref(), Some("/srv/my app"));
        scanner.feed("cd web\r\n\x1b]7703;cd web\x07\x1b]7706;/srv/my app/w");
        assert_eq!(scanner.folder().as_deref(), Some("/srv/my app"));
        scanner.feed("eb\x07\x1b]7704;0\x07$ ");
        assert_eq!(scanner.folder().as_deref(), Some("/srv/my app/web"));
    }

    #[test]
    fn takes_the_string_terminator_too() {
        assert_eq!(feed_all(&["\x1b]7704;130\x1b\\"]), vec![Mark::End(130)]);
    }

    #[test]
    fn joins_a_mark_split_across_chunks() {
        assert_eq!(
            feed_all(&["out\x1b", "]77", "03;cargo bu", "ild --rel", "ease\x07more"]),
            vec![Mark::Start("cargo build --release".into())],
        );
        assert_eq!(feed_all(&["\x1b]7704;1", "\x1b", "\\"]), vec![Mark::End(1)]);
    }

    #[test]
    fn leaves_other_sequences_alone() {
        assert_eq!(
            feed_all(&["\x1b]0;title\x07\x1b]7701;0\x07\x1b]7702;\x07\x1b[31mred\x1b[0m"]),
            vec![],
        );
    }

    #[test]
    fn drops_a_mark_cut_off_by_another_sequence() {
        assert_eq!(
            feed_all(&["\x1b]7703;half\x1b[0m\x1b]7704;2\x07"]),
            vec![Mark::End(2)],
        );
    }

    #[test]
    fn keeps_unicode_whole() {
        assert_eq!(
            feed_all(&["é\x1b]7703;echo «héllo» 🚀\x07é"]),
            vec![Mark::Start("echo «héllo» 🚀".into())],
        );
    }

    #[test]
    fn carries_nothing_after_plain_output() {
        let mut scanner = Scanner::default();
        scanner.feed("plain text\x1b[0m");
        assert!(scanner.partial.is_empty());
        scanner.feed("ends with \x1b]7");
        assert_eq!(scanner.partial, "\x1b]7");
    }
}
