//! A service's `portConflict` at a start that has no dialog to ask in:
//! `lpm start` and the phone's Start. The desktop's own Start applies it in
//! the page, where `ask` has its dialog.
use crate::ports::{self, PortConflictInfo};
use crate::rt::AppHandle;
use crate::services::{self, ServiceState};
use tauri::Manager;

/// Refuses when a `fail` service's port is held and frees the port of a
/// `free` one, then starts. An `ask` port is left to the start check's words.
pub fn start_project(app: &AppHandle, name: &str, profile: &str) -> Result<(), String> {
    let conflicts = ports::check_port_conflicts(name.into(), profile.into()).unwrap_or_default();
    if let Some(held) = refusal(&conflicts) {
        return Err(held);
    }
    for c in conflicts.iter().filter(|c| frees(c)) {
        ports::resolve_port_conflict(app.clone(), app.state::<ServiceState>(), c.clone())?;
    }
    services::start_project(
        app.clone(),
        app.state::<ServiceState>(),
        name.into(),
        profile.into(),
    )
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
