//! `lpm project <name>` — gather and render everything about one project.

use crate::config::{self, Ctx, ResolvedAction, ResolvedProject};
use crate::config_problem;
use crate::error::{resolve_run_target, RunError};
use crate::project_text::{self, Shown};
use crate::service::service_status;
use crate::statussock::{self, StatusEntry};
use crate::term;
use crate::terminals::{self, HistoryEntry};
use crate::sessions::{self, Pane};
use crate::util::{now_millis, print_json, relative};
use crate::work_status::WorkStatus;
use serde_json::{json, Value};

const HISTORY_LIMIT: usize = 10;

// ---- entrypoint -------------------------------------------------------------

pub fn run(ctx: &Ctx, name: Option<&str>, as_json: bool, full: bool) -> Result<(), RunError> {
    let file_name = resolve_run_target(ctx, name)?;

    let project = config::resolve_project(ctx, &file_name)
        .map_err(|e| RunError::Internal(config_problem::behind(ctx, &file_name, &e).message()))?;

    // Live state.
    let session_running = sessions::session_exists(&project.session);
    let panes = if session_running {
        sessions::list_panes(&project.session)
    } else {
        Vec::new()
    };
    let blocked = !session_running && sessions::blocked();
    if blocked {
        eprintln!("lpm: {}", crate::control::BLOCKED);
    }
    // Status is keyed by LPM_PROJECT_NAME == the project file-name stem.
    let status = statussock::list_status(&ctx.socket_path(), &project.file_name);

    if as_json {
        // The heavy terminal history is only fetched (and emitted) for --full.
        let hist = if full {
            terminals::history(&ctx.terminals_path(), &project.file_name, HISTORY_LIMIT)
        } else {
            Vec::new()
        };
        let mut shown = render_json(
            &project,
            session_running,
            &panes,
            &hist,
            status.as_deref(),
            full,
        );
        if blocked {
            shown["blocked"] = json!(true);
        }
        print_json(&shown);
    } else {
        let style = term::stdout_style();
        let problem = config_problem::find(ctx, &file_name, local_root(&project));
        let profiles = config::profiles_in_order(ctx, &project);
        let shown = Shown {
            project: &project,
            running: session_running,
            panes: &panes,
            agents: status.as_deref(),
            problem: problem.as_ref(),
            profiles: &profiles,
        };
        let cols = style.on.then(term::width).flatten();
        print!("{}", project_text::render(&style, &shown, cols));
    }
    Ok(())
}

/// Where the project's repo is on this computer.
pub fn local_root(project: &ResolvedProject) -> Option<&str> {
    (!project.is_remote).then_some(project.root.as_str())
}

/// The service's pane, when its command has ended: the service isn't running,
/// whatever its session or port says.
fn ended_pane<'a>(panes: &'a [Pane], service: &str) -> Option<&'a Pane> {
    panes.iter().find(|pane| pane.ended && pane.service == service)
}

// ---- JSON rendering ---------------------------------------------------------

/// Full action shape (every resolved field). Used with `--full`.
fn action_json(a: &ResolvedAction) -> Value {
    json!({
        "name": a.name,
        "label": a.label,
        "emoji": a.emoji,
        "shortcut": a.shortcut,
        "cmd": a.cmd,
        "cwd": a.cwd,
        "ports": a.ports,
        "type": a.kind,
        "display": a.display,
        "confirm": a.confirm,
        "reuse": a.reuse,
        "position": a.position,
        "env": a.env,
        "children": a.children.iter().map(action_json).collect::<Vec<_>>(),
    })
}

/// Lean action shape: just what an agent needs to identify and run an entry.
fn lean_action_json(a: &ResolvedAction) -> Value {
    json!({
        "name": a.name,
        "label": a.label,
        "type": a.kind,
        "cmd": a.cmd,
        "children": a.children.iter().map(lean_action_json).collect::<Vec<_>>(),
    })
}

