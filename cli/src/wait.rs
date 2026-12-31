//! `lpm wait [project] [--service <name>] [--port <n>] [--agent] [--timeout <secs>]` —
//! block until a project / service / port is ready, or (with `--agent`, see
//! `waitagent`) until the project's AI agents settle. These modes poll
//! client-side (250ms) and never touch the app. A service with a `ready` check
//! is ready when that check passes, the same check the app gates its
//! dependents on; without one, its port listening (or its session) decides.

use crate::config::{self, Ctx};
use crate::error::{project_flag, resolve_run_target, RunError};
use crate::ready::{self, ReadyCheck};
use crate::service::{port_listening, service_status};
use crate::sessions::{self, Pane};
use crate::term;
use crate::util::now_millis;
use crate::wait_exit::{self, ExitWatch, Exited};
use serde_json::json;
use std::collections::HashSet;
use std::time::{Duration, Instant};

const POLL_INTERVAL: Duration = Duration::from_millis(250);

/// A declared service as `wait` sees it.
#[derive(Clone, Debug, PartialEq)]
struct WaitService {
    name: String,
    port: i64,
    cmd: String,
    ready: Option<ReadyCheck>,
    /// lpm starts it again after a crash (`restart: on-crash`).
    restarts: bool,
}

impl WaitService {
    fn exited(&self, state: &SessionState) -> Option<Exited> {
        let pane = state.panes.iter().find(|p| p.ended && p.service == self.name)?;
        Some(Exited {
            service: self.name.clone(),
            pane: pane.id.clone(),
            code: pane.code?,
            started: pane.started,
            restarts: self.restarts,
        })
    }

    fn satisfied(&self, session: &str, state: &SessionState) -> bool {
        if state.ended.contains(&self.name) {
            return false;
        }
        match &self.ready {
            Some(check) => {
                state.alive && ready::passes(&check.probe, session, &self.name, &self.cmd)
            }
            None => {
                let started = sessions::started(state.started.as_ref(), &self.name);
                service_status(self.port, state.alive, started).running
            }
        }
    }
}

/// A project's session as one poll tick finds it.
struct SessionState {
    alive: bool,
    /// The services whose command has ended in it.
    ended: HashSet<String>,
    panes: Vec<Pane>,
    /// The services it started, when its panes say.
    started: Option<HashSet<String>>,
}

/// What the poll loop watches. Built once, then probed each tick.
#[derive(Debug, PartialEq)]
enum Target {
    /// A specific TCP port must be listening.
    Port(i64),
    /// The session must exist and the service be ready: its `ready` check
    /// passes, or — without one — its port listens (portless services follow
    /// the session, per `service_status`).
    Service {
        session: String,
        service: WaitService,
    },
    /// The session must exist and every declared service with a `ready` check
    /// or a port be ready.
    Ready {
        session: String,
        services: Vec<WaitService>,
    },
}

impl Target {
    fn describe(&self) -> String {
        match self {
            Target::Port(p) => format!("port {p} to listen"),
            Target::Service { service, .. } => format!("service {:?} to be ready", service.name),
            Target::Ready { session, .. } => format!("project {session:?} to be ready"),
        }
    }

    /// What a crash keeps from getting ready.
    fn short<'a>(&'a self, project: &'a str) -> &'a str {
        match self {
            Target::Ready { .. } => project,
            _ => "it",
        }
    }

    /// Whether it's ready, and which of its services ended instead.
    fn look(&self) -> (bool, Vec<Exited>) {
        match self {
            Target::Port(p) => (port_listening(*p).unwrap_or(false), Vec::new()),
            Target::Service { session, service } => {
                let state = session_state(session);
                let exited = service.exited(&state).into_iter().collect();
                (service.satisfied(session, &state), exited)
            }
            Target::Ready { session, services } => {
                let state = session_state(session);
                let ready = state.alive && services.iter().all(|s| s.satisfied(session, &state));
                (ready, services.iter().filter_map(|s| s.exited(&state)).collect())
            }
        }
    }
}

fn session_state(session: &str) -> SessionState {
    let panes = sessions::list_panes_brief(session);
    SessionState {
        alive: !panes.is_empty(),
        ended: sessions::ended_services(&panes),
        started: sessions::started_services(&panes),
        panes,
    }
}

/// Decide what to wait on from the flags + the resolved project. Pure: takes
/// already-resolved data so it is unit-testable without a session daemon or a socket.
/// `services` is the declared list in declaration order.
fn select_target(
    port: Option<i64>,
    service: Option<&str>,
    session: &str,
    services: &[WaitService],
) -> Result<Target, String> {
    if let Some(p) = port {
        return Ok(Target::Port(p));
    }
    if let Some(name) = service {
        return match services.iter().find(|s| s.name == name) {
            Some(s) => Ok(Target::Service {
                session: session.to_string(),
                service: s.clone(),
            }),
            None => {
                let names: Vec<&str> = services.iter().map(|s| s.name.as_str()).collect();
                Err(format!(
                    "no service {name:?} in this project\ndeclared services: {}",
                    if names.is_empty() {
                        "(none)".to_string()
                    } else {
                        names.join(", ")
                    }
                ))
            }
        };
    }
    Ok(Target::Ready {
        session: session.to_string(),
        services: services
            .iter()
            .filter(|s| s.ready.is_some() || s.port > 0)
            .cloned()
            .collect(),
    })
}

