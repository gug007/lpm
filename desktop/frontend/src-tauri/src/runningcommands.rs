//! The commands running in this computer's own terminals, for the question lpm
//! asks before it quits (quitCommands.ts). An agent is never one: it says itself
//! what it's doing. Neither is a service, which runs outside these terminals.
use crate::pty::{PtySession, PtyState};
use crate::rt::AppHandle;
use crate::status::StatusStore;
use crate::termrun::{is_agent_line, runs_agent};
use serde::Serialize;
use std::sync::Arc;
use tauri::Manager;

#[derive(Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RunningCommand {
    id: String,
    project: String,
    command: String,
    /// When it started, in millis, if anything says.
    since: Option<i64>,
    /// Whether its shell will say when it ends (cmdmarks.rs).
    told: bool,
}

/// Every command running now, the longest running first.
#[tauri::command(async)]
pub fn running_commands(app: AppHandle) -> Vec<RunningCommand> {
    let ptys = app.state::<PtyState>();
    let agents_at_work = app.state::<Arc<StatusStore>>().live_agent_panes();
    let sessions: Vec<Arc<PtySession>> = ptys
        .sessions
        .lock()
        .unwrap()
        .values()
        .filter(|sess| !sess.remote && !agents_at_work.contains(&sess.id))
        .cloned()
        .collect();
    let mut running: Vec<RunningCommand> = sessions
        .iter()
        .filter(|sess| !runs_agent(&app, &sess.id))
        .filter_map(|sess| command_in(&app, sess))
        .collect();
    running.sort_by_key(|command| command.since.unwrap_or(0));
    running
}

fn command_in(app: &AppHandle, sess: &PtySession) -> Option<RunningCommand> {
    let (line, since, told) = {
        let marks = sess.command_marks.lock().unwrap();
        (
            marks.running().map(str::to_string),
            marks.running_since(),
            marks.names_commands(),
        )
    };
    let command = name_of(
        line,
        || !told && sess.shell_at_prompt_now() == Some(false),
        || crate::pty::terminal_foreground_command(app.state(), sess.id.clone()),
    )?;
    Some(RunningCommand {
        id: sess.id.clone(),
        project: sess.project(),
        command,
        since: since.or_else(|| job_start(app, sess)),
        told,
    })
}

/// What to call the command a terminal runs: the line its shell named, else the
/// program in front of a shell that names none. None for an agent.
fn name_of(
    line: Option<String>,
    runs_unnamed: impl Fn() -> bool,
    program: impl Fn() -> String,
) -> Option<String> {
    line.or_else(|| runs_unnamed().then(program))
        .filter(|command| !command.trim().is_empty() && !is_agent_line(command))
}

/// When the job in front of the shell started, for a command lpm didn't see start.
fn job_start(app: &AppHandle, sess: &PtySession) -> Option<i64> {
    #[cfg(unix)]
    let pid = {
        let _ = app;
        crate::pty::foreground_leader(sess)?
    };
    #[cfg(windows)]
    let pid = {
        let shell = crate::pty::local_session_pid(&app.state::<PtyState>(), &sess.id)?;
        crate::shellprompt::foreground_now(shell as u32)
    };
    crate::osproc::started_unix(i64::from(pid)).map(|secs| secs * 1000)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn named(line: Option<&str>, runs_unnamed: bool, program: &str) -> Option<String> {
        name_of(
            line.map(str::to_string),
            || runs_unnamed,
            || program.to_string(),
        )
    }

    #[test]
    fn a_command_goes_by_the_line_its_shell_named() {
        let line = "pg_restore billing.dump";
        assert_eq!(
            named(Some(line), false, "pg_restore").as_deref(),
            Some(line)
        );
    }

    #[test]
    fn a_shell_that_names_none_goes_by_the_program_in_front() {
        assert_eq!(named(None, true, "node").as_deref(), Some("node"));
        assert_eq!(named(None, true, ""), None);
        assert_eq!(named(None, false, "fish"), None);
    }

    #[test]
    fn an_agent_is_no_command() {
        assert_eq!(named(Some("claude --continue"), false, "claude"), None);
        assert_eq!(named(None, true, "codex"), None);
    }
}
