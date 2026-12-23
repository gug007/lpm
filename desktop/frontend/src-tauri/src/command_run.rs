// A command printed in a terminal — an agent's "run `npm install`" — run in its
// project's folder from the terminal's Run button. It streams like a quick
// action ("action-output", then "action-done") so the same result card shows
// it. Each run keeps its pid under its run id so the card can stop it: a dev
// server started this way would otherwise run on with nothing showing it.
use crate::actions::{self, ActionDone, ActionOutput, ActionPlan};
use crate::agent_env::AgentEnv;
use crate::config;
use crate::rt::AppHandle;
use crate::testreport::Reader;
use std::collections::{BTreeMap, HashMap};
use std::process::Stdio;
use std::sync::{Mutex, OnceLock};
use tauri::Emitter;

pub const STOPPED_ERR: &str = "stopped";

fn running() -> &'static Mutex<HashMap<String, i32>> {
    static RUNS: OnceLock<Mutex<HashMap<String, i32>>> = OnceLock::new();
    RUNS.get_or_init(|| Mutex::new(HashMap::new()))
}

fn command_plan(
    project_name: &str,
    typed: &str,
    failed_only: Option<String>,
) -> Result<ActionPlan, String> {
    let cmd = failed_only.as_deref().unwrap_or(typed);
    let info = config::spawn_info(project_name)?;
    if info.is_remote {
        let plan = ActionPlan::remote(&info.ssh, &info.root, "", &BTreeMap::new(), cmd, Vec::new());
        return Ok(ActionPlan {
            typed: typed.to_string(),
            failed_only,
            ..plan
        });
    }
    Ok(ActionPlan {
        cmd_str: cmd.to_string(),
        typed: typed.to_string(),
        failed_only,
        cwd: info.root,
        ports: Vec::new(),
        login_shell: true,
        accounts: AgentEnv::new(
            crate::claude_pool::spawn_env(project_name, None, true).env,
            project_name,
            None,
        ),
        on_exit: None,
        on_host: false,
    })
}

#[tauri::command(async)]
pub fn run_command(
    app: AppHandle,
    project_name: String,
    cmd: String,
    run_id: String,
    failed_only: Option<String>,
) -> Result<(), String> {
    let cmd = cmd.trim();
    if cmd.is_empty() {
        return Err("nothing to run".into());
    }
    if run_id.is_empty() {
        return Err("a run needs an id".into());
    }
    let plan = command_plan(&project_name, cmd, failed_only)?;
    let mut command = actions::action_command(&plan);
    command.stdin(Stdio::null());
    // Its own session, as a background action's: stop signals the whole tree,
    // and a login shell launched from a terminal can't stop itself on SIGTTIN.
    #[cfg(unix)]
    crate::osproc::detach(&mut command);
    let (mut child, stdout) = actions::spawn_merged(command)?;
    running()
        .lock()
        .unwrap()
        .insert(run_id.clone(), child.id() as i32);

    let no_terminal = plan.shell_has_no_terminal();
    std::thread::spawn(move || {
        let mut printed = Reader::default();
        for line in actions::output_lines(stdout, no_terminal) {
            let Ok(line) = line else { break };
            printed.line(&line);
            let _ = app.emit(
                "action-output",
                ActionOutput {
                    run_id: run_id.clone(),
                    line,
                },
            );
        }
        let status = child.wait().ok();
        let stopped = running().lock().unwrap().remove(&run_id).is_none();
        let success = !stopped && status.map(|s| s.success()).unwrap_or(false);
        let error = if stopped {
            STOPPED_ERR.to_string()
        } else if success {
            String::new()
        } else {
            actions::exit_status_string(status)
        };
        let _ = app.emit(
            "action-done",
            ActionDone {
                run_id,
                success,
                error,
                tests: plan.tests(printed).filter(|_| !stopped),
            },
        );
    });
    Ok(())
}

/// `project_name` routes the call to the computer the run is on.
#[tauri::command]
pub fn stop_command(project_name: String, run_id: String) -> Result<(), String> {
    let _ = project_name;
    match running().lock().unwrap().remove(&run_id) {
        Some(pid) if pid > 0 => crate::runcancel::end(pid),
        _ => {}
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn stopping_an_unknown_run_is_a_no_op() {
        assert!(stop_command(String::new(), "missing".into()).is_ok());
    }

    #[test]
    fn a_stopped_run_leaves_the_registry() {
        running().lock().unwrap().insert("r1".into(), 0);
        stop_command(String::new(), "r1".into()).unwrap();
        assert!(!running().lock().unwrap().contains_key("r1"));
    }
}
