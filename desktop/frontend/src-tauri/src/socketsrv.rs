// Unix-socket status server — port of desktop/socket.go.
//
// Agents inside panes (via installed Claude/Codex hooks) and the `lpm` CLI
// connect to ~/.lpm/lpm.sock and send shell-quoted text commands:
//   ping
//   set_status <project> <key> <value> [--icon=X] [--color=X] [--priority=N] [--pid=N]
//               [--pane=X] [--reporter-pid=N] [--hold] [--prompt]
//               (--hold: only a hook ends this Waiting; --prompt: a submitted prompt)
//   clear_status <project> <key> [--live]   (--live: only a Running/Waiting entry)
//   list_status <project>
//   start_project <project> [--profile=X]
//   start_services <project> --services=a,b   (the project with just these)
//   check_start <project> [--profile=X | --services=a,b]   (startcheck/socket.rs)
//   port_conflicts <project> [--profile=X | --services=a,b]   (startcheck/socket.rs)
//   stop_project <project>
//   start_service <project> <service>
//   stop_service <project> <service>
//   restart_service <project> <service>
//   duplicate_project|duplicate_worktree <project> [--count=N] [--group=NAME]
//                     [--exclude-uncommitted=BOOL] [--reinstall-deps=BOOL]
//                     [--pull-latest=BOOL] [--run-action=X | --run-command=X]
//                     [--prompt=TEXT] [--issue=N]   (--issue: worktrees only)
//                     [--model=X] [--effort=X]   (launch_pick.rs)
//   remove_project <project> [--force=BOOL]
//               (--force: also a copy with work found nowhere else, copy_unsaved.rs)
//   remove_project_keep_branch <project> [--force=BOOL]
//               (a worktree's branch stays; a name of its own, as an older lpm
//               would skip an option it doesn't know and delete the branch)
//   run_task <project> [--action=X | --command=X] [--prompt=TEXT] [--report-tab]
//               [--model=X] [--effort=X]   (launch_pick.rs)
//               (--report-tab: wait for the tab it opens and reply with its id)
//   close_tab --request-hex=JSON   (tab_close.rs)
//   when_done --request-hex=JSON   (tab_when_done.rs)
//   reveal_terminal --request-hex=JSON (terminalreveal.rs)
//   send_prompt --request-hex=JSON (tabsend.rs)
//   todos --request-hex=JSON       (todos_socket.rs)
//   disk --request-hex=JSON        (disk/cli.rs; streams PROGRESS lines)
//   refresh_label <project> [action]
//   lpm_commands <kind> --payload-hex=JSON   (lpm_commands_cmds.rs)
//   set_resume <project> <pane_id> <session_id> [--provider=codex|claude|opencode] [--model=<id>] [--reporter-pid=N]
//   list_jobs <project>
//   run_job <project> <job_id>
// Any option may also arrive as `--<name>-hex=<hex of UTF-8>`: the option layer
// decodes it into option <name>, winning over a plain `--<name>`. This is the
// transport the CLI uses for free text (prompts, commands, status values) that
// shell_split quoting and the one-command-per-line framing cannot carry;
// set_status/clear_status accept `--key`/`--value` options for the same reason.
// Each line gets a single-line reply, EXCEPT the duplicate verbs, which stream
// zero or more `PROGRESS <done> <total> <copy-name>` lines and then a final JSON
// line (`{"ok":true,"names":[...]}` / `{"ok":false,"error":...}`) — cloning N
// copies can take minutes. set_status/clear_status mutate the StatusStore and
// emit "status-changed"; a Done/Waiting/Error transition also plays the
// configured native notification sound (sound.rs). The start/stop/service verbs
// delegate to `services::*` and duplicate/remove/run to `projects_crud::*` +
// `remote-run-task` (the app stays the single owner of run-state, port forwards,
// and UI events) and reply OK / ERROR: <msg>. std::thread (no tokio), matching
// the pty/session house style.
use crate::agentkind::AgentKind;
use crate::ipc::{UnixListener, UnixStream};
use crate::jobsocket::job_ref;
use crate::rt::AppHandle;
use crate::status::{now_millis, StatusEntry, StatusStore};
use crate::sys::MACHINE;
use std::collections::HashMap;
use std::io::{BufRead, BufReader, Write};
use std::sync::Arc;
use std::time::Duration;
use tauri::{Emitter, Manager};

/// Bind the socket and serve forever on a background thread. Failure is logged,
/// not fatal — the rest of the app still runs (badges just stay dark). When
/// `restricted`, only the status verbs are served (the socket a remote SSH host
/// reaches over `ssh -R`); every control verb is refused so a remote host can
/// never drive the Mac.
pub fn start(default_path: String, store: Arc<StatusStore>, app: AppHandle, restricted: bool) {
    ensure_socket_dir(&default_path);
    // Probe before stealing: `remove_file` can't tell a stale socket (unclean
    // exit) from a live one owned by another lpm instance. Only a definitive
    // PONG proves an owner is alive — the owner keeps it, and this instance
    // serves a path of its own beside it, which its terminals and SSH forwards
    // are pointed at (`serving`), so its agents still report to it. A probe that
    // connects but never answers (wedged peer) is treated as not-alive so a hung
    // socket can't stall startup; we proceed to steal it.
    let socket_path = if socket_is_live(&default_path) {
        let own = instance_path(&default_path);
        eprintln!("warning: another lpm instance owns {default_path}; this one serves {own}");
        own
    } else {
        default_path.clone()
    };
    let _ = std::fs::remove_file(&socket_path); // clear a stale socket from an unclean exit
    let listener = match UnixListener::bind(&socket_path) {
        Ok(l) => l,
        Err(e) => {
            eprintln!("warning: failed to start status socket server: {e}");
            return;
        }
    };
    if let Err(e) = crate::fsperm::set_mode(std::path::Path::new(&socket_path), 0o600) {
        eprintln!("warning: failed to set socket permissions: {e}");
        let _ = std::fs::remove_file(&socket_path);
        return;
    }
    bound().lock().unwrap().insert(default_path, socket_path);
    std::thread::spawn(move || {
        for conn in listener.incoming() {
            let Ok(stream) = conn else { continue };
            let (store, app) = (store.clone(), app.clone());
            std::thread::spawn(move || handle_client(stream, &store, &app, restricted));
        }
    });
}

/// Default socket path -> the path this instance actually serves for it.
fn bound() -> &'static std::sync::Mutex<HashMap<String, String>> {
    static BOUND: std::sync::OnceLock<std::sync::Mutex<HashMap<String, String>>> =
        std::sync::OnceLock::new();
    BOUND.get_or_init(Default::default)
}

/// A path of this process's own beside `default_path`, for when another
/// instance owns the default.
fn instance_path(default_path: &str) -> String {
    let path = std::path::Path::new(default_path);
    let stem = path.file_stem().and_then(|s| s.to_str()).unwrap_or("lpm");
    path.with_file_name(format!("{stem}-{}.sock", std::process::id()))
        .to_string_lossy()
        .into_owned()
}

/// The socket this instance serves in place of `default_path` — the path its
/// terminals and forwards must report to. The default itself until `start` ran.
pub fn serving(default_path: &str) -> String {
    bound()
        .lock()
        .unwrap()
        .get(default_path)
        .cloned()
        .unwrap_or_else(|| default_path.to_string())
}

/// Remove the sockets this instance bound, and only those: the default path
/// may belong to another instance that is still running.
pub fn release() {
    for path in bound().lock().unwrap().values() {
        let _ = std::fs::remove_file(path);
    }
}

/// Make sure the directory the socket lives in exists before binding into it.
///
/// This runs before anything in the app has written to `~/.lpm`, so on the very
/// first launch of a fresh account the directory isn't there yet and `bind`
/// fails with ENOENT. The failure is only a warning, and nothing ever retries —
/// so that instance serves no control socket for its whole life: agents in panes
/// report no status, and the CLI on that machine answers "lpm app is not
/// running" while the app is plainly running. On a Linux host that also means it
/// can never be paired, because `lpm pair` reaches the app through this socket.
/// Every later launch works, which is exactly what made it invisible.
///
/// Failure is left to `bind` to report: it produces the message that names the
/// path, and this is the same directory the rest of the app creates anyway.
fn ensure_socket_dir(socket_path: &str) {
    if let Some(dir) = std::path::Path::new(socket_path).parent() {
        let _ = std::fs::create_dir_all(dir);
    }
}

/// Probe an existing socket path: connect, send `ping\n`, read one line, and
/// return `true` only on an exact `PONG` reply within a short timeout. A missing
/// file, connection refusal (stale socket / dead peer), or a read that times out
/// without a clean PONG all return `false`, so only a definitively-alive owner
/// blocks us from binding.
fn socket_is_live(path: &str) -> bool {
    let timeout = Duration::from_millis(400);
    let Ok(mut stream) = UnixStream::connect(path) else {
        return false;
    };
    let _ = stream.set_read_timeout(Some(timeout));
    let _ = stream.set_write_timeout(Some(timeout));
    if stream.write_all(b"ping\n").is_err() {
        return false;
    }
    let mut reply = String::new();
    if BufReader::new(stream).read_line(&mut reply).is_err() {
        return false;
    }
    reply.trim_end() == "PONG"
}

/// Verbs a remote host is allowed to send on the restricted socket: status and
/// session-id reporting only, never project control. refresh_label only reruns
/// label commands the project's own config declares. set_resume is safe here
/// because parse_resume_args rejects any session id that isn't a plain token —
/// the id ends up inside a command typed into a terminal, so a hostile host
/// must not be able to smuggle shell text through it.
fn remote_allowed(command: &str) -> bool {
    matches!(
        command,
        "ping"
            | "set_status"
            | "clear_status"
            | "list_status"
            | "set_resume"
            | "agent_child"
            | "refresh_label"
    )
}

/// Messages an SSH host kept while the forward was down (fwdspool.rs), taken as
/// if they had just come through it.
pub(crate) fn replay_remote(app: &AppHandle, frames: &str) {
    let store = app.state::<std::sync::Arc<StatusStore>>();
    for line in frames.lines().filter(|line| !line.is_empty()) {
        let verb = shell_split(line)
            .into_iter()
            .next()
            .unwrap_or_default()
            .to_lowercase();
        if remote_allowed(&verb) {
            process_command(line, &store, app);
        }
    }
}

