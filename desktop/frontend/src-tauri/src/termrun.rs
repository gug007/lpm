//! What runs in each local terminal right now, and how the last command there
//! ended: what a phone's "Tell Me When It Finishes" (tell_when.rs) goes by.
//!
//! A shell that names its commands (cmdmarks.rs) says both itself, with the exit
//! code. For any other, what holds the terminal is looked at once its output
//! settles, and only while a phone shows the terminal or waits on it: a command
//! starting or the prompt coming back always prints something, so nothing polls.
//! Such a command has no name, and no result unless the shell reports one.
//!
//! An agent is never a command here: it says itself when it's done.
use crate::agentkind::AgentKind;
use crate::cmdmarks::{Mark, Scanner};
use crate::pty::{PtySession, PtyState};
use crate::rt::AppHandle;
use serde_json::{json, Value};
use std::collections::HashMap;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, LazyLock, Mutex};
use std::time::Duration;
use tauri::Manager;

/// How long after some output a terminal is looked at. Telling takes a look at
/// every process on Windows.
const SETTLE: Duration = Duration::from_millis(if cfg!(windows) { 1500 } else { 500 });

const MAX_NAME: usize = 24;
const MAX_WORDS: usize = 3;
/// A phone's row shows less of a command than this.
const MAX_LINE: usize = 200;

#[derive(Clone, Debug, PartialEq)]
pub struct Run {
    /// Tells this command from the next one typed in the same terminal.
    pub run: String,
    /// "npm test", or empty when the shell doesn't say.
    pub name: String,
    /// When it started, in millis, if lpm saw it start.
    pub since: Option<i64>,
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub enum End {
    Code(i32),
    /// It's over, and nothing said how it went.
    Unknown,
    TabClosed,
    /// Its shell ended with it, or under it.
    WithShell,
}

#[derive(Clone, Debug, PartialEq)]
pub struct Ended {
    pub run: Run,
    pub how: End,
    pub at: i64,
}

/// The command a tab's row lists: the one running, or the last one that ended.
#[derive(Clone, Debug, PartialEq)]
struct Ran {
    line: String,
    /// When it started, in millis, while it runs; unknown for one older than lpm.
    since: Option<i64>,
    over: Option<(i32, i64)>,
}

#[derive(Debug, PartialEq)]
enum Change {
    Started,
    Ended(Ended),
    /// What ran turned out to be an agent.
    Dropped,
}

#[derive(Default)]
struct Tracked {
    names: bool,
    run: Option<Run>,
    last: Option<Ended>,
    ran: Option<Ran>,
    /// What the shell last reported, until it names another command.
    code: Option<i32>,
    seen_idle: bool,
    /// A look found the prompt back; the next one settles it.
    leaving: bool,
    looking: bool,
    again: bool,
}

impl Tracked {
    fn begin(&mut self, name: String, since: Option<i64>, at: i64) {
        static SERIAL: AtomicU64 = AtomicU64::new(0);
        let serial = SERIAL.fetch_add(1, Ordering::Relaxed);
        self.leaving = false;
        self.code = None;
        self.run = Some(Run {
            run: format!("{at}-{serial}"),
            name,
            since,
        });
    }

    fn end(&mut self, how: End, at: i64) -> Option<Change> {
        self.leaving = false;
        let run = self.run.take()?;
        let ended = Ended { run, how, at };
        self.last = Some(ended.clone());
        Some(Change::Ended(ended))
    }

    fn mark(&mut self, mark: &Mark, at: i64) -> Option<Change> {
        match mark {
            Mark::Start(line) => {
                self.names = true;
                self.ran = None;
                if is_agent_line(line) {
                    self.code = None;
                    return self.run.take().map(|_| Change::Dropped);
                }
                self.ran = ran_line(line, Some(at));
                self.begin(command_name(line), Some(at), at);
                Some(Change::Started)
            }
            Mark::End(code) => {
                self.code = Some(*code);
                self.seen_idle = true;
                if let Some(ran) = self.ran.as_mut().filter(|ran| ran.over.is_none()) {
                    ran.over = Some((*code, at));
                }
                self.end(End::Code(*code), at)
            }
        }
    }

