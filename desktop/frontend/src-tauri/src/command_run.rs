// A command printed in a terminal — an agent's "run `npm install`" — run in its
// project's folder from the terminal's Run button. It streams like a quick
// action ("action-output", then "action-done") so the same result card shows
// it, and stop it (runcancel.rs).
use crate::actions::{self, ActionDone, ActionOutput, ActionPlan};
use crate::agent_env::AgentEnv;
use crate::config;
use crate::rt::AppHandle;
use crate::testreport::Reader;
use std::collections::BTreeMap;
use std::process::Stdio;
use tauri::Emitter;

pub const STOPPED_ERR: &str = "stopped";

fn command_plan(
    project_name: &str,
    typed: &str,
    failed_only: Option<String>,
) -> Result<ActionPlan, String> {
    let cmd = failed_only.as_deref().unwrap_or(typed);
    let info = config::spawn_info(project_name)?;
    crate::project_folder::ensure(&info.root, info.is_remote)?;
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
    crate::runcancel::track(&run_id, child.id() as i32);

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
        let stopped = crate::runcancel::was_stopped(&run_id);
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

/// Stops a run from its card: a command's, or a quick action's. `project_name`
/// routes the call to the computer the run is on.
#[tauri::command]
pub fn stop_command(project_name: String, run_id: String) -> Result<(), String> {
    let _ = project_name;
    crate::runcancel::stop(&run_id);
    Ok(())
}