fn handle_client(stream: UnixStream, store: &StatusStore, app: &AppHandle, restricted: bool) {
    let _ = stream.set_read_timeout(Some(Duration::from_secs(30)));
    let peer = crate::ipc::peer_pid(&stream);
    let Ok(mut writer) = stream.try_clone() else {
        return;
    };
    let mut lines = BufReader::new(stream).lines();
    while let Some(Ok(line)) = lines.next() {
        if line.is_empty() {
            continue;
        }
        // Duplicate commands stream their own PROGRESS lines + final JSON; every
        // other verb maps one request line to exactly one reply line.
        let parts = shell_split(&line);
        let first = parts.first().map(|s| s.to_lowercase()).unwrap_or_default();
        let args = parts.get(1..).unwrap_or_default();
        let write_result = if restricted && !remote_allowed(&first) {
            writeln!(writer, "ERROR: not allowed on remote socket")
        } else if crate::runguard::refused_line(&first, args) && crate::runguard::from_run(peer) {
            writeln!(writer, "{}", crate::runguard::refusal(&first))
        } else if first == "list_status" && !restricted {
            writeln!(writer, "{}", cmd_named_status(args, store, app))
        } else if first == "duplicate_project" || first == "duplicate_worktree" {
            cmd_duplicate_project(&line, app, &mut writer, first == "duplicate_worktree")
        } else if first == "update_install" {
            crate::updatesocket::cmd_update_install(args, app, &mut writer)
        } else if first == "agent_cp" {
            crate::agentcp::cmd_agent_cp(args, app, peer, &mut writer)
        } else if first == "agent_exec" || first == "agent_exec_code" {
            let with_code = first == "agent_exec_code";
            crate::agentexec::cmd_agent_exec(args, app, peer, with_code, &mut writer)
        } else if first == "agent_exec_any" {
            crate::agentany::cmd_agent_exec_any(args, app, peer, &mut lines, &mut writer)
        } else if first == "agent_generate" {
            crate::generate::cmd_agent_generate(args, app, peer, &mut writer)
        } else if first == "agent_signin" {
            crate::signin::cmd_agent_signin(args, app, peer, &mut writer)
        } else if first == "disk" {
            crate::disk::cli::cmd_disk(args, app, &mut writer)
        } else if first == "agent_hint" {
            // An automation's run has no one to allow its commands elsewhere.
            if let Some(hint) = args
                .first()
                .filter(|_| !crate::runguard::from_run(peer))
                .and_then(|project| crate::worksharing::hint(app, project))
            {
                let _ = writeln!(writer, "{hint}");
            }
            // The hook reads until the connection ends.
            break;
        } else {
            let starting = crate::runguard_starts::before(&first, args, peer);
            let reply = process_command(&line, store, app);
            if let Some(starting) = starting {
                starting.after();
            }
            writeln!(writer, "{reply}")
        };
        if write_result.is_err() {
            break;
        }
    }
}

fn process_command(line: &str, store: &StatusStore, app: &AppHandle) -> String {
    let parts = shell_split(line);
    if parts.is_empty() {
        return "ERROR: empty command".into();
    }
    let command = parts[0].to_lowercase();
    let rehomed = rehomed(
        &command,
        &parts[1..],
        |pane| store.current_pane(pane),
        |pane| crate::pty::project_of(&app.state::<crate::pty::PtyState>(), pane),
    );
    let args = rehomed.as_deref().unwrap_or(&parts[1..]);
    match command.as_str() {
        "ping" => "PONG".into(),
        "window_ready" => {
            serde_json::json!({ "ready": crate::windowready::ready(app) }).to_string()
        }
        "set_status" => cmd_set_status(args, store, app),
        "clear_status" => cmd_clear_status(args, store, app),
        "agent_child" => cmd_agent_child(args, app),
        "list_status" => cmd_list_status(args, store),
        "start_project" => cmd_start_project(args, app),
        "start_services" => cmd_start_services(args, app),
        "check_start" => crate::startcheck::socket::cmd_check_start(args, app),
        "port_conflicts" => crate::startcheck::socket::cmd_port_conflicts(args, app),
        "stop_project" => cmd_stop_project(args, app),
        "start_service" => cmd_set_service(args, app, true),
        "stop_service" => cmd_set_service(args, app, false),
        "restart_service" => cmd_restart_service(args, app),
        "config_get" => cmd_config_get(args),
        "config_apply" => cmd_config_apply(args, app),
        "set_auto_pull" => cmd_set_auto_pull(args, app),
        "refresh_label" => crate::label_probes::cmd_refresh_label(args),
        "remove_project" => cmd_remove_project(args, app, false),
        "remove_project_keep_branch" => cmd_remove_project(args, app, true),
        "archive_project" => crate::project_archive::cmd_set_archived(args, app, true),
        "unarchive_project" => crate::project_archive::cmd_set_archived(args, app, false),
        "run_task" => cmd_run_task(args, app),
        "close_tab" => crate::tab_close::cmd_close_tab(args, store, app),
        "when_done" => crate::tab_when_done::cmd_when_done(args, store, app),
        "lpm_commands" => crate::lpm_commands_cmds::cmd_lpm_commands(args, app),
        "todos" => crate::todos_socket::cmd_todos(args, app),
        "set_resume" => cmd_set_resume(args, store, app),
        "agent_limits" => cmd_agent_limits(args, app),
        "list_jobs" => cmd_list_jobs(args),
        "list_all_jobs" => cmd_list_all_jobs(),
        "run_job" => cmd_run_job(args, app),
        "stop_job" => cmd_stop_job(args, app),
        "take_over_job" => cmd_take_over_job(args, app),
        "continue_job" => crate::jobsocket::cmd_continue_job(args, app),
        "rename_project" => crate::projectmarks::cmd_rename_project(args, app),
        "set_project_about" => crate::projectmarks::cmd_set_project_about(args, app),
        "set_project_status" => crate::projectmarks::cmd_set_project_status(args, app),
        "set_job_enabled" => cmd_set_job_enabled(args, app),
        "job_history" => cmd_job_history(args),
        "job_live_output" => cmd_job_live_output(args),
        "send_job_followup" => cmd_send_job_followup(args, app),
        "job_ask" => crate::jobs::ask::cmd_job_ask(args, app),
        "job_ask_keyed" => crate::jobs::ask::cmd_job_ask_keyed(args, app),
        "job_ask_wait" => crate::jobs::ask::cmd_job_ask_wait(args),
        "answer_job_question" => crate::jobs::ask::cmd_answer_job_question(args, app),
        "dismiss_job_question" => crate::jobs::ask::cmd_dismiss_job_question(args, app),
        "job_body" => crate::jobsocket::cmd_job_body(args),
        "save_job" => crate::jobsocket::cmd_save_job(args, app),
        "delete_job" => crate::jobsocket::cmd_delete_job(args, app),
        "delete_job_history" => crate::jobsocket::cmd_delete_job_history(args, app),
        "mark_job_seen" => crate::jobsocket::cmd_mark_job_seen(args, app),
        "mark_all_jobs_seen" => crate::jobsocket::cmd_mark_all_jobs_seen(app),
        "skip_job_run" => crate::jobsocket::cmd_skip_job_run(args, app),
        "unskip_job_run" => crate::jobsocket::cmd_unskip_job_run(args, app),
        "pause_jobs" => crate::jobsocket::cmd_pause_jobs(args, app),
        "resume_jobs" => crate::jobsocket::cmd_resume_jobs(app),
        "test_job_check" => crate::jobsocket::cmd_test_job_check(args),
        "job_mail_preview" => crate::jobsocket::cmd_job_mail_preview(args, app),
        "open_job" => crate::jobopen::cmd_open_job(args, app),
        "reveal_terminal" => crate::terminalreveal::cmd_reveal_terminal(args, store, app),
        "send_prompt" => crate::tabsend::cmd_send_prompt(args, store, app),
        "peer_pair" => cmd_peer_pair(args, app),
        "peer_state" => cmd_peer_state(app),
        "list_ports" => crate::portsall::cmd_list_ports(args, app),
        "agent_files_log" => crate::agentcp::cmd_agent_files_log(args),
        "agent_browser" => crate::agentbrowser::cmd_agent_browser(args),
        "generate_models" => crate::generate::cmd_generate_models(),
        "keep_awake" => crate::keepawake_cmds::cmd_keep_awake(args),
        "remote_pair" => cmd_remote_pair(args, app),
        "remote_state" => cmd_remote_state(app),
        "remote_revoke" => cmd_remote_revoke(args, app),
        "update_check" => crate::updatesocket::cmd_update_check(),
        "update_cancel" => crate::updatesocket::cmd_update_cancel(app),
        "services_build" => crate::updatesocket::cmd_services_build(),
        "restart_services" => crate::updatesocket::cmd_restart_services(app),
        _ => "ERROR: unknown command".into(),
    }
}

/// `OK` on success, `ERROR: <msg>` otherwise. Shared reply shape for the control
/// verbs so failures pass the underlying `services::*` text straight through.
pub(crate) fn reply(r: Result<(), String>) -> String {
    match r {
        Ok(()) => "OK".into(),
        Err(e) => format!("ERROR: {e}"),
    }
}

#[derive(serde::Deserialize)]
#[serde(rename_all = "camelCase")]
struct ConfigGetPayload {
    layer: String,
    #[serde(default)]
    project: String,
    #[serde(default)]
    template: String,
}

#[derive(serde::Deserialize)]
#[serde(rename_all = "camelCase")]
struct ConfigApplyPayload {
    layer: String,
    #[serde(default)]
    project: String,
    #[serde(default)]
    template: String,
    expected_revision: String,
    content: String,
}

pub(crate) fn decode_payload<T: serde::de::DeserializeOwned>(args: &[String]) -> Result<T, String> {
    let (_, options) = parse_options(args);
    // The generic hex layer already decoded --payload-hex into "payload"; a
    // leftover "payload-hex" key means the hex itself was malformed.
    let payload = match options.get("payload") {
        Some(payload) => payload,
        None if options.contains_key("payload-hex") => {
            return Err("invalid payload encoding".to_string())
        }
        None => return Err("missing --payload-hex".to_string()),
    };
    serde_json::from_str(payload).map_err(|e| format!("invalid payload: {e}"))
}

fn config_error(error: String) -> String {
    let code = if error.starts_with("revision conflict:") {
        "revision_conflict"
    } else if error.starts_with("invalid YAML:") {
        "invalid_yaml"
    } else {
        "config_error"
    };
    serde_json::json!({ "ok": false, "code": code, "error": error }).to_string()
}

fn cmd_config_get(args: &[String]) -> String {
    let payload = match decode_payload::<ConfigGetPayload>(args) {
        Ok(payload) => payload,
        Err(error) => return config_error(error),
    };
    match crate::config_cmds::config_snapshot(&payload.project, &payload.layer, &payload.template) {
        Ok(snapshot) => serde_json::json!({ "ok": true, "snapshot": snapshot }).to_string(),
        Err(error) => config_error(error),
    }
}

fn cmd_config_apply(args: &[String], app: &AppHandle) -> String {
    let payload = match decode_payload::<ConfigApplyPayload>(args) {
        Ok(payload) => payload,
        Err(error) => return config_error(error),
    };
    match crate::config_cmds::apply_config_candidate(
        app,
        &payload.project,
        &payload.layer,
        &payload.template,
        &payload.expected_revision,
        &payload.content,
    ) {
        Ok(snapshot) => serde_json::json!({ "ok": true, "snapshot": snapshot }).to_string(),
        Err(error) => config_error(error),
    }
}

/// `lpm auto-pull --set`: a project's own auto pull choice, written by the app
/// like the Git menu writes it.
fn cmd_set_auto_pull(args: &[String], app: &AppHandle) -> String {
    let (positional, _) = parse_options(args);
    let [project, value] = positional.as_slice() else {
        return "ERROR: usage: set_auto_pull <project> on|off|default".into();
    };
    let value = match value.as_str() {
        "on" => Some(true),
        "off" => Some(false),
        "default" => None,
        other => {
            return format!("ERROR: unknown auto pull value {other:?}: use on, off or default")
        }
    };
    reply(crate::gitautopull::set_auto_pull(
        app.clone(),
        project.clone(),
        value,
    ))
}

fn cmd_start_project(args: &[String], app: &AppHandle) -> String {
    let (positional, options) = parse_options(args);
    if positional.is_empty() {
        return "ERROR: usage: start_project <project> [--profile=X]".into();
    }
    let profile = options.get("profile").cloned().unwrap_or_default();
    reply(crate::portpolicy::start_project(
        app,
        &positional[0],
        &profile,
    ))
}