    /// What holding the terminal says, and whether to look once more.
    fn look(&mut self, busy: Option<bool>, agent: bool, at: i64) -> (Option<Change>, bool) {
        if agent {
            return (self.run.take().map(|_| Change::Dropped), false);
        }
        match busy {
            Some(true) => {
                self.leaving = false;
                if self.run.is_some() {
                    return (None, false);
                }
                let since = self.seen_idle.then_some(at);
                self.begin(String::new(), since, at);
                (Some(Change::Started), false)
            }
            Some(false) => {
                self.seen_idle = true;
                if self.run.is_none() {
                    (None, false)
                } else if !self.leaving {
                    self.leaving = true;
                    (None, true)
                } else {
                    (self.end(End::Unknown, at), false)
                }
            }
            None => (None, false),
        }
    }
}

fn ran_line(line: &str, since: Option<i64>) -> Option<Ran> {
    let line = line.trim();
    (!line.is_empty()).then(|| Ran {
        line: line.chars().take(MAX_LINE).collect(),
        since,
        over: None,
    })
}

static TERMINALS: LazyLock<Mutex<HashMap<String, Tracked>>> = LazyLock::new(Mutex::default);

fn now() -> i64 {
    crate::status::now_millis()
}

/// "npm test", "docker compose up": the program and the words saying what it
/// does, as the desktop names a tab after it (tabCommand.ts). Everything from
/// the first flag on is left out, where tokens and passwords tend to go.
pub fn command_name(line: &str) -> String {
    let mut words = line
        .split_whitespace()
        .skip_while(|word| is_assignment(word));
    let Some(program) = words.next() else {
        return String::new();
    };
    let program = program.rsplit('/').next().unwrap_or_default();
    if program.chars().count() > MAX_NAME {
        let cut: String = program.chars().take(MAX_NAME - 1).collect();
        return format!("{cut}…");
    }
    let mut name = program.to_string();
    for word in words.take(MAX_WORDS - 1) {
        let stops = word.starts_with('-') || word.contains(['|', ';', '&', '<', '>']);
        if stops || name.chars().count() + 1 + word.chars().count() > MAX_NAME {
            break;
        }
        name = format!("{name} {word}");
    }
    name
}

fn is_assignment(word: &str) -> bool {
    word.split_once('=').is_some_and(|(key, _)| {
        !key.starts_with(|c: char| c.is_ascii_digit())
            && !key.is_empty()
            && key.chars().all(|c| c.is_ascii_alphanumeric() || c == '_')
    })
}

pub(crate) fn is_agent_line(line: &str) -> bool {
    line.split(|c: char| c.is_whitespace() || ";&|'\"".contains(c))
        .filter_map(|token| token.rsplit('/').next())
        .any(|word| AgentKind::ALL.iter().any(|agent| agent.program() == word))
}

pub(crate) fn runs_agent(app: &AppHandle, id: &str) -> bool {
    crate::agentexit::resumes(id) || crate::remote::tell_when::is_agent_tab(app, id)
}

/// A chunk of a local terminal's output: the marks in it, and whether its shell
/// names its commands.
pub fn output(app: &AppHandle, sess: &Arc<PtySession>, marks: &[Mark], names: bool) {
    for mark in marks {
        let change = {
            let mut all = TERMINALS.lock().unwrap();
            all.entry(sess.id.clone()).or_default().mark(mark, now())
        };
        tell(app, sess, change);
    }
    if !names && wanted(app, &sess.id) {
        look_soon(app, sess);
    }
}

fn wanted(app: &AppHandle, id: &str) -> bool {
    crate::tell_when::waits_on(id) || crate::remote::tell_when::shown(app, id)
}

/// Look at a terminal whose shell doesn't name its commands, now and after each
/// burst of output, for as long as someone wants to know.
fn look_soon(app: &AppHandle, sess: &Arc<PtySession>) {
    {
        let mut all = TERMINALS.lock().unwrap();
        let t = all.entry(sess.id.clone()).or_default();
        t.again = true;
        if std::mem::replace(&mut t.looking, true) {
            return;
        }
    }
    let (app, sess) = (app.clone(), sess.clone());
    std::thread::spawn(move || loop {
        if let Some(t) = TERMINALS.lock().unwrap().get_mut(&sess.id) {
            t.again = false;
        }
        std::thread::sleep(SETTLE);
        let agent = runs_agent(&app, &sess.id);
        // What holds an agent's terminal doesn't matter, and can be slow to tell.
        let busy = if agent {
            None
        } else {
            sess.shell_at_prompt_now().map(|idle| !idle)
        };
        let (change, more) = {
            let mut all = TERMINALS.lock().unwrap();
            let Some(t) = all.get_mut(&sess.id) else {
                return;
            };
            let (change, unsure) = t.look(busy, agent, now());
            let more = unsure || t.again;
            t.looking = more;
            (change, more)
        };
        tell(&app, &sess, change);
        if !more {
            return;
        }
    });
}

fn tell(app: &AppHandle, sess: &PtySession, change: Option<Change>) {
    let Some(change) = change else {
        return;
    };
    crate::remote::tell_when::run_changed(app, &sess.id);
    crate::remote::tabs::command_changed(app, &sess.project());
    match change {
        Change::Started => {}
        Change::Ended(ended) => {
            crate::tell_when::command_ended(app, &sess.project(), &sess.id, &ended);
        }
        Change::Dropped => crate::tell_when::forget(app, &sess.id),
    }
}

/// A phone opened the terminal: catch up on one whose shell says nothing.
pub fn opened(app: &AppHandle, id: &str) {
    let Some(sess) = crate::pty::session(&app.state::<PtyState>(), id) else {
        return;
    };
    if !sess.remote && !sess.command_marks.lock().unwrap().names_commands() {
        look_soon(app, &sess);
    }
}

/// A terminal is over: its shell ended, or its tab was `closed`.
pub fn exited(app: &AppHandle, sess: &PtySession, closed: bool) {
    let how = if closed {
        End::TabClosed
    } else {
        End::WithShell
    };
    let change = {
        let mut all = TERMINALS.lock().unwrap();
        all.remove(&sess.id).and_then(|mut t| t.end(how, now()))
    };
    tell(app, sess, change);
}

/// What runs in a terminal, if anything does that isn't an agent.
pub fn running(id: &str) -> Option<Run> {
    TERMINALS.lock().unwrap().get(id)?.run.clone()
}

/// What the row of a tab called `label` says of its command: `line`, empty when the
/// tab is named after it, with `since` while it runs, or its `code` and when it ended.
pub fn listed(id: &str, label: &str) -> Option<Value> {
    let ran = TERMINALS.lock().unwrap().get(id)?.ran.clone()?;
    let line = if label == command_name(&ran.line) {
        ""
    } else {
        &ran.line
    };
    Some(match (ran.over, ran.since) {
        (Some((code, at)), _) => json!({ "line": line, "code": code, "at": at }),
        (None, Some(since)) => json!({ "line": line, "since": since }),
        (None, None) => json!({ "line": line }),
    })
}

/// How the command `run` ended, while nothing else has since.
pub fn ended(id: &str, run: &str) -> Option<Ended> {
    let all = TERMINALS.lock().unwrap();
    let last = all.get(id)?.last.as_ref()?;
    (last.run.run == run).then(|| last.clone())
}

/// A terminal the host kept while lpm was away, with what its replayed output
/// says ran in it.
pub fn adopted(id: &str, marks: &Scanner) {
    let mut t = Tracked {
        names: marks.names_commands(),
        code: marks.last_code(),
        ..Default::default()
    };
    if let Some(line) = marks.running().filter(|line| !is_agent_line(line)) {
        t.ran = ran_line(line, None);
        t.begin(command_name(line), None, now());
    }
    TERMINALS.lock().unwrap().insert(id.to_string(), t);
}

/// Carry on with a command that was running when lpm last quit, in a terminal
/// taken back since; or how it ended while lpm was away.
pub fn resume(app: &AppHandle, id: &str, run: &str, since: Option<i64>) -> Option<End> {
    let Some(sess) = crate::pty::session(&app.state::<PtyState>(), id) else {
        return Some(End::WithShell);
    };
    let at_prompt = sess.shell_at_prompt_now();
    let mut all = TERMINALS.lock().unwrap();
    let t = all.entry(id.to_string()).or_default();
    let over = t.resume(at_prompt, run, since);
    drop(all);
    if over.is_none() {
        crate::remote::tell_when::run_changed(app, id);
        opened(app, id);
    }
    over
}

impl Tracked {
    fn resume(&mut self, at_prompt: Option<bool>, run: &str, since: Option<i64>) -> Option<End> {
        let over = match &self.run {
            Some(_) => false,
            None if self.names => self.code.is_some() || at_prompt == Some(true),
            None => at_prompt == Some(true),
        };
        if over {
            return Some(self.code.map_or(End::Unknown, End::Code));
        }
        let name = self.run.take().map(|r| r.name).unwrap_or_default();
        self.run = Some(Run {
            run: run.to_string(),
            name,
            since,
        });
        None
    }
}

#[cfg(test)]
#[path = "termrun_tests.rs"]
mod tests;
