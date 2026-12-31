//! A service's `portConflict` at a start that has no dialog to ask in:
//! `lpm start`, `lpm service … start` and the phone. The desktop's own Start
//! applies it in the page, where `ask` has its dialog.
use crate::ports::{self, PortConflictInfo};
use crate::rt::AppHandle;
use crate::services::{self, ServiceState};
use tauri::Manager;

/// Refuses when a `fail` service's port is held and frees the port of a
/// `free` one, then starts. An `ask` port is left to the start check's words.
pub fn start_project(app: &AppHandle, name: &str, profile: &str) -> Result<(), String> {
    settle(
        app,
        &ports::check_port_conflicts(name.into(), profile.into()).unwrap_or_default(),
    )?;
    services::start_project(
        app.clone(),
        app.state::<ServiceState>(),
        name.into(),
        profile.into(),
    )
}

/// The same for chosen services and the ones they depend on.
pub fn start_services(app: &AppHandle, name: &str, services: Vec<String>) -> Result<(), String> {
    settle(app, &services_conflicts(app, name, services.clone()))?;
    services::start_project_with_services(
        app.clone(),
        app.state::<ServiceState>(),
        name.into(),
        services,
    )
}

/// The same for one service and the ones it depends on.
pub fn start_service(app: &AppHandle, name: &str, service: &str) -> Result<(), String> {
    let state = app.state::<ServiceState>();
    if !services::service_up(&state, name, service)? {
        settle(app, &services_conflicts(app, name, vec![service.into()]))?;
    }
    services::set_service_running(app, &state, name, service, true)
}

/// The phone's tap on a service: stops one that runs, starts any other.
pub fn toggle_service(app: &AppHandle, name: &str, service: &str) -> Result<(), String> {
    let state = app.state::<ServiceState>();
    if services::service_up(&state, name, service)? {
        return services::set_service_running(app, &state, name, service, false);
    }
    start_service(app, name, service)
}

/// The taken ports of services about to start and of what starts with them.
pub(crate) fn services_conflicts(
    app: &AppHandle,
    name: &str,
    services: Vec<String>,
) -> Vec<PortConflictInfo> {
    ports::check_port_conflicts_for_services(
        app.state::<ServiceState>(),
        name.into(),
        services,
    )
    .unwrap_or_default()
}

fn settle(app: &AppHandle, conflicts: &[PortConflictInfo]) -> Result<(), String> {
    if let Some(held) = refusal(conflicts) {
        return Err(held);
    }
    for c in conflicts.iter().filter(|c| frees(c)) {
        ports::resolve_port_conflict(app.clone(), app.state::<ServiceState>(), c.clone())?;
    }
    Ok(())
}

pub(crate) fn frees(c: &PortConflictInfo) -> bool {
    c.port_conflict == "free"
}

fn refusal(conflicts: &[PortConflictInfo]) -> Option<String> {
    let held: Vec<String> = conflicts
        .iter()
        .filter(|c| c.port_conflict == "fail")
        .map(|c| {
            format!(
                "{} can't start: port {} is in use by {} (portConflict: fail)",
                c.service, c.port, c.description
            )
        })
        .collect();
    (!held.is_empty()).then(|| held.join("\n"))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn held(service: &str, port: i64, policy: &str) -> PortConflictInfo {
        PortConflictInfo {
            service: service.into(),
            port,
            pid: 52643,
            process: "node".into(),
            lpm_project: String::new(),
            description: "node (PID 52643)".into(),
            port_conflict: policy.into(),
            folder: String::new(),
            started_at: 0,
        }
    }

    #[test]
    fn a_held_port_set_to_fail_refuses_the_start() {
        let conflicts = [held("web", 20410, "free"), held("api", 20411, "fail")];
        assert_eq!(
            refusal(&conflicts).as_deref(),
            Some("api can't start: port 20411 is in use by node (PID 52643) (portConflict: fail)")
        );
    }

    #[test]
    fn a_held_port_to_ask_about_or_free_does_not_refuse() {
        let conflicts = [
            held("web", 20410, "free"),
            held("api", 20411, ""),
            held("db", 20412, "ask"),
        ];
        assert_eq!(refusal(&conflicts), None);
    }

    #[test]
    fn only_a_port_set_to_free_is_freed_without_asking() {
        assert!(frees(&held("web", 20410, "free")));
        assert!(!frees(&held("web", 20410, "")));
        assert!(!frees(&held("web", 20410, "ask")));
        assert!(!frees(&held("web", 20410, "fail")));
    }
}