fn cmd_start_services(args: &[String], app: &AppHandle) -> String {
    let (positional, options) = parse_options(args);
    let services = crate::startcheck::socket::services_of(&options);
    match (positional.first(), services) {
        (Some(project), Some(services)) => {
            reply(crate::portpolicy::start_services(app, project, services))
        }
        _ => "ERROR: usage: start_services <project> --services=a,b".into(),
    }
}

fn cmd_stop_project(args: &[String], app: &AppHandle) -> String {
    let (positional, _) = parse_options(args);
    if positional.is_empty() {
        return "ERROR: usage: stop_project <project>".into();
    }
    let project = &positional[0];
    reply(crate::services::stop_project_internal(
        app,
        &app.state::<crate::services::ServiceState>(),
        project,
    ))
}

fn cmd_set_service(args: &[String], app: &AppHandle, on: bool) -> String {
    let (positional, _) = parse_options(args);
    if positional.len() < 2 {
        let verb = if on { "start_service" } else { "stop_service" };
        return format!("ERROR: usage: {verb} <project> <service>");
    }
    let (project, service) = (&positional[0], &positional[1]);
    if on {
        return reply(crate::portpolicy::start_service(app, project, service));
    }
    reply(crate::services::set_service_running(
        app,
        &app.state::<crate::services::ServiceState>(),
        project,
        service,
        false,
    ))
}

fn cmd_restart_service(args: &[String], app: &AppHandle) -> String {
    let (positional, _) = parse_options(args);
    if positional.len() < 2 {
        return "ERROR: usage: restart_service <project> <service>".into();
    }
    reply(crate::services::restart_service_by_name(
        app,
        &app.state::<crate::services::ServiceState>(),
        &positional[0],
        &positional[1],
    ))
}

/// Resolve a boolean socket option: an explicit `true`/`false` wins, anything
/// else (absent or unparseable) falls back to the persisted-settings default.
fn bool_opt(options: &HashMap<String, String>, key: &str, default: bool) -> bool {
    match options.get(key).map(String::as_str) {
        Some("true") => true,
        Some("false") => false,
        _ => default,
    }
}

/// Streaming duplicate: clone N copies one at a time (each a disk clone), write a
/// `PROGRESS <done> <total> <name>` line per copy, then a final JSON line.
/// Mirrors the `remote.rs` "duplicate" handler exactly (stop at first failure,
/// keep copies made, optional group + run-task relay). Returns the last write's
/// result so `handle_client` can drop a dead connection like the other verbs.
fn cmd_duplicate_project(
    line: &str,
    app: &AppHandle,
    w: &mut impl Write,
    worktree: bool,
) -> std::io::Result<()> {
    let parts = shell_split(line);
    let (positional, options) = parse_options(&parts[1..]);
    let Some(name) = positional.first().cloned() else {
        let command = if worktree {
            "duplicate_worktree"
        } else {
            "duplicate_project"
        };
        let error = format!("usage: {command} <project> [--count=N] ...");
        return writeln!(w, "{}", serde_json::json!({ "ok": false, "error": error }));
    };
    let count = options
        .get("count")
        .and_then(|c| c.parse::<u64>().ok())
        .unwrap_or(1)
        .clamp(1, 50) as u32;

    let settings = crate::config::load_settings();
    let sb = |k: &str, d: bool| {
        settings
            .get(k)
            .and_then(serde_json::Value::as_bool)
            .unwrap_or(d)
    };
    let exclude_uncommitted = bool_opt(
        &options,
        "exclude-uncommitted",
        sb("duplicateExcludeUncommitted", false),
    );
    let reinstall_deps = bool_opt(
        &options,
        "reinstall-deps",
        sb("duplicateReinstallDeps", false),
    );
    let pull_latest = bool_opt(&options, "pull-latest", sb("duplicatePullLatest", true));
    // Only a CLI that asks for them knows these lines.
    let tells_steps = bool_opt(&options, "steps", false);

    let group_name = options.get("group").cloned().unwrap_or_default();
    let labels: Vec<String> = options
        .get("labels")
        .and_then(|value| serde_json::from_str(value).ok())
        .unwrap_or_default();
    let abouts: Vec<String> = options
        .get("abouts")
        .and_then(|value| serde_json::from_str(value).ok())
        .unwrap_or_default();
    let run_action = options.get("run-action").cloned().filter(|s| !s.is_empty());
    let run_command = options
        .get("run-command")
        .cloned()
        .filter(|s| !s.is_empty());
    let asked = options
        .get("prompt")
        .cloned()
        .filter(|p| !p.trim().is_empty());

    let issue = match issue_option(&name, options.get("issue"), worktree) {
        Ok(issue) => issue,
        Err(error) => return writeln!(w, "{}", serde_json::json!({ "ok": false, "error": error })),
    };
    // The issue's own text is for an agent alone (src/spawnPrompt.ts).
    let agent_only = asked.is_none();
    let prompt = asked.or_else(|| {
        let text = issue.as_ref()?;
        Some(crate::untrusted::one_line(&text.prompt))
    });

    let mut run_task = if run_action.is_some() {
        Some(serde_json::json!({
            "kind": "action", "actionName": run_action, "prompt": prompt, "agentOnly": agent_only,
        }))
    } else if run_command.is_some() {
        Some(serde_json::json!({
            "kind": "command", "command": run_command, "prompt": prompt, "agentOnly": agent_only,
        }))
    } else {
        None
    };
    if let Some(task) = run_task.as_mut() {
        if let Err(error) = crate::launch_pick::put(app, &name, task, &options) {
            return writeln!(w, "{}", serde_json::json!({ "ok": false, "error": error }));
        }
    }
    // Showing the first copy mounts it, so its task starts without a click.
    let mut tasks = crate::copy_tasks::CopyTasks::new(app, true);

    let mut created: Vec<String> = Vec::new();
    let mut behind: Vec<(String, String)> = Vec::new();
    let mut err: Option<String> = None;
    for i in 0..count as usize {
        // Unless named otherwise, a worktree is named after its issue, with the
        // issue's link in its About.
        let issue_label = issue
            .as_ref()
            .map(|t| crate::issue_branch::label_for(t.number, &t.title));
        let issue_url = issue.as_ref().map(|t| t.url.as_str());
        let marks = crate::projects_crud::CopyMarks {
            label: labels.get(i).map(String::as_str).or(issue_label.as_deref()),
            about: abouts.get(i).map(String::as_str).or(issue_url),
        };
        let make = || {
            if worktree {
                crate::projects_crud::duplicate_worktree_one(
                    app,
                    &name,
                    marks,
                    reinstall_deps,
                    None,
                    issue
                        .as_ref()
                        .map(|i| crate::issue_branch::IssueStart::closing(i.number, &i.title))
                        .as_ref(),
                    options.get("from").map(String::as_str),
                )
                .map(|name| crate::projects_crud::Copied { name, behind: None })
            } else {
                crate::projects_crud::duplicate_one(
                    app,
                    &name,
                    marks,
                    exclude_uncommitted,
                    reinstall_deps,
                    pull_latest,
                    None,
                )
            }
        };
        let result = if tells_steps {
            let tell = |stage: &crate::copy_steps::Stage| {
                let _ = writeln!(w, "PROGRESS {}", serde_json::json!(stage)).and_then(|()| w.flush());
            };
            crate::copy_steps::watch(tell, make)
        } else {
            make()
        };
        match result {
            Ok(copy) => {
                let n = copy.name;
                created.push(n.clone());
                behind.extend(copy.behind.map(|why| (n.clone(), why)));
                tasks.copied(&n, run_task.clone());
                writeln!(w, "PROGRESS {} {} {}", created.len(), count, n)?;
                w.flush()?;
            }
            Err(e) => {
                err = Some(e.said());
                break;
            }
        }
    }

    if created.is_empty() {
        let msg = err.unwrap_or_else(|| "Couldn't duplicate the project.".into());
        return writeln!(w, "{}", serde_json::json!({ "ok": false, "error": msg }));
    }

    if !group_name.trim().is_empty() {
        let _ = crate::remote::group_copies_into_folder(&name, group_name.trim(), &created);
        let _ = app.emit("projects-changed", ());
        let _ = app.emit("sidebar-changed", ());
    }

    let mut warnings: Vec<String> = crate::copy_scripts::setup_held_note(&name)
        .into_iter()
        .chain(crate::copy_pull::summary(&behind))
        .collect();
    if !tasks.finish() {
        warnings.push(format!(
            "Copies created, but the task didn't start on them: lpm's window isn't running on your {MACHINE}."
        ));
    } else if !agent_only {
        warnings.extend(tasks.unused_prompt(&name));
    }
    if let Some(e) = err {
        warnings.push(format!("Stopped after {} — {}", created.len(), e));
    }

    let mut reply = serde_json::json!({ "ok": true, "names": created });
    if let Some(from) = options.get("from") {
        reply["from"] = serde_json::json!(from);
    }
    if let Some(task) = &run_task {
        crate::launch_pick::note(&mut reply, task);
    }
    if !warnings.is_empty() {
        reply["warning"] = serde_json::json!(warnings.join("\n"));
    }
    writeln!(w, "{reply}")
}

/// The issue `--issue=N` starts the worktrees from, read before any is made.
fn issue_option(
    project: &str,
    number: Option<&String>,
    worktree: bool,
) -> Result<Option<crate::issues::IssueText>, String> {
    let Some(number) = number else {
        return Ok(None);
    };
    if !worktree {
        return Err("--issue starts worktrees, not copies".into());
    }
    let number = number
        .trim_start_matches('#')
        .parse()
        .map_err(|_| format!("{number:?} isn't an issue number"))?;
    let (root, _) = crate::config::project_root(project)?;
    crate::issues::read_issue(root, number).map(Some)
}

fn cmd_remove_project(args: &[String], app: &AppHandle, keeps_branch: bool) -> String {
    let (positional, options) = parse_options(args);
    if positional.is_empty() {
        return "ERROR: usage: remove_project <project> [--force=BOOL]".into();
    }
    if !bool_opt(&options, "force", false) {
        if let Some(why) = crate::copy_unsaved::refusal(&positional[0], keeps_branch) {
            return format!("ERROR: {why}");
        }
    }
    match crate::projects_crud::remove_project_noted(
        app.clone(),
        positional[0].clone(),
        keeps_branch,
    ) {
        Ok(Some(note)) => format!("OK {}", note.split_whitespace().collect::<Vec<_>>().join(" ")),
        Ok(None) => "OK".into(),
        Err(e) => format!("ERROR: {e}"),
    }
}

