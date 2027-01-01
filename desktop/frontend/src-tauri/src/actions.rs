// Action runners — port of desktop/actions.go (RunAction / RunActionBackground).
//
// One-shot (non-terminal) local actions run through the user's interactive login
// shell (`$SHELL -ilc`) in the action's cwd, so shell init (nvm, version
// managers, PATH tweaks) is loaded — matching the terminal and the service
// panes. A GUI launch otherwise inherits launchd's minimal PATH and would pick
// up the wrong toolchain. Remote actions keep `/bin/sh -c`: the ssh command line
// resolves its environment on the far side.
// RunAction streams combined stdout+stderr line-by-line via "action-output" and
// finishes with "action-done"; it returns immediately. RunActionBackground runs
// the same command synchronously, streaming lines via "action-bg-output" (keyed
// by run id) and returning a trimmed error tail on failure; each run registers
// under a caller-supplied run id so CancelActionBackground can reap its process
// tree mid-flight.
// stderr is merged into stdout via dup2(1,2) so lines interleave in write order,
// matching Go's single os.Pipe (Windows hands both handles one pipe instead).
use crate::agent_env::AgentEnv;
use crate::envhand::Place;
use crate::envsecret;
use crate::rt::AppHandle;
use crate::testreport::{Ran, Reader, TestReport};
use crate::{config, ports};
use serde::Serialize;
use std::collections::{BTreeMap, HashMap};
use std::io::{BufRead, Read};
use std::path::Path;
use std::process::{Child, Command, ExitStatus, Stdio};
use std::sync::{Mutex, OnceLock};
use tauri::Emitter;

pub const CANCELLED_ERR: &str = "cancelled";

/// Max retained output per background run (head-trimmed when exceeded). Enough for
/// a phone to scroll a meaningful tail without letting a chatty run grow unbounded.
const BG_OUTPUT_CAP: usize = 256 * 1024;
/// How long a finished run stays queryable so a polling client (the phone) can read
/// its final status before it's reaped.
const BG_DONE_TTL_SECS: i64 = 300;

struct BackgroundRun {
    pid: i32,
    cancelled: bool,
    // The following fields let a polling client (the mobile app) read a run it did
    // not start in-process: the desktop frontend only ever listens to the
    // `action-bg-output` event, but the phone has no event bus and must query.
    project: String,
    label: String,
    started_at: i64,
    output: String,
    running: bool,
    success: bool,
    error: String,
    tests: Option<TestReport>,
    cwd: String,
    done_at: i64,
}

static BACKGROUND_RUNS: OnceLock<Mutex<HashMap<String, BackgroundRun>>> = OnceLock::new();

fn background_runs() -> &'static Mutex<HashMap<String, BackgroundRun>> {
    BACKGROUND_RUNS.get_or_init(|| Mutex::new(HashMap::new()))
}

fn now_secs() -> i64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_secs() as i64)
        .unwrap_or(0)
}

/// Drop finished runs whose result has been queryable past the TTL, so the registry
/// doesn't grow across a long-lived session. Running entries are always kept.
fn reap_stale_runs(runs: &mut HashMap<String, BackgroundRun>) {
    let now = now_secs();
    runs.retain(|_, r| r.running || now - r.done_at < BG_DONE_TTL_SECS);
}

/// A background action started or ended in the project it names.
pub const BACKGROUND_RUNS_EVENT: &str = "background-runs-changed";

/// The project and label of each background action still running.
pub fn running_background() -> Vec<(String, String)> {
    let mut runs: Vec<(String, String)> = background_runs()
        .lock()
        .unwrap()
        .values()
        .filter(|r| r.running)
        .map(|r| (r.project.clone(), r.label.clone()))
        .collect();
    runs.sort();
    runs
}