#[allow(clippy::too_many_arguments)]
pub fn run(
    ctx: &Ctx,
    project: Option<&str>,
    service: Option<&str>,
    port: Option<i64>,
    agent: bool,
    timeout: i64,
    as_json: bool,
) -> Result<(), RunError> {
    if agent {
        return crate::waitagent::run(ctx, project, timeout, as_json);
    }

    // A bare `--port` wait needs no project; other modes resolve one.
    let (project, session, services) = if port.is_some() {
        (String::new(), String::new(), Vec::new())
    } else {
        let file_name = resolve_run_target(ctx, project)?;
        let p = config::resolve_project(ctx, &file_name).map_err(RunError::Internal)?;
        let session = p.session.clone();
        let services = p
            .services
            .iter()
            .map(|s| WaitService {
                name: s.name.clone(),
                port: s.port,
                cmd: s.cmd.clone(),
                ready: s.ready.as_ref().and_then(|r| r.resolve(s.port).ok()),
                restarts: s.restart_on_crash,
            })
            .collect();
        (file_name, session, services)
    };

    let target = select_target(port, service, &session, &services).map_err(RunError::NotFound)?;
    if port.is_none() && sessions::blocked() {
        return Err(crate::control::app_blocked());
    }
    let deadline = Duration::from_secs(timeout as u64);
    let start = Instant::now();
    let mut watch = ExitWatch::default();

    loop {
        let (ready, exited) = target.look();
        if ready {
            let ms = start.elapsed().as_millis() as u64;
            if as_json {
                crate::util::print_json(&json!({ "ok": true, "elapsedMs": ms }));
            } else {
                println!("ready after {:.1}s", start.elapsed().as_secs_f64());
            }
            return Ok(());
        }
        let gave_up = watch.gave_up(&exited, Instant::now(), now_millis());
        if gave_up || start.elapsed() >= deadline {
            let ms = start.elapsed().as_millis() as u64;
            let waiting_for = target.describe();
            let crashes = wait_exit::crashes(&exited, &watch);
            if as_json {
                crate::util::print_json(&json!({
                    "ok": false,
                    "elapsedMs": ms,
                    "waitingFor": waiting_for,
                    "reason": if gave_up { "exited" } else { "timeout" },
                    "exited": wait_exit::crashes_json(&crashes),
                }));
            }
            if gave_up {
                let at = project_flag(ctx, &project);
                return Err(RunError::Internal(wait_exit::crash_text(
                    &term::stderr_style(),
                    &crashes,
                    target.short(&project),
                    &at,
                )));
            }
            return Err(RunError::Internal(format!(
                "timed out after {timeout}s waiting for {waiting_for}{}",
                wait_exit::said(&exited, &project)
                    .map(|why| format!(": {why}"))
                    .unwrap_or_default()
            )));
        }
        std::thread::sleep(POLL_INTERVAL);
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::ready::Probe;

    fn svc(name: &str, port: i64, ready: Option<Probe>) -> WaitService {
        WaitService {
            name: name.to_string(),
            port,
            cmd: String::new(),
            ready: ready.map(|probe| ReadyCheck {
                probe,
                timeout: Duration::from_secs(30),
            }),
            restarts: false,
        }
    }

    fn svcs() -> Vec<WaitService> {
        vec![
            svc("web", 3000, None),
            svc("worker", 0, None),
            svc("db", 5432, None),
            svc("queue", 0, Some(Probe::Log("ready".into()))),
        ]
    }

    #[test]
    fn port_flag_wins_and_ignores_project() {
        let t = select_target(Some(8080), None, "sess", &svcs()).unwrap();
        assert_eq!(t, Target::Port(8080));
    }

    #[test]
    fn service_flag_selects_that_service_with_its_check() {
        let t = select_target(None, Some("db"), "sess", &svcs()).unwrap();
        assert_eq!(
            t,
            Target::Service {
                session: "sess".to_string(),
                service: svc("db", 5432, None),
            }
        );
        let t = select_target(None, Some("queue"), "sess", &svcs()).unwrap();
        assert!(matches!(t, Target::Service { service, .. } if service.ready.is_some()));
    }

    #[test]
    fn unknown_service_lists_declared() {
        let err = select_target(None, Some("ghost"), "sess", &svcs()).unwrap_err();
        assert!(err.contains("web") && err.contains("db"));
    }

    #[test]
    fn default_waits_on_ported_and_checked_services_only() {
        let t = select_target(None, None, "sess", &svcs()).unwrap();
        let Target::Ready { session, services } = t else {
            panic!("expected a project wait");
        };
        assert_eq!(session, "sess");
        let names: Vec<&str> = services.iter().map(|s| s.name.as_str()).collect();
        assert_eq!(names, ["web", "db", "queue"]);
    }

    #[test]
    fn a_service_whose_command_ended_is_never_ready() {
        let worker = svc("worker", 0, None);
        let state = |ended: &[&str], started: Option<&[&str]>| SessionState {
            alive: true,
            ended: ended.iter().map(|s| s.to_string()).collect(),
            panes: Vec::new(),
            started: started.map(|names| names.iter().map(|s| s.to_string()).collect()),
        };
        assert!(worker.satisfied("sess", &state(&[], None)));
        let ended = state(&["worker"], None);
        assert!(!worker.satisfied("sess", &ended));
        assert!(svc("web", 0, None).satisfied("sess", &ended));
    }

    #[test]
    fn a_portless_service_the_session_left_out_is_never_ready() {
        let worker = svc("worker", 0, None);
        let state = |started: &[&str]| SessionState {
            alive: true,
            ended: HashSet::new(),
            panes: Vec::new(),
            started: Some(started.iter().map(|s| s.to_string()).collect()),
        };
        assert!(!worker.satisfied("sess", &state(&["api"])));
        assert!(worker.satisfied("sess", &state(&["api", "worker"])));
    }
}