fn cmd_run_task(args: &[String], app: &AppHandle) -> String {
    let (positional, options) = parse_options(args);
    if positional.is_empty() {
        return "ERROR: usage: run_task <project> [--action=X | --command=X] [--prompt=TEXT]"
            .into();
    }
    let action = options.get("action").cloned().filter(|s| !s.is_empty());
    let command = options.get("command").cloned().filter(|s| !s.is_empty());
    if app.get_window("main").is_none() {
        return "ERROR: open the lpm app to run actions".into();
    }
    if !crate::windowready::wait(app, crate::windowready::RELOAD) {
        return "ERROR: lpm's window isn't running, so the task didn't start; lpm brings it back by itself, so try again in a minute".into();
    }
    let prompt = options
        .get("prompt")
        .filter(|p| !p.trim().is_empty())
        .map(|p| crate::lpm_commands_expand::expand_prompt(&positional[0], p))
        .transpose();
    let prompt = match prompt {
        Ok(Some((text, ran))) => {
            if let Some(scope) = ran {
                crate::lpm_commands_cmds::announce(app, &positional[0], &[scope]);
            }
            Some(text)
        }
        Ok(None) => None,
        Err(e) => return format!("ERROR: {e}"),
    };
    let mut task = match (action, command) {
        (Some(_), Some(_)) => {
            return "ERROR: run_task takes exactly one of --action / --command".into()
        }
        (None, None) => return "ERROR: run_task needs --action=X or --command=X".into(),
        (Some(a), None) => {
            serde_json::json!({ "kind": "action", "actionName": a, "prompt": prompt })
        }
        (None, Some(c)) => serde_json::json!({ "kind": "command", "command": c, "prompt": prompt }),
    };
    if let Err(error) = crate::launch_pick::put(app, &positional[0], &mut task, &options) {
        return format!("ERROR: {error}");
    }
    let run = serde_json::json!({ "project": positional[0], "task": task });
    if options.contains_key("report-tab") {
        return run_reporting_tab(app, run, &task);
    }
    let _ = app.emit("remote-run-task", run);
    "OK".into()
}

/// Queues a task and says which tab it opened. None for a task with no tab of
/// its own, and for one whose tab is still to come.
fn run_reporting_tab(
    app: &AppHandle,
    run: serde_json::Value,
    task: &serde_json::Value,
) -> String {
    let Some(opened) = crate::tab_requests::ask(app, "remote-run-task", run) else {
        return "ERROR: lpm's window didn't answer; the task may still start, so look for its tab before running it again".into();
    };
    if let Some(error) = opened["error"].as_str() {
        return format!("ERROR: {error}");
    }
    let reused = opened["reused"] == true;
    if let Some(id) = opened["tab"].as_str().filter(|_| !reused) {
        crate::tab_close::opened(id, opened["startsTurn"] == true);
    }
    let mut reply = opened_reply(&opened, reused);
    crate::launch_pick::note(&mut reply, task);
    reply.to_string()
}

fn opened_reply(opened: &serde_json::Value, reused: bool) -> serde_json::Value {
    let mut reply =
        serde_json::json!({ "ok": true, "tab": opened["tab"].as_str(), "reused": reused });
    if let Some(warning) = opened["warning"].as_str() {
        reply["warning"] = warning.into();
    }
    if opened["asks"].is_object() {
        reply["asks"] = opened["asks"].clone();
    }
    reply
}

/// Agent SessionStart hooks report the real session id here. Validated
/// separately from the emit so the parsing path is testable without an
/// AppHandle.
struct ResumeArgs {
    project: String,
    pane_id: String,
    session_id: String,
    provider: String,
}

fn parse_resume_args(args: &[String]) -> Result<ResumeArgs, String> {
    let (positional, options) = parse_options(args);
    if positional.len() < 3 {
        return Err("usage: set_resume <project> <pane> <session-id>".into());
    }
    // The session id is embedded in a resume command the app later types into a
    // terminal, and set_resume is reachable from remote hosts on the restricted
    // socket — only a plain token (Codex ids are UUIDs) may pass.
    if !valid_session_id(&positional[2]) {
        return Err("session id must be alphanumeric/-/_ (max 128 chars)".into());
    }
    let provider = options
        .get("provider")
        .map(String::as_str)
        .unwrap_or("codex");
    crate::agent_session_titles::parse_provider(provider)
        .map_err(|_| "provider must be claude, codex or opencode")?;
    Ok(ResumeArgs {
        project: positional[0].clone(),
        pane_id: positional[1].clone(),
        session_id: positional[2].clone(),
        provider: provider.to_string(),
    })
}

pub(crate) fn valid_session_id(s: &str) -> bool {
    !s.is_empty()
        && s.len() <= 128
        && s.chars()
            .all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_')
}

/// `agent_limits <account> --payload-b64=<base64 statusline JSON>` — the Claude
/// usage-limit forwarder reports here. Decodes into the AgentLimitsStore and
/// emits `agent-limits-changed` on a real change.
fn cmd_agent_limits(args: &[String], app: &AppHandle) -> String {
    let (positional, options) = parse_options(args);
    let store = app.state::<Arc<crate::agent_limits::AgentLimitsStore>>();
    crate::agent_limits::ingest_from_socket(
        app,
        &store,
        &positional,
        options.get("payload-b64").map(String::as_str),
    )
}

/// A tab follows the session id its agent reports at SessionStart, which is what
/// makes Resume and Fork reopen the right conversation. An agent the tab's agent
/// launched reports one too, and the tab would follow that one instead — pointing
/// Resume at a throwaway run and dropping the name the tab was carrying. Only the
/// tab's own agent gets to say. `/clear`, a compaction and a fork all mint a new
/// id from the SAME process, so the legitimate retag still lands.
fn cmd_set_resume(args: &[String], store: &StatusStore, app: &AppHandle) -> String {
    match parse_resume_args(args) {
        Ok(mut a) => {
            a.pane_id = store.current_pane(&a.pane_id);
            let (_, options) = parse_options(args);
            if nested_agent_report(app, &a.pane_id, &options) {
                return "OK".into();
            }
            if let Some(model) = options.get("model").filter(|_| a.provider == "claude") {
                crate::claude_live_model::note_session_start(app, &a.session_id, model);
            }
            watch_reporting_agent(app, &a, &options);
            let _ = app.emit(
                "agent-session",
                serde_json::json!({
                    "project": a.project,
                    "paneId": a.pane_id,
                    "sessionId": a.session_id,
                    "provider": a.provider,
                }),
            );
            "OK".into()
        }
        Err(e) => format!("ERROR: {e}"),
    }
}

/// `list_jobs <project>` → one JSON line, the same array `list_jobs` returns to
/// the app (per-job id / schedule / enabled / last result / next run).
/// `peer_pair [--cancel] [--lan] [--bind <addr>]` → mint a single-use invite so
/// another machine can pair with this one, or withdraw the outstanding code. This
/// is the only bring-up path on a headless host: there is no pane to click, and
/// hand-writing peer.json means hand-writing the identity and the fingerprint too.
///
/// Widening the listener is opt-in here, unlike in the pane: a server on a public
/// IP would otherwise put its peer port on the open internet just by minting an
/// invite. `--bind` names one interface (a tailnet address, say); `--lan` is the
/// blunt "every interface" form.
fn cmd_peer_pair(args: &[String], app: &AppHandle) -> String {
    let (_, options) = parse_options(args);
    let hub = app.state::<crate::peer::PeerHub>();
    if options.contains_key("cancel") {
        return match crate::peer::cancel_pairing(app, &hub) {
            Ok(state) => {
                serde_json::json!({ "ok": true, "allowControl": state["enabled"] }).to_string()
            }
            Err(e) => format!("ERROR: {e}"),
        };
    }
    let bind = match options.get("bind").map(String::as_str) {
        Some(addr) if !addr.is_empty() => Some(addr),
        _ if options.contains_key("lan") => Some(crate::peer::ALL_INTERFACES),
        _ => None,
    };
    match crate::peer::start_pairing(app, &hub, bind) {
        Ok(pairing) => {
            let invite = crate::peer::encode_invite(&pairing);
            let mut out = pairing;
            out["invite"] = serde_json::json!(invite);
            out["bindAddresses"] = crate::netif::listenable()
                .into_iter()
                .map(|(address, network)| serde_json::json!({ "address": address, "network": network }))
                .collect();
            out.to_string()
        }
        Err(e) => format!("ERROR: {e}"),
    }
}

/// `peer_state` → the same host+peers snapshot the Another computer and Server
/// screens render, so a headless box can be inspected over the socket instead of
/// by reading peer.json (whose camelCase keys silently ignore a typo).
fn cmd_peer_state(app: &AppHandle) -> String {
    let hub = app.state::<crate::peer::PeerHub>();
    let client = app.state::<crate::peerclient::PeerClientHub>();
    crate::peer::state_value(&hub, &client).to_string()
}

/// `remote_pair [--cancel]` → mint the single-use code the iOS companion scans,
/// or withdraw the outstanding one. The phone-facing counterpart to `peer_pair`,
/// and the same primitive the Phone screen calls, so a host with no
/// window to click still mints a real invite rather than a hand-written one.
fn cmd_remote_pair(args: &[String], app: &AppHandle) -> String {
    let (_, options) = parse_options(args);
    let hub = app.state::<crate::remote::RemoteHub>();
    if options.contains_key("cancel") {
        // The Mobile pane has no cancel of its own — closing it leaves the code
        // armed until it is used or expires — so this clears the field directly.
        return match hub.try_update_config(|cfg| {
            cfg.pairing_code.clear();
            cfg.pairing_code_armed_at = 0;
        }) {
            Ok(()) => {
                let _ = app.emit("remote-devices-changed", ());
                serde_json::json!({ "ok": true }).to_string()
            }
            Err(e) => format!("ERROR: {e}"),
        };
    }
    match crate::remote::remote_start_pairing(app.clone(), app.state()) {
        Ok(pairing) => {
            // An open pane is showing a code this mint just replaced.
            let _ = app.emit("remote-devices-changed", ());
            pairing_reply(pairing).to_string()
        }
        Err(e) => format!("ERROR: {e}"),
    }
}

/// The pairing invite as it goes over the socket: everything the pane gets except
/// the `svg` it renders into an `<img>`. Nothing reachable through this socket can
/// display an SVG, and it is by far the largest field — the terminal draws its own
/// QR from `url`.
fn pairing_reply(mut pairing: serde_json::Value) -> serde_json::Value {
    if let Some(obj) = pairing.as_object_mut() {
        obj.remove("svg");
    }
    pairing
}

/// `remote_state` → the same snapshot the Phone screen renders: whether
/// the phone server is listening, on which address, and which phones are paired.
fn cmd_remote_state(app: &AppHandle) -> String {
    let hub = app.state::<crate::remote::RemoteHub>();
    crate::remote::state_value(&hub).to_string()
}

/// `remote_revoke <device-id>` → unpair one phone, replying with the state
/// snapshot so a caller sees the shortened list without a second round trip.
fn cmd_remote_revoke(args: &[String], app: &AppHandle) -> String {
    let (positional, _) = parse_options(args);
    if positional.is_empty() {
        return "ERROR: usage: remote_revoke <device-id>".into();
    }
    let hub = app.state::<crate::remote::RemoteHub>();
    match crate::remote::remote_revoke_device(hub, positional[0].clone()) {
        Ok(state) => {
            let _ = app.emit("remote-devices-changed", ());
            state.to_string()
        }
        Err(e) => format!("ERROR: {e}"),
    }
}

fn cmd_list_jobs(args: &[String]) -> String {
    let (positional, _) = parse_options(args);
    if positional.is_empty() {
        return "ERROR: usage: list_jobs <project>".into();
    }
    match crate::jobs::list_jobs(positional[0].clone()) {
        Ok(jobs) => serde_json::to_string(&jobs).unwrap_or_else(|e| format!("ERROR: {e}")),
        Err(e) => format!("ERROR: {e}"),
    }
}