fn render_json(
    p: &ResolvedProject,
    session_running: bool,
    panes: &[Pane],
    hist: &[HistoryEntry],
    status: Option<&[StatusEntry]>,
    full: bool,
) -> Value {
    let now = now_millis();
    let started = sessions::started_services(panes);

    let services: Vec<Value> = p
        .services
        .iter()
        .map(|s| {
            let st = service_status(
                s.port,
                session_running,
                sessions::started(started.as_ref(), &s.name),
            );
            let ended = ended_pane(panes, &s.name);
            let mut o = json!({
                "name": s.name,
                "cmd": s.cmd,
                "cwd": s.cwd,
                "cwdResolved": config::resolve_cwd(&p.root, &s.cwd),
                "port": s.port,
                "portConflict": s.port_conflict,
                "env": s.env,
                "restartOnCrash": s.restart_on_crash,
                "running": st.running && ended.is_none(),
                "runningSource": if ended.is_some() { "exited" } else { st.source },
                "portListening": st.port_listening,
            });
            if let Some(pane) = ended {
                o["exitCode"] = json!(pane.code);
            }
            // env is the heaviest per-service field; drop it in the lean view.
            if !full {
                o.as_object_mut().unwrap().remove("env");
            }
            o
        })
        .collect();

    let panes_json: Vec<Value> = panes
        .iter()
        .map(|pane| {
            json!({
                "id": pane.id,
                "pid": pane.pid,
                "currentCommand": pane.current_command,
                "currentPath": pane.current_path,
                "title": pane.title,
                "ended": pane.ended,
            })
        })
        .collect();

    let history_json: Vec<Value> = hist
        .iter()
        .map(|h| {
            json!({
                "actionName": h.action_name,
                "label": h.label,
                "closedAt": h.closed_at,
                "closedRelative": relative(h.closed_at, now),
                "resumeCmd": h.resume_cmd,
                "startCmd": h.start_cmd,
            })
        })
        .collect();

    let agent_status = match status {
        None => Value::Null,
        Some(entries) => Value::Array(
            entries
                .iter()
                .map(|e| {
                    let mut status = json!({
                        "key": e.key,
                        "value": e.value,
                        "icon": e.icon,
                        "color": e.color,
                        "priority": e.priority,
                        "timestamp": e.timestamp,
                        "timestampRelative": relative(e.timestamp, now),
                        "agentPID": e.agent_pid,
                        "paneID": e.pane_id,
                    });
                    e.add_details(&mut status);
                    status
                })
                .collect(),
        ),
    };

    let map_action = |a: &ResolvedAction| {
        if full {
            action_json(a)
        } else {
            lean_action_json(a)
        }
    };
    let mut out = json!({
        "name": p.file_name,
        "session": p.session,
        "label": p.label,
        "root": p.display_root,
        "isRemote": p.is_remote,
        "parentName": p.parent_name,
        "worktree": p.worktree,
        "workStatus": p.work_status.as_ref().map(WorkStatus::json),
        "running": session_running,
        "panes": panes_json,
        "services": services,
        "profiles": p.profiles.iter().map(|(k, v)| json!({"name": k, "services": v})).collect::<Vec<_>>(),
        "terminals": p.terminals.iter().map(&map_action).collect::<Vec<_>>(),
        "actions": p.actions.iter().map(&map_action).collect::<Vec<_>>(),
        "agentStatus": agent_status,
    });
    // terminalHistory is a --full-only field.
    if full {
        out.as_object_mut()
            .unwrap()
            .insert("terminalHistory".into(), Value::Array(history_json));
    }
    out
}

#[cfg(test)]
pub mod tests {
    use super::*;

    pub fn empty_project() -> ResolvedProject {
        ResolvedProject {
            file_name: "lpm".into(),
            session: "lpm".into(),
            root: "/tmp/lpm".into(),
            display_root: "/tmp/lpm".into(),
            label: String::new(),
            is_remote: false,
            parent_name: String::new(),
            worktree: false,
            work_status: None,
            services: Vec::new(),
            profiles: Default::default(),
            terminals: Vec::new(),
            actions: Vec::new(),
        }
    }

    fn sample_action() -> ResolvedAction {
        let child = ResolvedAction {
            name: "child".into(),
            label: "Child".into(),
            emoji: String::new(),
            shortcut: String::new(),
            cmd: "echo child".into(),
            cwd: String::new(),
            ports: Vec::new(),
            kind: "terminal".into(),
            display: "header".into(),
            confirm: false,
            reuse: false,
            position: None,
            env: Default::default(),
            children: Vec::new(),
        };
        ResolvedAction {
            name: "deploy".into(),
            label: "Deploy".into(),
            emoji: "🚀".into(),
            shortcut: "d".into(),
            cmd: "./deploy.sh".into(),
            cwd: "backend".into(),
            ports: vec![3000],
            kind: "background".into(),
            display: "header".into(),
            confirm: true,
            reuse: false,
            position: Some(1.0),
            env: [("K".to_string(), "V".to_string())].into_iter().collect(),
            children: vec![child],
        }
    }