/// Append a streamed line to a run's retained buffer, head-trimming on a char
/// boundary once it exceeds the cap.
fn append_run_output(run_id: &str, line: &str) {
    let mut runs = background_runs().lock().unwrap();
    let Some(r) = runs.get_mut(run_id) else {
        return;
    };
    r.output.push_str(line);
    r.output.push('\n');
    if r.output.len() > BG_OUTPUT_CAP {
        let mut cut = r.output.len() - (BG_OUTPUT_CAP - BG_OUTPUT_CAP / 4);
        while cut < r.output.len() && !r.output.is_char_boundary(cut) {
            cut += 1;
        }
        r.output.drain(..cut);
    }
}

/// A snapshot of a background run for a polling (mobile) client.
#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct BgRunSnapshot {
    pub run_id: String,
    pub project: String,
    pub label: String,
    pub started_at: i64,
    pub text: String,
    pub running: bool,
    pub success: bool,
    pub error: String,
    pub tests: Option<TestReport>,
    /// The folder it ran in, which its tests' files are named from.
    pub cwd: String,
}

fn snapshot(run_id: &str, r: &BackgroundRun) -> BgRunSnapshot {
    BgRunSnapshot {
        run_id: run_id.to_string(),
        project: r.project.clone(),
        label: r.label.clone(),
        started_at: r.started_at,
        text: r.output.clone(),
        running: r.running,
        success: r.success,
        error: r.error.clone(),
        tests: r.tests.clone(),
        cwd: r.cwd.clone(),
    }
}

/// Read a background run's current output + status. Returns None once the run has
/// been reaped (or never existed).
pub fn background_run_output(run_id: &str) -> Option<BgRunSnapshot> {
    let mut runs = background_runs().lock().unwrap();
    reap_stale_runs(&mut runs);
    runs.get(run_id).map(|r| snapshot(run_id, r))
}

/// Every background run for a project — running ones plus recently finished ones
/// still within the TTL, newest first — so a reconnecting phone can re-attach.
pub fn list_background_runs(project: &str) -> Vec<BgRunSnapshot> {
    let mut runs = background_runs().lock().unwrap();
    reap_stale_runs(&mut runs);
    let mut out: Vec<BgRunSnapshot> = runs
        .iter()
        .filter(|(_, r)| r.project == project)
        .map(|(id, r)| snapshot(id, r))
        .collect();
    out.sort_by(|a, b| b.started_at.cmp(&a.started_at));
    out
}