/// `run_job <project> <job_id>` → fire a job immediately (same as the app's
/// "run now"), replying `{ok:true}` or `{ok:false,error}`. The run itself is
/// fire-and-forget on a worker thread; a job that finds work while no window is
/// open parks its task like the scheduler would.
fn cmd_run_job(args: &[String], app: &AppHandle) -> String {
    let (positional, options) = parse_options(args);
    let Some(job) = job_ref(&positional, &options) else {
        return serde_json::json!({ "ok": false, "error": "usage: run_job <project> <job_id>" })
            .to_string();
    };
    match crate::jobs::run_job_now(app.clone(), job.project.into(), job.id.into()) {
        Ok(()) => serde_json::json!({ "ok": true }).to_string(),
        Err(e) => serde_json::json!({ "ok": false, "error": e }).to_string(),
    }
}

fn cmd_list_all_jobs() -> String {
    match crate::jobs::list_all_jobs() {
        Ok(jobs) => serde_json::to_string(&jobs).unwrap_or_else(|e| format!("ERROR: {e}")),
        Err(e) => format!("ERROR: {e}"),
    }
}

pub(crate) fn job_result(r: Result<(), String>) -> String {
    match r {
        Ok(()) => serde_json::json!({ "ok": true }).to_string(),
        Err(e) => serde_json::json!({ "ok": false, "error": e }).to_string(),
    }
}

pub(crate) fn ensure_job_exists(project: &str, job_id: &str) -> Result<(), String> {
    let exists = if project.is_empty() {
        crate::jobs::is_standalone_job(job_id)
    } else {
        crate::jobs::list_jobs(project.to_string())?
            .iter()
            .any(|job| job.get("id").and_then(serde_json::Value::as_str) == Some(job_id))
    };
    if exists {
        Ok(())
    } else {
        Err("That automation doesn't exist.".into())
    }
}

fn cmd_stop_job(args: &[String], app: &AppHandle) -> String {
    let (positional, options) = parse_options(args);
    let Some(job) = job_ref(&positional, &options) else {
        return serde_json::json!({ "ok": false, "error": "usage: stop_job <project> <job_id>" })
            .to_string();
    };
    if let Err(error) = ensure_job_exists(job.project, job.id) {
        return job_result(Err(error));
    }
    let running = crate::jobs::stop_live_run(app, job.project, job.id);
    serde_json::json!({ "ok": true, "running": running }).to_string()
}

fn cmd_take_over_job(args: &[String], app: &AppHandle) -> String {
    let (positional, options) = parse_options(args);
    let Some(job) = job_ref(&positional, &options) else {
        return serde_json::json!({ "ok": false, "error": "usage: take_over_job <project> <job_id>" })
            .to_string();
    };
    job_result(
        ensure_job_exists(job.project, job.id)
            .and_then(|_| crate::jobs::takeover::take_over_in_app(app, job.project, job.id)),
    )
}

fn cmd_set_job_enabled(args: &[String], app: &AppHandle) -> String {
    let (positional, options) = parse_options(args);
    let Some(job) = job_ref(&positional, &options).filter(|job| !job.rest.is_empty()) else {
        return serde_json::json!({ "ok": false, "error": "usage: set_job_enabled <project> <job_id> <true|false>" })
            .to_string();
    };
    let Ok(enabled) = job.rest[0].parse::<bool>() else {
        return serde_json::json!({ "ok": false, "error": "enabled must be true or false" })
            .to_string();
    };
    job_result(ensure_job_exists(job.project, job.id).and_then(|_| {
        crate::jobs::set_job_enabled(app.clone(), job.project.into(), job.id.into(), enabled)
    }))
}

fn cmd_job_history(args: &[String]) -> String {
    let (positional, options) = parse_options(args);
    let Some(job) = job_ref(&positional, &options) else {
        return "ERROR: usage: job_history <project> <job_id>".into();
    };
    if let Err(error) = ensure_job_exists(job.project, job.id) {
        return format!("ERROR: {error}");
    }
    match crate::jobs::job_history(job.project.into(), job.id.into()) {
        Ok(history) => serde_json::to_string(&history).unwrap_or_else(|e| format!("ERROR: {e}")),
        Err(e) => format!("ERROR: {e}"),
    }
}

fn cmd_job_live_output(args: &[String]) -> String {
    let (positional, options) = parse_options(args);
    let Some(job) = job_ref(&positional, &options) else {
        return "ERROR: usage: job_live_output <project> <job_id>".into();
    };
    if let Err(error) = ensure_job_exists(job.project, job.id) {
        return format!("ERROR: {error}");
    }
    match crate::jobs::job_live_output(job.project.into(), job.id.into()) {
        Ok(live) => serde_json::to_string(&live).unwrap_or_else(|e| format!("ERROR: {e}")),
        Err(e) => format!("ERROR: {e}"),
    }
}

fn cmd_send_job_followup(args: &[String], app: &AppHandle) -> String {
    let (positional, options) = parse_options(args);
    let Some(job) = job_ref(&positional, &options).filter(|job| !job.rest.is_empty()) else {
        return serde_json::json!({ "ok": false, "error": "usage: send_job_followup <project> <job_id> <at> <message> [--agent=X] [--model=X] [--effort=X]" })
            .to_string();
    };
    let Ok(at) = job.rest[0].parse::<u64>() else {
        return serde_json::json!({ "ok": false, "error": "at must be a unix timestamp" })
            .to_string();
    };
    // --message-hex rides the generic hex layer into "message"; a leftover
    // "message-hex" key means the hex itself was malformed.
    let message = match options.get("message") {
        Some(message) => message.clone(),
        None if options.contains_key("message-hex") => {
            return serde_json::json!({ "ok": false, "error": "message-hex is invalid" })
                .to_string()
        }
        None => job.rest.get(1).cloned().unwrap_or_default(),
    };
    if let Err(error) = ensure_job_exists(job.project, job.id) {
        return serde_json::json!({ "ok": false, "error": error }).to_string();
    }
    job_result(crate::jobs::send_job_followup(
        app.clone(),
        job.project.into(),
        job.id.into(),
        at,
        message,
        options.get("agent").cloned().unwrap_or_default(),
        options.get("model").cloned().unwrap_or_default(),
        options.get("effort").cloned().unwrap_or_default(),
    ))
}

fn hex_decode(value: &str) -> Option<String> {
    let encoded = value.as_bytes();
    if encoded.len() % 2 != 0 {
        return None;
    }
    let bytes: Option<Vec<_>> = encoded
        .chunks_exact(2)
        .map(|pair| {
            std::str::from_utf8(pair)
                .ok()
                .and_then(|pair| u8::from_str_radix(pair, 16).ok())
        })
        .collect();
    String::from_utf8(bytes?).ok()
}

/// Resolve an argument that may arrive as a decoded option (the CLI sends
/// `--key-hex`/`--value-hex` so quotes and newlines survive shell_split) or as
/// a classic positional from older clients and the pane hooks.
fn opt_or_positional(
    options: &HashMap<String, String>,
    name: &str,
    positional: &[String],
    index: usize,
) -> Option<String> {
    options
        .get(name)
        .cloned()
        .or_else(|| positional.get(index).cloned())
}

/// An agent in a tab moved to another project still names the project it
/// started in; what it reports belongs to the project its terminal is in now
/// (`home_of`). The arguments with that project in place of the one named,
/// when they differ.
fn rehomed(
    command: &str,
    args: &[String],
    current_pane: impl Fn(&str) -> String,
    home_of: impl Fn(&str) -> Option<String>,
) -> Option<Vec<String>> {
    if !matches!(
        command,
        "set_status" | "clear_status" | "set_resume" | "agent_child"
    ) {
        return None;
    }
    let (slots, options) = scan_args(args);
    let positional: Vec<String> = slots.iter().map(|&i| args[i].clone()).collect();
    let project = positional.first()?;
    let pane = match (command, options.get("pane")) {
        ("set_resume", _) => positional.get(1)?.clone(),
        (_, Some(pane)) if !pane.is_empty() => pane.clone(),
        _ => {
            let key = opt_or_positional(&options, "key", &positional, 1)?;
            let agent = crate::agentkind::AgentKind::of_key(&key)?;
            key.strip_prefix(agent.key_prefix())?.to_string()
        }
    };
    let home = home_of(&current_pane(&pane)).filter(|home| home != project)?;
    let mut out = args.to_vec();
    out[slots[0]] = home;
    Some(out)
}

/// The project a report about `pane_id` belongs to: its terminal's, which
/// moves with the tab, else the one the report names.
fn home_of(app: &AppHandle, project: &str, pane_id: &str) -> String {
    if pane_id.is_empty() {
        return project.to_string();
    }
    crate::pty::project_of(&app.state::<crate::pty::PtyState>(), pane_id)
        .unwrap_or_else(|| project.to_string())
}

/// A key naming the pane rather than a session is one the tab's own agent
/// reports under too: some agents' hooks always key that way, and the others
/// fall back to it for a payload carrying no session id. Retiring such an entry
/// because a launched agent reported under it would take the tab's own row.
fn key_names_the_pane(key: &str, pane_id: &str) -> bool {
    !pane_id.is_empty()
        && crate::agentkind::AgentKind::of_key(key)
            .is_some_and(|agent| key.strip_prefix(agent.key_prefix()) == Some(pane_id))
}

/// Whether this frame came from an agent that the pane's own agent launched.
/// Every hook reports `--reporter-pid`, so a frame without one is an older
/// install or a hand-rolled caller and is taken at its word, as is any pane whose
/// shell pid is not knowable here (a remote pane, a pane already gone).
/// Follows the agent behind a tab's session report, so the tab stops resuming
/// it once the user has quit it (agentexit.rs). Local panes only: a remote
/// agent's pid means nothing here.
fn watch_reporting_agent(app: &AppHandle, a: &ResumeArgs, options: &HashMap<String, String>) {
    let Some(reporter) = options
        .get("reporter-pid")
        .and_then(|p| p.parse::<i32>().ok())
    else {
        return;
    };
    let state = app.state::<crate::pty::PtyState>();
    let Some(shell) = crate::pty::local_session_pid(&state, &a.pane_id) else {
        return;
    };
    if let Some(agent) = crate::agentnest::pane_agent_pid(reporter, shell) {
        crate::agentexit::watch(app, &a.project, &a.pane_id, &a.session_id, agent as u32);
    }
}

fn nested_agent_report(app: &AppHandle, pane_id: &str, options: &HashMap<String, String>) -> bool {
    if pane_id.is_empty() {
        return false;
    }
    let Some(pid) = options
        .get("reporter-pid")
        .and_then(|p| p.parse::<i32>().ok())
    else {
        return false;
    };
    let state = app.state::<crate::pty::PtyState>();
    let Some(shell) = crate::pty::local_session_pid(&state, pane_id) else {
        return false;
    };
    crate::agentnest::is_nested_agent(pid, shell)
}