    pub fn project_with_content() -> ResolvedProject {
        let mut p = empty_project();
        p.services = vec![crate::config::ResolvedService {
            name: "web".into(),
            cmd: "npm run dev".into(),
            cwd: String::new(),
            port: 3000,
            port_conflict: String::new(),
            env: [("SECRET".to_string(), "x".to_string())]
                .into_iter()
                .collect(),
            depends_on: Vec::new(),
            ready: None,
            restart_on_crash: false,
        }];
        p.actions = vec![sample_action()];
        p
    }

    fn hist() -> Vec<HistoryEntry> {
        vec![HistoryEntry {
            action_name: "a".into(),
            closed_at: 1,
            label: "A".into(),
            resume_cmd: String::new(),
            start_cmd: String::new(),
        }]
    }

    #[test]
    fn lean_json_drops_env_history_and_uses_lean_actions() {
        let p = project_with_content();
        let v = render_json(&p, false, &[], &hist(), None, false);
        assert!(v.get("terminalHistory").is_none());
        let svc = &v["services"][0];
        assert!(svc.get("env").is_none());
        let act = &v["actions"][0];
        assert_eq!(act["name"], "deploy");
        assert_eq!(act["type"], "background");
        // Lean actions carry only name/label/type/cmd/children.
        assert!(act.get("env").is_none());
        assert!(act.get("emoji").is_none());
        assert!(act.get("ports").is_none());
        assert_eq!(act["children"][0]["name"], "child");
        assert!(act["children"][0].get("env").is_none());
    }

    #[test]
    fn full_json_keeps_env_and_history() {
        let p = project_with_content();
        let v = render_json(&p, false, &[], &hist(), None, true);
        assert!(v.get("terminalHistory").is_some());
        assert!(v["services"][0].get("env").is_some());
        let act = &v["actions"][0];
        assert!(act.get("env").is_some());
        assert_eq!(act["emoji"], "🚀");
        assert_eq!(act["ports"][0], 3000);
    }

    #[test]
    fn a_service_whose_command_ended_reads_as_exited_with_its_code() {
        let p = project_with_content();
        let panes: Vec<Pane> = serde_json::from_value(json!([
            {"id": "%1", "service": "web", "ended": true, "code": 1}
        ]))
        .unwrap();
        let v = render_json(&p, true, &panes, &[], None, false);
        assert_eq!(v["services"][0]["running"], false);
        assert_eq!(v["services"][0]["runningSource"], "exited");
        assert_eq!(v["services"][0]["exitCode"], 1);
    }

    #[test]
    fn a_portless_service_its_session_left_out_reads_as_stopped() {
        let mut p = project_with_content();
        p.services.push(crate::config::ResolvedService {
            name: "worker".into(),
            cmd: "node worker.js".into(),
            cwd: String::new(),
            port: 0,
            port_conflict: String::new(),
            env: Default::default(),
            depends_on: Vec::new(),
            ready: None,
            restart_on_crash: false,
        });
        let panes = |v| serde_json::from_value::<Vec<Pane>>(v).unwrap();

        let left_out = panes(json!([{"id": "%1", "service": "web"}]));
        let v = render_json(&p, true, &left_out, &[], None, false);
        assert_eq!(v["services"][1]["running"], false);
        assert_eq!(v["services"][1]["runningSource"], "stopped");

        let started =
            panes(json!([{"id": "%1", "service": "web"}, {"id": "%2", "service": "worker"}]));
        let v = render_json(&p, true, &started, &[], None, false);
        assert_eq!(v["services"][1]["running"], true);
        assert_eq!(v["services"][1]["runningSource"], "session");

        let unlabelled = panes(json!([{"id": "%1"}]));
        let v = render_json(&p, true, &unlabelled, &[], None, false);
        assert_eq!(v["services"][1]["running"], true);
    }

    #[test]
    fn remote_project_shows_its_ssh_dir_as_root_like_the_app() {
        let dir = tempfile::tempdir().unwrap();
        let ctx = Ctx {
            lpm_dir: dir.path().to_path_buf(),
            socket_override: None,
        };
        std::fs::create_dir_all(ctx.projects_dir()).unwrap();
        std::fs::write(
            ctx.project_path("api"),
            "ssh:\n  host: h\n  user: u\n  dir: \" ~/code/api \"\nservices:\n  api: run-api\n",
        )
        .unwrap();
        let p = config::resolve_project(&ctx, "api").unwrap();

        let v = render_json(&p, false, &[], &[], None, false);

        assert_eq!(v["root"], "~/code/api");
    }
}
