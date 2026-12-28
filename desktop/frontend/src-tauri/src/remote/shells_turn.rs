//! A tab whose agent quit or crashed is its shell's again, and the shell runs whatever
//! is typed for the agent as a command. The agent's box and its question stay on the
//! screen, and its last report stands a moment longer, so neither says so.
use crate::pty::PtyState;
use crate::rt::AppHandle;
use tauri::Manager;

pub(super) const EXITED: &str = "The agent has exited. Open the tab to reply.";
/// Clears a line typed before the shell was seen to have the tab: the command that starts
/// the agent again would be typed onto it. A crashed agent can leave the terminal without
/// its signal keys, where zsh takes Ctrl+C for one more letter: Ctrl+U clears a line there,
/// and Ctrl+G the rest of a pasted text.
const DROP_LINE: &str = "\x03\x15\x07";

pub(super) fn has(app: &AppHandle, terminal: &str) -> bool {
    let Some(session) = crate::pty::session(&app.state::<PtyState>(), terminal) else {
        return false;
    };
    let says_so = session.command_marks.lock().unwrap().last_code().is_some();
    left_by(crate::agentexit::alive(terminal), says_so)
        && session.shell_at_prompt_now() == Some(true)
}

/// Whether the agent in `terminal` quit so lately that no window or phone knows yet.
/// Once they do, what's sent there is meant for the shell.
pub(super) fn just_got(app: &AppHandle, terminal: &str) -> bool {
    crate::agentexit::alive(terminal) == Some(false) && has(app, terminal)
}

/// Types `keys`, which are for the agent only.
pub(super) fn type_for_agent(app: &AppHandle, terminal: &str, keys: &str) -> Result<(), String> {
    if has(app, terminal) {
        return Err(EXITED.into());
    }
    crate::pty::remote_write(app, terminal, keys).map_err(|_| super::agent_screen::gone())
}

pub(super) fn drop_line(app: &AppHandle, terminal: &str) {
    let _ = crate::pty::remote_press(app, terminal, DROP_LINE);
}

/// Whether the terminal's front job can be the shell itself. An agent run in the
/// shell's place (`exec`) holds the terminal just as the shell would.
fn left_by(agent_alive: Option<bool>, shell_says_so: bool) -> bool {
    shell_says_so || agent_alive == Some(false)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_crashed_agent_leaves_its_tab_to_the_shell() {
        assert!(left_by(Some(false), true));
        assert!(left_by(Some(false), false), "a shell that marks nothing");
        assert!(left_by(None, true), "an agent nobody follows");
    }

    #[test]
    fn a_suspended_agent_leaves_it_too() {
        assert!(left_by(Some(true), true));
    }

    #[test]
    fn an_agent_run_in_the_shells_place_keeps_it() {
        assert!(!left_by(Some(true), false));
        assert!(!left_by(None, false));
    }
}