fn cmd_set_status(args: &[String], store: &StatusStore, app: &AppHandle) -> String {
    let (positional, options) = parse_options(args);
    let key = opt_or_positional(&options, "key", &positional, 1);
    let value = opt_or_positional(&options, "value", &positional, 2);
    let (Some(project), Some(key), Some(value)) = (positional.first(), key, value) else {
        return "ERROR: usage: set_status <project> <key> <value> [--icon=X] [--color=X] [--priority=N] [--pid=N]".into();
    };
    let pane_id = store.current_pane(options.get("pane").map_or("", String::as_str));
    crate::sshstatuswarn::arrived(app, &pane_id);
    let mut entry = StatusEntry {
        key,
        value: value.clone(),
        icon: options.get("icon").cloned().unwrap_or_default(),
        color: options.get("color").cloned().unwrap_or_default(),
        priority: options
            .get("priority")
            .and_then(|p| p.parse().ok())
            .unwrap_or(0),
        timestamp: now_millis(),
        agent_pid: options.get("pid").and_then(|p| p.parse().ok()).unwrap_or(0),
        reporter_pid: options
            .get("reporter-pid")
            .and_then(|p| p.parse().ok())
            .unwrap_or(0),
        pane_id: pane_id.clone(),
        held: options.contains_key("hold"),
        tool: options.contains_key("tool"),
        askers: asker(&options).into_iter().collect(),
        form: options.contains_key("form"),
        compact: options.contains_key("compact"),
        // Filled in by the store, which is the only thing that sees the state
        // this report replaces.
        ..Default::default()
    };
    // A sub-agent's report: it speaks only to a question that sub-agent asked.
    let answered = options.get("answered").map(String::as_str);
    // Hook frames arrive async (backgrounded `nc`), so a Done/Error can land
    // after its pane was closed and cleaned up — drop those instead of storing
    // an entry nothing can ever clear.
    if !entry.pane_id.is_empty()
        && !crate::pty::session_exists(&app.state::<crate::pty::PtyState>(), &entry.pane_id)
    {
        return "OK".into();
    }
    // An agent the tab's agent launched borrows the tab's pane id but is nobody's
    // tab: its own row would wear this tab's name, ring its own chime and push its
    // own "done". Retire anything it managed to store before its process tree was
    // visible, so a dropped frame can't leave a row nothing will ever clear —
    // unless the key is the tab's own, in which case that entry is the tab's.
    let nested = crate::status::is_agent_key(&entry.key)
        && nested_agent_report(app, &entry.pane_id, &options);
    // A limit is its account's whoever hit it; only the tab's own agent stops the tab.
    if value == crate::status::STATUS_ERROR {
        let tab = if nested { "" } else { entry.pane_id.as_str() };
        crate::claude_limit_hits::on_error_status(project, &entry.key, tab);
    } else if value == crate::status::STATUS_RUNNING && !nested {
        crate::claude_limit_stops::on_running(&entry.key);
    }
    if nested {
        if !key_names_the_pane(&entry.key, &entry.pane_id) && store.clear(project, &entry.key) {
            let _ = app.emit("status-changed", project);
        }
        return "OK".into();
    }
    if crate::status::is_agent_key(&entry.key) {
        if entry.value == crate::status::STATUS_RUNNING && !entry.pane_id.is_empty() {
            crate::dailyping::step(crate::dailyping::Step::Agent);
        }
        crate::tab_close::agent_reported(&entry.pane_id);
        if AgentKind::of_key(&entry.key) == Some(AgentKind::Codex) {
            crate::agent_limits_codex::watch_new();
        }
        entry.fresh = value == crate::status::STATUS_RUNNING
            && options.contains_key("prompt")
            && !options.contains_key("wake")
            && crate::donehold::stopped(store, project, &entry.key);
        if speaks_for_the_turn(&entry, answered, &options) {
            store.note_report(project, &entry.key);
        }
    }
    if options.contains_key("approval") {
        crate::approvalgrace::defer(app, project, entry);
        return "OK".into();
    }
    if !options.contains_key("step") {
        crate::approvalgrace::settle(project, &entry.key);
    }
    let agent = crate::status::is_agent_key(&entry.key);
    let last = store.get(project, &entry.key);
    let prompt = options.contains_key("prompt");
    let route = match (agent, prompt) {
        (true, true) => crate::statusask::prompted(last.as_ref(), &entry),
        (true, false) => crate::statusask::route(last.as_ref(), &entry, answered),
        (false, _) => crate::statusask::Route::Publish,
    };
    match route {
        crate::statusask::Route::Ignore => return "OK".into(),
        crate::statusask::Route::Amend(askers) => {
            crate::nextinline::reported(app, store, project, &entry, askers, prompt);
            // A finish still waits its turn behind the question (donehold.rs).
            if value != crate::status::STATUS_DONE {
                return "OK".into();
            }
        }
        crate::statusask::Route::Publish => {}
    }
    let background = options.get("bg").map(String::as_str);
    if let Some(tasks) = background.filter(|_| agent) {
        crate::bgtasks::stopped_beside(project, &entry.key, tasks);
    }
    let scheduled = options.contains_key("scheduled");
    if agent && (background.is_some() || scheduled) {
        let home = home_of(app, project, &entry.pane_id);
        if store.note_schedule(&home, &entry.key, &entry.pane_id, scheduled) {
            let _ = app.emit("status-changed", &home);
        }
    }
    if prompt {
        if !options.contains_key("wake") {
            crate::bgtasks::settle(project, &entry.key);
        }
        // A prompt submitted while the session is still busy queues behind the
        // turn instead of starting one; it is held for the Stop that ends that turn.
        // One sent while it only waits beside background work starts a turn, and
        // the finish held for the last one has nothing left to say.
        if entry.fresh {
            crate::donehold::cancel(project, &entry.key);
        } else if store.queue_prompt(project, &entry.key) {
            return "OK".into();
        }
    }
    if value == crate::status::STATUS_DONE {
        let queued = store.get(project, &entry.key).is_some_and(|e| e.queued > 0);
        if let Some(why) = crate::donehold::why(store, project, &entry, background) {
            if queued {
                crate::agent_checkpoint::queued_turn(app, project, &entry);
            }
            crate::donehold::hold(app, project, entry, why);
            return "OK".into();
        }
    }
    match last.filter(|last| crate::nextask::ends_wait(last, &entry)) {
        Some(asked) => {
            crate::nextask::wait_ends(app, store, project, asked, entry, prompt);
        }
        None => {
            publish(app, store, project, entry);
        }
    }
    "OK".into()
}

/// Who a Waiting report says asked, and what kind of question it is.
fn asker(options: &HashMap<String, String>) -> Option<crate::status::Asker> {
    Some(crate::status::Asker {
        id: options.get("asker")?.clone(),
        form: options.contains_key("form"),
        held: options.contains_key("hold"),
    })
}

/// Whether a report is the agent's own word on its turn, which a Done held back
/// for that turn gives way to (donehold.rs). A question isn't — whoever asked
/// it, the turn it interrupts goes on — and neither is a sub-agent's report or
/// a /compact, which works on the session rather than in a turn of it.
fn speaks_for_the_turn(
    entry: &StatusEntry,
    answered: Option<&str>,
    options: &HashMap<String, String>,
) -> bool {
    entry.value != crate::status::STATUS_WAITING
        && answered.is_none()
        && !options.contains_key("compact")
}

/// Store a report and tell everyone who listens: the status-changed event, the
/// chime, the banner. Returns whether anything changed.
pub(crate) fn publish(
    app: &AppHandle,
    store: &StatusStore,
    project: &str,
    entry: StatusEntry,
) -> bool {
    let home = home_of(app, project, &entry.pane_id);
    let project = home.as_str();
    let watched = crate::status::is_live(&entry.value) || entry.agent_pid > 0;
    let retired = store.retire_other_sessions(project, &entry.key, &entry.pane_id);
    let Some(held) = store.store(project, entry) else {
        if retired {
            let _ = app.emit("status-changed", project);
        }
        return false;
    };
    // The tab can close between the caller's check and the store: its close
    // cleanup has then already run, and this entry would be left for good.
    let pane_id = &held.pane_id;
    if !pane_id.is_empty()
        && !crate::pty::session_exists(&app.state::<crate::pty::PtyState>(), pane_id)
    {
        store.clear_if_unchanged(project, &held.key, &held);
        return false;
    }
    crate::agent_checkpoint::reported(app, project, &held);
    if !store.is_closing(pane_id) {
        tell(app, project, &held);
        if held.value == crate::status::STATUS_DONE {
            crate::jobs::event_runs::agent_finished(app, project, &held);
        }
    }
    if watched {
        crate::agentturn::nudge();
    }
    true
}

/// Tell everyone who listens what `entry` says now.
pub(crate) fn tell(app: &AppHandle, project: &str, entry: &StatusEntry) {
    let _ = app.emit("status-changed", project);
    if crate::notifychannels::NotificationEvent::of_status(&entry.value).is_some() {
        crate::statusroute::announce(app, project, entry);
    }
}

/// `agent_child <project> <key> <child> start|stop`: a sub-agent of the agent
/// reporting under `key` began or ended (agentchildren.rs).
fn cmd_agent_child(args: &[String], app: &AppHandle) -> String {
    let (positional, options) = parse_options(args);
    let [project, key, child, phase] = positional.as_slice() else {
        return "ERROR: usage: agent_child <project> <key> <child> start|stop".into();
    };
    let store = app.state::<Arc<StatusStore>>();
    let pane = store.current_pane(options.get("pane").map_or("", String::as_str));
    // A sub-agent of an agent the tab's agent launched is nobody's work here.
    if crate::status::is_agent_key(key) && nested_agent_report(app, &pane, &options) {
        return "OK".into();
    }
    match phase.as_str() {
        "start" => {
            crate::agentchildren::started(project, key, child);
            if let Some(entry) =
                crate::agentchildren::resumed_work(&store, project, key, Some(&pane))
            {
                let alive = crate::pty::session_exists(
                    &app.state::<crate::pty::PtyState>(),
                    &entry.pane_id,
                );
                if alive {
                    publish(app, &store, project, entry);
                }
            }
        }
        "stop" => {
            crate::agentchildren::stopped(project, key, child);
            // A sub-agent that stopped asks nothing any more.
            let Some(open) = store.get(project, key) else {
                return "OK".into();
            };
            match crate::statusask::stopped(&open, child) {
                crate::statusask::Route::Amend(askers) => {
                    crate::nextinline::left_with(app, &store, project, key, askers);
                }
                crate::statusask::Route::Publish => {
                    publish(app, &store, project, crate::agentturn::running(&open));
                }
                crate::statusask::Route::Ignore => {}
            }
        }
        _ => return "ERROR: agent_child phase is start or stop".into(),
    }
    "OK".into()
}

fn cmd_clear_status(args: &[String], store: &StatusStore, app: &AppHandle) -> String {
    let (positional, options) = parse_options(args);
    let key = opt_or_positional(&options, "key", &positional, 1);
    let (Some(project), Some(key)) = (positional.first(), key) else {
        return "ERROR: usage: clear_status <project> <key> [--live]".into();
    };
    crate::approvalgrace::settle(project, &key);
    // PostCompact: only what the /compact itself started ends with it.
    if options.contains_key("compact") {
        if store.clear_compact(project, &key) {
            let _ = app.emit("status-changed", project);
        }
        return "OK".into();
    }
    if options.contains_key("live") {
        crate::agentchildren::forget(project, &key);
        crate::donehold::end_session(app, store, project, &key);
    }
    if crate::status::is_agent_key(&key) {
        store.note_report(project, &key);
        crate::agent_checkpoint::gone(app, project, &key);
    }
    let cleared = if options.contains_key("live") {
        let unscheduled = store.end_schedule(&key);
        store.clear_live(project, &key) || unscheduled
    } else {
        store.clear(project, &key)
    };
    if cleared {
        let _ = app.emit("status-changed", project);
    }
    "OK".into()
}

const LIST_STATUS_USAGE: &str = "ERROR: usage: list_status <project>";

fn cmd_list_status(args: &[String], store: &StatusStore) -> String {
    let (positional, _) = parse_options(args);
    if positional.is_empty() {
        return LIST_STATUS_USAGE.into();
    }
    match serde_json::to_string(&store.list(&positional[0])) {
        Ok(s) => s,
        Err(e) => format!("ERROR: {e}"),
    }
}