// `run_id` names the run these belong to: they reach every window and every
// paired Mac, and each output modal shows only its own run.
#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub(crate) struct ActionOutput {
    #[serde(skip_serializing_if = "String::is_empty")]
    pub(crate) run_id: String,
    pub(crate) line: String,
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub(crate) struct ActionDone {
    #[serde(skip_serializing_if = "String::is_empty")]
    pub(crate) run_id: String,
    pub(crate) success: bool,
    #[serde(skip_serializing_if = "String::is_empty")]
    pub(crate) error: String,
    /// What the run's tests came to, when it ran some.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(crate) tests: Option<TestReport>,
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
struct ActionBgOutput {
    run_id: String,
    line: String,
}

pub(crate) struct ActionPlan {
    pub(crate) cmd_str: String,
    /// The command as it is saved, with this run's answers in it.
    pub(crate) typed: String,
    /// What runs in its place: the same, for only the tests that failed.
    pub(crate) failed_only: Option<String>,
    pub(crate) cwd: String,
    pub(crate) ports: Vec<i64>,
    /// Run the command through the user's interactive login shell (local actions),
    /// vs. plain `/bin/sh -c` (remote actions, where cmd_str is an ssh line).
    pub(crate) login_shell: bool,
    /// The accounts a local action runs as (none for remote). An explicit
    /// CLAUDE_CONFIG_DIR or CODEX_HOME in the action's own env is inlined into
    /// cmd_str and still wins over this process env.
    pub(crate) accounts: AgentEnv,
    /// Ran after the action's process exits (e.g. push a sync-mode mirror).
    pub(crate) on_exit: Option<Box<dyn FnOnce() + Send>>,
    /// cmd_str is an ssh line: the command's shell runs on the project's host.
    pub(crate) on_host: bool,
}

impl ActionPlan {
    /// Whether the run's shell is interactive with no terminal to run jobs on,
    /// which bash says ahead of the action's own output: the login shell for a
    /// local action, the host's for an ssh line.
    pub(crate) fn shell_has_no_terminal(&self) -> bool {
        self.on_host || self.login_shell
    }

    /// What the run printed of its tests, for the card shown once it ends.
    pub(crate) fn tests(&self, output: Reader) -> Option<TestReport> {
        output.report(&Ran {
            cmd: &self.typed,
            rerun: self.failed_only.as_deref(),
            folder: &self.cwd,
        })
    }

    /// A line run on an SSH project's host. The ssh client starts in a local
    /// folder that exists: such a project has no local root.
    pub(crate) fn remote(
        ssh: &config::SshSettings,
        root: &str,
        cwd: &str,
        env: &BTreeMap<String, String>,
        cmd: &str,
        ports: Vec<i64>,
    ) -> Self {
        Self {
            cmd_str: config::ssh_command_line(ssh, cwd, env, cmd),
            typed: cmd.to_string(),
            failed_only: None,
            cwd: config::remote_local_spawn_dir(root),
            ports,
            login_shell: false,
            accounts: AgentEnv::default(),
            on_exit: None,
            on_host: true,
        }
    }
}

/// Substitute {{key}} inputs into the resolved action. `cmd` is a shell
/// context, so each answer is quoted for where its token sits (see
/// cmd_inputs). `cwd` and `env` values are not shell text — they substitute
/// verbatim. (The saved `prompt` substitutes frontend-side in
/// useProjectActions.)
fn substitute_inputs(a: &mut config::ActionResolved, input_values: &HashMap<String, String>) {
    a.cmd = crate::cmd_inputs::substitute_cmd(&a.cmd, input_values);
    for (k, v) in input_values {
        a.cwd = a.cwd.replace(&format!("{{{{{k}}}}}"), v);
        for val in a.env.values_mut() {
            *val = val.replace(&format!("{{{{{k}}}}}"), v);
        }
    }
}

/// resolveActionCommand: resolve the action, substitute {{key}} inputs, and build
/// the local script or the remote ssh command line.
/// `switching` is false for scheduled jobs: they run on the project's fixed
/// account and never move between accounts.
/// `failed_only` is the action's command with a test tool's filter after it, as
/// the run before gave it.
fn resolve_action_command(
    app: &AppHandle,
    project: &str,
    action: &str,
    input_values: &HashMap<String, String>,
    switching: bool,
    failed_only: Option<String>,
) -> Result<ActionPlan, String> {
    let mut a = config::resolve_action_full(project, action)
        .ok_or_else(|| format!("action {action:?} not found in project {project:?}"))?;
    if a.kind == config::popup::APP_KIND {
        return Err(format!(
            "{action:?} opens a mini app in lpm and has no command to run."
        ));
    }
    substitute_inputs(&mut a, input_values);
    let typed = a.cmd.clone();
    if let Some(only) = &failed_only {
        if !only.starts_with(typed.trim()) {
            return Err(format!("{action:?} has changed since. Run it again first."));
        }
        a.cmd = only.clone();
    }

    let info = config::spawn_info(project)?;
    crate::project_folder::ensure(&info.root, info.is_remote)?;
    let on_host = info.is_remote && a.mode != "sync";
    let place = Place::of(&info.root, on_host.then_some(&info.ssh));
    let (env, cmd) = envsecret::for_shell(action, &a.env, &a.cmd, place, envsecret::Read::Now)?;
    if info.is_remote {
        if a.mode == "sync" {
            // Pull the remote into the local cache, run the action there, push
            // back on exit. The watcher keeps mirroring edits in the meantime.
            let local = crate::sshsync::ensure_project_sync(app, project, &info.ssh)?;
            let sub = a.cwd.trim_start_matches('/'); // action cwd is project-relative
            let cwd = if sub.is_empty() {
                local
            } else {
                std::path::Path::new(&local)
                    .join(sub)
                    .to_string_lossy()
                    .into_owned()
            };
            let app2 = app.clone();
            let project2 = project.to_string();
            return Ok(ActionPlan {
                cmd_str: config::build_local_script(&env, &cmd),
                typed,
                failed_only,
                cwd,
                ports: a.ports,
                login_shell: false,
                accounts: AgentEnv::default(),
                on_exit: Some(Box::new(move || {
                    crate::sshsync::push_after_action(&app2, &project2)
                })),
                on_host: false,
            });
        }
        Ok(ActionPlan {
            typed,
            failed_only,
            ..ActionPlan::remote(&info.ssh, &info.root, &a.cwd, &env, &cmd, a.ports)
        })
    } else {
        Ok(ActionPlan {
            cmd_str: config::build_local_script(&env, &cmd),
            typed,
            failed_only,
            cwd: config::resolve_cwd(&info.root, &a.cwd),
            ports: a.ports,
            login_shell: true,
            accounts: AgentEnv::new(
                crate::claude_pool::spawn_env(project, None, switching).env,
                project,
                None,
            ),
            on_exit: None,
            on_host: false,
        })
    }
}

/// Route the child's stderr into its stdout pipe (Go points both at one writer).
#[cfg(unix)]
fn merge_stderr_into_stdout(cmd: &mut Command) {
    use std::os::unix::process::CommandExt;
    unsafe {
        cmd.pre_exec(|| {
            if libc::dup2(1, 2) == -1 {
                return Err(std::io::Error::last_os_error());
            }
            Ok(())
        });
    }
}

/// Spawn with stderr merged into stdout, returning the child and the combined
/// stream. Consumes the command: on Windows it holds the pipe's write end,
/// and the reader only sees EOF once every copy of that is gone.
pub(crate) fn spawn_merged(mut cmd: Command) -> Result<(Child, Box<dyn Read + Send>), String> {
    #[cfg(unix)]
    {
        cmd.stdout(Stdio::piped());
        merge_stderr_into_stdout(&mut cmd);
        let mut child = cmd.spawn().map_err(|e| e.to_string())?;
        let stdout = child
            .stdout
            .take()
            .ok_or("failed to capture action output")?;
        Ok((child, Box::new(stdout)))
    }
    #[cfg(windows)]
    {
        let (reader, writer) = std::io::pipe().map_err(|e| e.to_string())?;
        let stderr = writer.try_clone().map_err(|e| e.to_string())?;
        cmd.stdout(writer).stderr(stderr);
        let child = cmd.spawn().map_err(|e| e.to_string())?;
        drop(cmd);
        Ok((child, Box::new(reader)))
    }
}

const SSH_NO_TERMINAL: &str =
    "Pseudo-terminal will not be allocated because stdin is not a terminal.";

/// The lines a run prints. A shell with no terminal (`shell_has_no_terminal`)
/// says so before the action's own output starts, and ssh that it had none to
/// pass on; those notices are dropped.
pub(crate) fn output_lines(
    stdout: Box<dyn Read + Send>,
    no_terminal: bool,
) -> impl Iterator<Item = std::io::Result<String>> {
    let notice = |line: &str| {
        let line = line.trim_end();
        line == SSH_NO_TERMINAL || crate::shellpath::is_job_control_notice(line)
    };
    let mut leading = no_terminal;
    std::io::BufReader::new(stdout).lines().filter(move |line| {
        leading = leading && matches!(line, Ok(l) if notice(l));
        !leading
    })
}

/// Build the child process for an action. Local actions run through the user's
/// interactive login shell so shell init (nvm, version managers, PATH) is loaded;
/// the cwd is set with an explicit `cd` so the user's rc can't redirect it.
/// Remote actions keep `/bin/sh -c` — cmd_str is an ssh line that resolves its
/// environment on the far side.
pub(crate) fn action_command(plan: &ActionPlan) -> Command {
    let mut cmd = if plan.login_shell {
        crate::shellpath::login_line(Path::new(&plan.cwd), &plan.cmd_str)
    } else {
        crate::shellpath::sh_script(&plan.cmd_str)
    };
    cmd.current_dir(&plan.cwd);
    plan.accounts.apply(&mut cmd);
    cmd
}

/// Go ProcessState.String(): "exit status N" / "signal: N".
pub(crate) fn exit_status_string(s: Option<ExitStatus>) -> String {
    #[cfg(unix)]
    use std::os::unix::process::ExitStatusExt;
    match s {
        Some(st) if st.code().is_some() => format!("exit status {}", st.code().unwrap()),
        #[cfg(unix)]
        Some(st) if st.signal().is_some() => format!("signal: {}", st.signal().unwrap()),
        _ => "exit status 1".into(),
    }
}

#[tauri::command(async)]
pub fn run_action(
    app: AppHandle,
    project_name: String,
    action_name: String,
    input_values: HashMap<String, String>,
    run_id: Option<String>,
    failed_only: Option<String>,
) -> Result<(), String> {
    let run_id = run_id.unwrap_or_default();
    let mut plan = resolve_action_command(
        &app,
        &project_name,
        &action_name,
        &input_values,
        true,
        failed_only,
    )?;
    ports::format_action_port(&action_name, &plan.ports)?; // pre-check; no spawn on conflict
    let on_exit = plan.on_exit.take();

    let mut command = action_command(&plan);
    command.stdin(Stdio::null());
    // Its own session, as a background run's: Stop signals the whole tree.
    #[cfg(unix)]
    crate::osproc::detach(&mut command);
    let (mut child, stdout) = spawn_merged(command)?;
    crate::runcancel::track(&run_id, child.id() as i32);
    let no_terminal = plan.shell_has_no_terminal();

    let app2 = app.clone();
    std::thread::spawn(move || {
        // lines() drops the trailing '\n' and still yields a final newline-less
        // tail — matches Go bufio.Scanner default.
        let mut printed = Reader::default();
        for line in output_lines(stdout, no_terminal) {
            match line {
                Ok(line) => {
                    printed.line(&line);
                    let run_id = run_id.clone();
                    let _ = app2.emit("action-output", ActionOutput { run_id, line });
                }
                Err(_) => break,
            }
        }
        let status = child.wait().ok();
        let stopped = crate::runcancel::was_stopped(&run_id);
        let success = !stopped && status.map(|s| s.success()).unwrap_or(false);
        let error = if stopped {
            crate::command_run::STOPPED_ERR.to_string()
        } else if success {
            String::new()
        } else {
            exit_status_string(status)
        };
        let _ = app2.emit(
            "action-done",
            ActionDone {
                run_id,
                success,
                error,
                tests: plan.tests(printed).filter(|_| !stopped),
            },
        );
        if let Some(f) = on_exit {
            f(); // e.g. push the sync mirror back to the remote
        }
    });
    Ok(())
}

#[tauri::command(async)]
pub fn run_action_background(
    app: AppHandle,
    project_name: String,
    action_name: String,
    input_values: HashMap<String, String>,
    run_id: String,
) -> Result<(), String> {
    run_background(app, project_name, action_name, input_values, run_id, true)
}

/// A scheduled job's action run: same as `run_action_background`, on the
/// project's fixed account.
pub fn run_action_background_for_job(
    app: AppHandle,
    project_name: String,
    action_name: String,
    run_id: String,
) -> Result<(), String> {
    run_background(
        app,
        project_name,
        action_name,
        HashMap::new(),
        run_id,
        false,
    )
}

fn run_background(
    app: AppHandle,
    project_name: String,
    action_name: String,
    input_values: HashMap<String, String>,
    run_id: String,
    switching: bool,
) -> Result<(), String> {
    // Register up-front so a polling client (the phone) sees the run even if
    // resolve/spawn fails before any output is produced. The entry is retained
    // after completion — its terminal status is stamped in below and it's dropped
    // later by reap_stale_runs — so a final poll can read success/error.
    // A live entry under the same id is a caller bug: merging would interleave
    // two processes' output in one buffer and leave cancel with a single pid, so
    // refuse. A retained finished entry is stale — replace it like the pre-TTL
    // `.insert()` did, else the new run would inherit its terminal status.
    {
        let mut runs = background_runs().lock().unwrap();
        reap_stale_runs(&mut runs);
        if runs.get(&run_id).map(|r| r.running).unwrap_or(false) {
            return Err(format!("background run {run_id:?} is already running"));
        }
        runs.insert(
            run_id.clone(),
            BackgroundRun {
                pid: 0,
                cancelled: false,
                project: project_name.clone(),
                label: action_name.clone(),
                started_at: now_secs(),
                output: String::new(),
                running: true,
                success: false,
                error: String::new(),
                tests: None,
                cwd: String::new(),
                done_at: 0,
            },
        );
    }
    let _ = app.emit(BACKGROUND_RUNS_EVENT, &project_name);

    let result = run_action_background_inner(
        &app,
        &project_name,
        &action_name,
        &input_values,
        &run_id,
        switching,
    );
    crate::label_probes::refresh_project(&project_name);

    let mut runs = background_runs().lock().unwrap();
    if let Some(r) = runs.get_mut(&run_id) {
        r.running = false;
        r.done_at = now_secs();
        match &result {
            Ok(()) => {
                r.success = true;
                r.error.clear();
            }
            Err(e) => {
                r.success = false;
                r.error = e.clone();
            }
        }
    }
    drop(runs);
    let _ = app.emit(BACKGROUND_RUNS_EVENT, &project_name);
    crate::tell_when::action_ended(&app, &run_id);
    result
}

fn run_action_background_inner(
    app: &AppHandle,
    project_name: &str,
    action_name: &str,
    input_values: &HashMap<String, String>,
    run_id: &str,
    switching: bool,
) -> Result<(), String> {
    let mut plan = resolve_action_command(
        app,
        project_name,
        action_name,
        input_values,
        switching,
        None,
    )?;
    ports::format_action_port(action_name, &plan.ports)?;
    let on_exit = plan.on_exit.take();

    let mut cmd = action_command(&plan);
    cmd.stdin(Stdio::null());
    // New session: own group so a cancel can signal the whole tree without
    // touching us, and — unlike process_group(0) — no controlling terminal.
    // With one (app launched from a terminal, e.g. `tauri dev`) the interactive
    // login shell sees its group in the background and self-stops with SIGTTIN
    // before running the command; it opens /dev/tty directly, so a null stdin
    // alone doesn't prevent that. Windows has neither: cancel walks the tree.
    #[cfg(unix)]
    crate::osproc::detach(&mut cmd);
    // The run is registered (pid 0) before resolve, so a cancel can land while we
    // are still here — honor it instead of launching a process the cancel's
    // `pid > 0` guard could no longer reach.
    if background_runs()
        .lock()
        .unwrap()
        .get(run_id)
        .map(|r| r.cancelled)
        .unwrap_or(false)
    {
        return Err(CANCELLED_ERR.into());
    }
    // stdout carries combined output
    let (mut child, stdout) = spawn_merged(cmd)?;
    // Publish the pid and, under the same lock, catch a cancel that slipped in
    // between the check above and the spawn — the canceller saw pid 0 and
    // couldn't kill, so it's on us to reap the tree now.
    let cancelled_during_spawn = {
        let mut runs = background_runs().lock().unwrap();
        match runs.get_mut(run_id) {
            Some(r) => {
                r.pid = child.id() as i32;
                r.cancelled
            }
            None => false,
        }
    };
    if cancelled_during_spawn {
        crate::runcancel::end(child.id() as i32);
    }

    // Stream lines so the run toast can preview output live and the phone poll can
    // read the accumulated buffer; keep a bounded tail for the failure message.
    let mut tail: Vec<u8> = Vec::new();
    let mut printed = Reader::default();
    for line in output_lines(stdout, plan.shell_has_no_terminal()) {
        let Ok(l) = line else { break };
        printed.line(&l);
        tail.extend_from_slice(l.as_bytes());
        tail.push(b'\n');
        if tail.len() > 4096 {
            let cut = tail.len() - 2048;
            tail.drain(..cut);
        }
        append_run_output(run_id, &l);
        let _ = app.emit(
            "action-bg-output",
            ActionBgOutput {
                run_id: run_id.to_string(),
                line: l,
            },
        );
    }
    let status = child.wait();
    let tests = plan.tests(printed);
    let cancelled = match background_runs().lock().unwrap().get_mut(run_id) {
        Some(run) => {
            run.tests = tests.filter(|_| !run.cancelled);
            run.cwd = plan.cwd.clone();
            run.cancelled
        }
        None => false,
    };
    let status = status.map_err(|e| e.to_string())?;
    if let Some(f) = on_exit {
        f(); // push the sync mirror regardless of exit status (matches Go)
    }
    if cancelled {
        return Err(CANCELLED_ERR.into());
    }
    if !status.success() {
        let run_err = exit_status_string(Some(status));
        let tail = config::trim_tail(&tail, 500);
        return Err(if tail.is_empty() {
            run_err
        } else {
            format!("{run_err}: {tail}")
        });
    }
    Ok(())
}

#[tauri::command(async)]
pub fn cancel_action_background(run_id: String) -> Result<(), String> {
    let pid = {
        let mut runs = background_runs().lock().unwrap();
        match runs.get_mut(&run_id) {
            Some(run) if run.running => {
                run.cancelled = true;
                run.pid
            }
            _ => return Ok(()), // unknown or already finished
        }
    };
    if pid > 0 {
        crate::runcancel::end(pid);
    }
    Ok(())
}

#[cfg(test)]
mod command_tests {
    use super::*;

    fn plan(cwd: &str, login_shell: bool) -> ActionPlan {
        ActionPlan {
            cmd_str: "make 'a b'".into(),
            typed: "make 'a b'".into(),
            failed_only: None,
            cwd: cwd.into(),
            ports: Vec::new(),
            login_shell,
            accounts: AgentEnv::default(),
            on_exit: None,
            on_host: false,
        }
    }

    #[cfg(unix)]
    #[test]
    fn a_local_action_cds_into_its_cwd_through_the_login_shell() {
        let cmd = action_command(&plan("/srv/my app", true));
        assert_eq!(cmd.get_program(), crate::sys::login_shell().as_str());
        let args: Vec<_> = cmd.get_args().collect();
        assert_eq!(args, ["-ilc", "cd '/srv/my app' && make 'a b'"]);
        assert_eq!(cmd.get_current_dir(), Some(Path::new("/srv/my app")));
    }

    #[cfg(unix)]
    #[test]
    fn a_remote_action_line_runs_under_sh() {
        let cmd = action_command(&plan("/srv/app", false));
        assert_eq!(cmd.get_program(), "/bin/sh");
        let args: Vec<_> = cmd.get_args().collect();
        assert_eq!(args, ["-c", "make 'a b'"]);
    }

    #[test]
    fn a_remote_action_starts_ssh_in_a_folder_that_exists() {
        let ssh = config::SshSettings {
            host: "devbox".into(),
            dir: "~/app".into(),
            ..Default::default()
        };
        let plan = ActionPlan::remote(&ssh, "", "", &BTreeMap::new(), "ls", vec![4000]);
        assert!(Path::new(&plan.cwd).is_dir(), "{:?}", plan.cwd);
        assert!(!plan.login_shell);
        assert!(plan.shell_has_no_terminal());
        assert_eq!(plan.ports, [4000]);
        assert!(plan.cmd_str.starts_with("ssh "), "{}", plan.cmd_str);
    }

    #[cfg(windows)]
    #[test]
    fn a_local_action_cds_into_the_msys_spelling_of_its_cwd() {
        let cmd = action_command(&plan(r"C:\work\my app", true));
        let script = cmd
            .get_envs()
            .find(|(k, _)| *k == "LPM_SHELL_SCRIPT")
            .and_then(|(_, v)| v)
            .map(|v| v.to_string_lossy().into_owned());
        assert_eq!(script.as_deref(), Some("cd '/c/work/my app' && make 'a b'"));
        assert_eq!(cmd.get_current_dir(), Some(Path::new(r"C:\work\my app")));
    }

    #[test]
    fn merged_output_carries_both_streams_to_eof() {
        let (mut child, out) =
            spawn_merged(crate::shellpath::sh_script("echo out; echo err 1>&2")).unwrap();
        let mut text = String::new();
        std::io::BufReader::new(out)
            .read_to_string(&mut text)
            .unwrap();
        child.wait().unwrap();
        assert_eq!(text, "out\nerr\n");
    }

    #[test]
    fn a_shell_with_no_terminal_keeps_its_notices_out_of_the_output() {
        let out = "Pseudo-terminal will not be allocated because stdin is not a terminal.\r\n\
                   bash: cannot set terminal process group (-1): Inappropriate ioctl for device\n\
                   bash: no job control in this shell\n\
                   hello\n\
                   bash: no job control in this shell\n";
        let lines = |no_terminal| {
            output_lines(
                Box::new(std::io::Cursor::new(out.as_bytes().to_vec())),
                no_terminal,
            )
            .map(Result::unwrap)
            .collect::<Vec<_>>()
        };
        let all: Vec<String> = out.lines().map(String::from).collect();
        assert_eq!(lines(false), all);
        assert_eq!(lines(true), &all[3..]);
    }

    #[test]
    fn a_login_shell_and_a_hosts_shell_run_with_no_terminal() {
        assert!(plan("/srv/app", true).shell_has_no_terminal());
        assert!(!plan("/srv/app", false).shell_has_no_terminal());
    }
}

#[cfg(test)]
mod input_substitution_tests {
    use super::*;

    fn action(cmd: &str, cwd: &str, env: &[(&str, &str)]) -> config::ActionResolved {
        config::ActionResolved {
            cmd: cmd.into(),
            cwd: cwd.into(),
            ports: Vec::new(),
            env: env
                .iter()
                .map(|(k, v)| (k.to_string(), v.to_string()))
                .collect(),
            mode: String::new(),
            kind: String::new(),
        }
    }

    fn values(pairs: &[(&str, &str)]) -> HashMap<String, String> {
        pairs
            .iter()
            .map(|(k, v)| (k.to_string(), v.to_string()))
            .collect()
    }

    #[test]
    fn safe_values_substitute_verbatim() {
        let mut a = action("./deploy.sh --env {{env}}", "", &[]);
        substitute_inputs(&mut a, &values(&[("env", "staging")]));
        assert_eq!(a.cmd, "./deploy.sh --env staging");
    }

    #[test]
    fn a_space_stays_one_argument() {
        let mut a = action("git tag {{tag}}", "", &[]);
        substitute_inputs(&mut a, &values(&[("tag", "v1 final")]));
        assert_eq!(a.cmd, "git tag 'v1 final'");
    }

    #[test]
    fn shell_metacharacters_stay_data() {
        let mut a = action("echo {{msg}}", "", &[]);
        substitute_inputs(&mut a, &values(&[("msg", "hi; rm -rf /")]));
        assert_eq!(a.cmd, "echo 'hi; rm -rf /'");
    }

    #[test]
    fn embedded_quotes_are_escaped() {
        let mut a = action("echo {{msg}}", "", &[]);
        substitute_inputs(&mut a, &values(&[("msg", "it's")]));
        assert_eq!(a.cmd, "echo 'it'\\''s'");
    }

    #[test]
    fn empty_value_becomes_an_explicit_empty_argument() {
        let mut a = action("run {{flag}}", "", &[]);
        substitute_inputs(&mut a, &values(&[("flag", "")]));
        assert_eq!(a.cmd, "run ''");
    }

    #[test]
    fn raw_modifier_splices_verbatim() {
        let mut a = action("sh -c {{frag|raw}}", "", &[]);
        substitute_inputs(&mut a, &values(&[("frag", "a | b")]));
        assert_eq!(a.cmd, "sh -c a | b");
    }

    #[test]
    fn cwd_and_env_substitute_without_quoting() {
        let mut a = action("make", "packages/{{pkg}}", &[("TARGET", "{{pkg}} build")]);
        substitute_inputs(&mut a, &values(&[("pkg", "web app")]));
        assert_eq!(a.cwd, "packages/web app");
        assert_eq!(a.env["TARGET"], "web app build");
    }
}