/// `list_status` for this computer's own `lpm status`: with what each agent's tab
/// is called, which an SSH host asking has no business knowing.
fn cmd_named_status(args: &[String], store: &StatusStore, app: &AppHandle) -> String {
    let (positional, _) = parse_options(args);
    let Some(project) = positional.first() else {
        return LIST_STATUS_USAGE.into();
    };
    let mut entries: Vec<serde_json::Value> = store
        .list(project)
        .iter()
        .filter_map(|entry| serde_json::to_value(entry).ok())
        .collect();
    crate::remote::tabs::name_tabs(&mut entries, |pane| {
        crate::remote::terminal_label(app, pane)
    });
    serde_json::Value::Array(entries).to_string()
}

/// Splits on unquoted spaces, honoring '…' and "…" spans (quotes deleted, no
/// escapes; unbalanced quotes run to end-of-line). Mirrors socket.go shellSplit.
fn shell_split(s: &str) -> Vec<String> {
    let mut parts = Vec::new();
    let mut current = String::new();
    let (mut in_single, mut in_double) = (false, false);
    for r in s.chars() {
        if r == '\'' && !in_double {
            in_single = !in_single;
        } else if r == '"' && !in_single {
            in_double = !in_double;
        } else if r == ' ' && !in_single && !in_double {
            if !current.is_empty() {
                parts.push(std::mem::take(&mut current));
            }
        } else {
            current.push(r);
        }
    }
    if !current.is_empty() {
        parts.push(current);
    }
    parts
}

/// Handles --key=value and --key value forms; everything else is positional
/// (order preserved). Mirrors socket.go parseOptions, then resolves the
/// `--<name>-hex` transport (see [`decode_hex_options`]) so every verb gets it.
pub(crate) fn parse_options(args: &[String]) -> (Vec<String>, HashMap<String, String>) {
    let (slots, options) = scan_args(args);
    (
        slots.into_iter().map(|i| args[i].clone()).collect(),
        options,
    )
}

/// `parse_options` with each positional's index in `args` instead of its text.
fn scan_args(args: &[String]) -> (Vec<usize>, HashMap<String, String>) {
    let mut positional = Vec::new();
    let mut options = HashMap::new();
    let mut i = 0;
    while i < args.len() {
        let arg = &args[i];
        if let Some(key) = arg.strip_prefix("--") {
            if let Some(idx) = key.find('=') {
                options.insert(key[..idx].to_string(), key[idx + 1..].to_string());
            } else if i + 1 < args.len() && !args[i + 1].starts_with("--") {
                options.insert(key.to_string(), args[i + 1].clone());
                i += 1;
            } else {
                options.insert(key.to_string(), String::new());
            }
        } else {
            positional.push(i);
        }
        i += 1;
    }
    decode_hex_options(&mut options);
    (positional, options)
}

/// Any `--<name>-hex=<hex of UTF-8>` option decodes into option `<name>`,
/// winning over a plain `--<name>` twin: hex is the transport for free text
/// that shell_split quoting and the line framing cannot carry. Malformed hex
/// leaves the raw `<name>-hex` entry so a verb can report it explicitly.
fn decode_hex_options(options: &mut HashMap<String, String>) {
    let hex_keys: Vec<String> = options
        .keys()
        .filter(|k| k.len() > 4 && k.ends_with("-hex"))
        .cloned()
        .collect();
    for key in hex_keys {
        let Some(decoded) = options.get(&key).and_then(|v| hex_decode(v)) else {
            continue;
        };
        options.remove(&key);
        options.insert(key[..key.len() - 4].to_string(), decoded);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_run_says_what_the_window_said_of_its_prompt() {
        let said = "The prompt wasn't used: \"Review\" can't take one.";
        let opened = serde_json::json!({ "tab": "api-1", "warning": said });
        assert_eq!(
            opened_reply(&opened, false),
            serde_json::json!({ "ok": true, "tab": "api-1", "reused": false, "warning": said })
        );
        assert_eq!(
            opened_reply(&serde_json::json!({ "tab": null }), false),
            serde_json::json!({ "ok": true, "tab": null, "reused": false })
        );
        let asks = serde_json::json!({ "confirm": true });
        assert_eq!(
            opened_reply(&serde_json::json!({ "tab": null, "asks": asks }), false)["asks"],
            asks
        );
    }

    #[test]
    fn shell_split_quotes() {
        assert_eq!(
            shell_split("set_status 'a b' k Running"),
            ["set_status", "a b", "k", "Running"]
        );
        assert_eq!(shell_split(r#"x "y z" w"#), ["x", "y z", "w"]);
        assert_eq!(shell_split("   "), Vec::<String>::new());
    }

    #[test]
    fn only_a_duplicate_that_runs_a_task_counts_as_one() {
        let runs = |verb: &str, rest: &str| {
            crate::runguard::refused_line(verb, &shell_split(&format!("{verb} 'p' {rest}"))[1..])
        };
        assert!(runs("duplicate_project", "--run-action=claude"));
        let answer = hex("lpm automations answer x --yes");
        assert!(runs(
            "duplicate_worktree",
            &format!("--run-command-hex={answer}")
        ));
        assert!(!runs("duplicate_project", "--count=2 --prompt=hi"));
        assert!(!runs("duplicate_project", "--run-action="));
        assert!(!runs("close_tab", "--run-action=claude"));
    }

    #[test]
    fn a_moved_tabs_reports_name_the_project_it_moved_to() {
        let args = |a: &[&str]| a.iter().map(|s| s.to_string()).collect::<Vec<_>>();
        let rehome = |command: &str, a: &[&str]| {
            rehomed(
                command,
                &args(a),
                |p| p.to_string(),
                |p| (p == "p1").then(|| "api".to_string()),
            )
        };
        assert_eq!(
            rehome("set_status", &["bowen", "claude:x", "Running", "--pane=p1"]),
            Some(args(&["api", "claude:x", "Running", "--pane=p1"]))
        );
        assert_eq!(
            rehome(
                "set_status",
                &["--icon", "x", "bowen", "k", "Done", "--pane", "p1"]
            ),
            Some(args(&["--icon", "x", "api", "k", "Done", "--pane", "p1"]))
        );
        assert_eq!(
            rehome(
                "set_resume",
                &["bowen", "p1", "sess-1", "--provider=claude"]
            ),
            Some(args(&["api", "p1", "sess-1", "--provider=claude"]))
        );
        assert_eq!(
            rehome("clear_status", &["bowen", "claude_code_p1"]),
            Some(args(&["api", "claude_code_p1"]))
        );
        assert_eq!(
            rehome("set_status", &["bowen", "k", "Done", "--pane=p2"]),
            None
        );
        assert_eq!(
            rehome("set_status", &["api", "k", "Done", "--pane=p1"]),
            None
        );
        assert_eq!(rehome("start_project", &["bowen"]), None);
    }

    #[test]
    fn parse_options_forms() {
        let a: Vec<String> = [
            "p",
            "k",
            "Running",
            "--icon=bolt",
            "--color",
            "#fff",
            "--pane=p-1",
        ]
        .iter()
        .map(|s| s.to_string())
        .collect();
        let (pos, opts) = parse_options(&a);
        assert_eq!(pos, ["p", "k", "Running"]);
        assert_eq!(opts.get("icon").unwrap(), "bolt");
        assert_eq!(opts.get("color").unwrap(), "#fff");
        assert_eq!(opts.get("pane").unwrap(), "p-1");
    }

    #[test]
    fn flag_without_value_is_empty() {
        let a: Vec<String> = ["--color", "--pane=x"]
            .iter()
            .map(|s| s.to_string())
            .collect();
        let (_, opts) = parse_options(&a);
        assert_eq!(opts.get("color").unwrap(), "");
        assert_eq!(opts.get("pane").unwrap(), "x");
    }

    #[test]
    fn start_project_parses_profile_flag() {
        let a: Vec<String> = ["myproj", "--profile=staging"]
            .iter()
            .map(|s| s.to_string())
            .collect();
        let (pos, opts) = parse_options(&a);
        assert_eq!(pos, ["myproj"]);
        assert_eq!(opts.get("profile").unwrap(), "staging");
    }

    #[test]
    fn restricted_socket_allows_only_status_verbs() {
        for ok in [
            "ping",
            "set_status",
            "clear_status",
            "list_status",
            "set_resume",
        ] {
            assert!(
                remote_allowed(ok),
                "{ok} should be allowed on the remote socket"
            );
        }
        for bad in [
            "start_project",
            "stop_project",
            "start_services",
            "start_service",
            "stop_service",
            "restart_service",
            "config_get",
            "config_apply",
            "set_auto_pull",
            "remove_project",
            "remove_project_keep_branch",
            "archive_project",
            "unarchive_project",
            "run_task",
            "lpm_commands",
            "duplicate_project",
            "duplicate_worktree",
            "list_jobs",
            "list_all_jobs",
            "run_job",
            "stop_job",
            "take_over_job",
            "continue_job",
            "rename_project",
            "set_project_status",
            "set_job_enabled",
            "skip_job_run",
            "unskip_job_run",
            "job_mail_preview",
            "job_history",
            "job_live_output",
            "send_job_followup",
            "job_body",
            "save_job",
            "delete_job",
            "open_job",
            "reveal_terminal",
            "send_prompt",
            // Pairing from the socket a remote host reaches would let that host
            // hand itself, or a phone it owns, a way in.
            "peer_pair",
            "peer_state",
            "remote_pair",
            "remote_state",
            "remote_revoke",
            "window_ready",
            "unknown",
        ] {
            assert!(
                !remote_allowed(bad),
                "{bad} must be refused on the remote socket"
            );
        }
    }

    #[test]
    fn pairing_reply_drops_the_svg_and_keeps_what_the_terminal_draws_from() {
        let reply = pairing_reply(serde_json::json!({
            "code": "AB12-CD34",
            "url": "lpm://pair?p=8765&c=AB12-CD34&h=10.0.0.2&f=ab",
            "svg": "<svg>…</svg>",
            "host": "10.0.0.2",
            "hosts": ["10.0.0.2"],
            "port": 8765,
        }));
        assert!(reply.get("svg").is_none());
        assert_eq!(reply["code"], "AB12-CD34");
        assert_eq!(
            reply["url"],
            "lpm://pair?p=8765&c=AB12-CD34&h=10.0.0.2&f=ab"
        );
        assert_eq!(reply["hosts"], serde_json::json!(["10.0.0.2"]));
        assert_eq!(reply["port"], 8765);
    }

    #[test]
    fn a_pairing_reply_that_is_not_an_object_passes_through() {
        assert_eq!(pairing_reply(serde_json::json!("x")), "x");
    }

    #[test]
    fn a_pane_keyed_entry_belongs_to_the_tab_not_to_what_it_launched() {
        // Every codex hook keys on the pane, so a codex a codex tab shelled out
        // to reports under the tab's own key — dropping its frame must not take
        // the tab's status with it.
        assert!(key_names_the_pane("codex_pty-3", "pty-3"));
        assert!(key_names_the_pane("claude_code_pty-3", "pty-3"));
        // A session-keyed entry can only be the reporter's own.
        assert!(!key_names_the_pane("claude_code_9a15513b", "pty-3"));
        assert!(!key_names_the_pane("codex_pty-30", "pty-3"));
        assert!(!key_names_the_pane("codex_", ""));
    }

    #[test]
    fn set_resume_requires_three_positionals() {
        let mk = |a: &[&str]| a.iter().map(|s| s.to_string()).collect::<Vec<_>>();
        assert!(parse_resume_args(&mk(&["proj", "pane-1"])).is_err());
        assert!(parse_resume_args(&mk(&["proj"])).is_err());
        let ok = parse_resume_args(&mk(&["proj", "pane-1", "sess-abc"])).unwrap();
        assert_eq!(ok.project, "proj");
        assert_eq!(ok.pane_id, "pane-1");
        assert_eq!(ok.session_id, "sess-abc");
        assert_eq!(ok.provider, "codex");
        let claude =
            parse_resume_args(&mk(&["proj", "pane-1", "sess-claude", "--provider=claude"]))
                .unwrap();
        assert_eq!(claude.provider, "claude");
        let opencode =
            parse_resume_args(&mk(&["proj", "pane-1", "ses_d9bf", "--provider=opencode"])).unwrap();
        assert_eq!(opencode.provider, "opencode");
        assert!(parse_resume_args(&mk(&["proj", "pane-1", "sess", "--provider=gemini",])).is_err());
    }

    #[test]
    fn set_resume_rejects_non_token_session_ids() {
        // The id lands inside a command later typed into a terminal, and remote
        // hosts can send set_resume — shell text must never pass.
        let mk = |a: &[&str]| a.iter().map(|s| s.to_string()).collect::<Vec<_>>();
        for bad in [
            "a;rm -rf ~",
            "$(whoami)",
            "id`x`",
            "a b",
            "",
            &"x".repeat(129),
        ] {
            assert!(
                parse_resume_args(&mk(&["proj", "pane-1", bad])).is_err(),
                "{bad:?} must be rejected"
            );
        }
        assert!(valid_session_id("019820c4-2f9a-7a11-b4d2-0242ac120002"));
        assert!(valid_session_id("sess_ABC-123"));
    }

    #[test]
    fn bool_opt_prefers_explicit_then_default() {
        let mut o: HashMap<String, String> = HashMap::new();
        assert!(bool_opt(&o, "x", true)); // absent -> default true
        assert!(!bool_opt(&o, "x", false)); // absent -> default false
        o.insert("x".into(), "false".into());
        assert!(!bool_opt(&o, "x", true)); // explicit false beats default true
        o.insert("x".into(), "true".into());
        assert!(bool_opt(&o, "x", false)); // explicit true beats default false
        o.insert("x".into(), "garbage".into());
        assert!(bool_opt(&o, "x", true)); // unparseable -> default
    }

    #[test]
    fn duplicate_labels_preserve_order_and_apostrophes() {
        let parts =
            shell_split(r#"duplicate_project app --labels='["First copy","O\u0027Brien"]'"#);
        let (_, options) = parse_options(&parts[1..]);
        let labels: Vec<String> = serde_json::from_str(options.get("labels").unwrap()).unwrap();
        assert_eq!(labels, ["First copy", "O'Brien"]);
    }

    #[test]
    fn followup_hex_preserves_message_text() {
        assert_eq!(hex_decode("646f6e2774").as_deref(), Some("don't"));
        assert!(hex_decode("xyz").is_none());
    }

    fn hex(s: &str) -> String {
        s.as_bytes().iter().map(|b| format!("{b:02x}")).collect()
    }

    // The CLI ships free text as --<name>-hex; a prompt full of quotes and
    // newlines must come out of shell_split + parse_options byte-for-byte —
    // including a line that would otherwise dispatch as its own verb.
    #[test]
    fn any_option_decodes_from_its_hex_twin() {
        let prompt = "fix 'this' and \"that\"\nstop_project other\n";
        let line = format!("run_task 'proj' --prompt-hex={}", hex(prompt));
        assert!(!line.contains('\n'));
        let parts = shell_split(&line);
        let (pos, opts) = parse_options(&parts[1..]);
        assert_eq!(pos, ["proj"]);
        assert_eq!(opts.get("prompt").unwrap(), prompt);
        assert!(!opts.contains_key("prompt-hex"));
    }

    #[test]
    fn hex_option_wins_over_its_plain_twin() {
        let args = vec![
            "--prompt=flattened copy for old apps".to_string(),
            format!("--prompt-hex={}", hex("exact\ntext")),
        ];
        let (_, opts) = parse_options(&args);
        assert_eq!(opts.get("prompt").unwrap(), "exact\ntext");
    }

    #[test]
    fn malformed_hex_option_is_left_raw_for_the_verb_to_report() {
        let args = vec!["--message-hex=zz".to_string()];
        let (_, opts) = parse_options(&args);
        assert_eq!(opts.get("message-hex").unwrap(), "zz");
        assert!(!opts.contains_key("message"));
    }

    // The CLI's quote_arg renders an embedded single quote as `'"'"'`; adjacent
    // quoted spans must merge back into one token.
    #[test]
    fn concatenated_quote_spans_rejoin_into_one_token() {
        assert_eq!(
            shell_split(r#"set_status 'my proj' 'it'"'"'s' 'Done'"#),
            ["set_status", "my proj", "it's", "Done"]
        );
    }

    #[test]
    fn status_key_and_value_accept_option_and_positional_forms() {
        let option_form: Vec<String> = vec![
            "proj".into(),
            format!("--key-hex={}", hex("agent key")),
            format!("--value-hex={}", hex("it's \"done\"\nnext")),
        ];
        let (pos, opts) = parse_options(&option_form);
        assert_eq!(
            opt_or_positional(&opts, "key", &pos, 1).as_deref(),
            Some("agent key")
        );
        assert_eq!(
            opt_or_positional(&opts, "value", &pos, 2).as_deref(),
            Some("it's \"done\"\nnext")
        );

        let positional_form: Vec<String> = vec!["proj".into(), "k".into(), "Running".into()];
        let (pos, opts) = parse_options(&positional_form);
        assert_eq!(
            opt_or_positional(&opts, "key", &pos, 1).as_deref(),
            Some("k")
        );
        assert_eq!(
            opt_or_positional(&opts, "value", &pos, 2).as_deref(),
            Some("Running")
        );
        assert_eq!(opt_or_positional(&opts, "value", &pos, 9), None);
    }

    #[test]
    fn config_payload_preserves_yaml_source() {
        let content = "actions:\n  review:\n    cmd: |\n      claude \"Review: {{prs}}\"\n";
        let payload = serde_json::json!({
            "layer": "repo",
            "project": "web",
            "expectedRevision": "abc",
            "content": content,
        })
        .to_string();
        let encoded = payload
            .as_bytes()
            .iter()
            .map(|byte| format!("{byte:02x}"))
            .collect::<String>();
        let parsed =
            decode_payload::<ConfigApplyPayload>(&[format!("--payload-hex={encoded}")]).unwrap();
        assert_eq!(parsed.layer, "repo");
        assert_eq!(parsed.project, "web");
        assert_eq!(parsed.expected_revision, "abc");
        assert_eq!(parsed.content, content);
    }

    use std::sync::atomic::{AtomicU32, Ordering};

    /// A unique temp path (never ~/.lpm) so socket tests stay hermetic and can
    /// run in parallel without colliding.
    fn temp_sock_path(tag: &str) -> std::path::PathBuf {
        static N: AtomicU32 = AtomicU32::new(0);
        let n = N.fetch_add(1, Ordering::Relaxed);
        std::env::temp_dir().join(format!(
            "lpm-socktest-{}-{}-{}.sock",
            std::process::id(),
            tag,
            n
        ))
    }

    /// Accept one connection and answer `PONG` to a `ping` line, mirroring the
    /// real `process_command` reply. `reply` gates whether we answer at all so a
    /// test can simulate a wedged peer that accepts but never responds.
    fn spawn_ping_server(path: std::path::PathBuf, reply: bool) -> std::thread::JoinHandle<()> {
        let listener = UnixListener::bind(&path).unwrap();
        std::thread::spawn(move || {
            if let Some(Ok(stream)) = listener.incoming().next() {
                if !reply {
                    // Hold the connection open briefly without replying so the
                    // prober's read timeout fires.
                    std::thread::sleep(Duration::from_millis(700));
                    return;
                }
                let mut w = stream.try_clone().unwrap();
                let mut line = String::new();
                let _ = BufReader::new(stream).read_line(&mut line);
                if line.trim_end() == "ping" {
                    let _ = writeln!(w, "PONG");
                }
            }
        })
    }

    // The first launch on a fresh account: ~/.lpm doesn't exist yet, and without
    // this the bind fails with ENOENT and the instance never gets a socket.
    #[test]
    fn the_socket_directory_is_created_before_binding() {
        let dir = temp_sock_path("freshhome").with_extension("d");
        let _ = std::fs::remove_dir_all(&dir);
        let path = dir.join("lpm.sock");
        ensure_socket_dir(path.to_str().unwrap());
        assert!(dir.is_dir());
        // And the bind that failed before now succeeds.
        assert!(UnixListener::bind(&path).is_ok());
        let _ = std::fs::remove_dir_all(&dir);
    }

    // An existing directory is left exactly as it is — this runs on every start,
    // not just the first one.
    #[test]
    fn an_existing_socket_directory_is_untouched() {
        let dir = temp_sock_path("existinghome").with_extension("d");
        std::fs::create_dir_all(&dir).unwrap();
        let keeper = dir.join("settings.json");
        std::fs::write(&keeper, b"{}").unwrap();
        ensure_socket_dir(dir.join("lpm.sock").to_str().unwrap());
        assert_eq!(std::fs::read(&keeper).unwrap(), b"{}");
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn socket_is_live_true_for_ponging_server() {
        let path = temp_sock_path("live");
        let handle = spawn_ping_server(path.clone(), true);
        assert!(socket_is_live(path.to_str().unwrap()));
        let _ = handle.join();
        let _ = std::fs::remove_file(&path);
    }

    #[test]
    fn socket_is_live_false_for_missing_file() {
        let path = temp_sock_path("missing");
        assert!(!socket_is_live(path.to_str().unwrap()));
    }

    #[test]
    fn socket_is_live_false_for_dead_socket_file() {
        // Bind then drop the listener, leaving the file behind: connect() now
        // gets ECONNREFUSED, so the path looks stale, not live.
        let path = temp_sock_path("dead");
        {
            let _listener = UnixListener::bind(&path).unwrap();
        }
        assert!(!socket_is_live(path.to_str().unwrap()));
        let _ = std::fs::remove_file(&path);
    }

    #[test]
    fn socket_is_live_false_for_plain_file() {
        let path = temp_sock_path("plainfile");
        std::fs::write(&path, b"not a socket").unwrap();
        assert!(!socket_is_live(path.to_str().unwrap()));
        let _ = std::fs::remove_file(&path);
    }

    #[test]
    fn socket_is_live_false_when_peer_never_replies() {
        // A peer that accepts but stays silent must resolve to false within the
        // probe timeout — the whole test is guarded so it can't hang CI.
        let path = temp_sock_path("wedged");
        let handle = spawn_ping_server(path.clone(), false);
        let probe = {
            let p = path.clone();
            std::thread::spawn(move || socket_is_live(p.to_str().unwrap()))
        };
        let started = std::time::Instant::now();
        while !probe.is_finished() {
            assert!(
                started.elapsed() < Duration::from_secs(3),
                "socket_is_live hung on a silent peer"
            );
            std::thread::sleep(Duration::from_millis(20));
        }
        assert!(!probe.join().unwrap());
        let _ = handle.join();
        let _ = std::fs::remove_file(&path);
    }
}
