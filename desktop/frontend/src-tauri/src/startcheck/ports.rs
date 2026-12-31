//! A port something else holds, said where a start has no port dialog of its
//! own: `lpm start` and the phone's Start. The desktop asks in its dialog.
//! Not one that start frees by itself (`portConflict: free`).
use super::{StartItem, CAP};
use crate::config;
use crate::ports::PortConflictInfo;
use crate::rt::AppHandle;
use std::sync::mpsc;

/// check_start's findings and the taken ports, looked for side by side so the
/// ports never hold the rest back.
pub(crate) fn check(app: &AppHandle, name: &str, profile: &str) -> Vec<StartItem> {
    let (tx, rx) = mpsc::channel();
    let (n, p) = (name.to_string(), profile.to_string());
    std::thread::spawn(move || {
        let _ = tx.send(taken(&n, &p));
    });
    let mut found =
        super::check_start(app.clone(), name.into(), profile.into()).unwrap_or_default();
    found.extend(rx.recv_timeout(CAP).unwrap_or_default());
    found
}

/// The ports alone, for one service about to start with what it depends on.
pub(crate) fn check_service(app: &AppHandle, name: &str, service: &str) -> Vec<StartItem> {
    check_services(app, name, vec![service.into()])
}

pub(crate) fn check_services(
    app: &AppHandle,
    name: &str,
    services: Vec<String>,
) -> Vec<StartItem> {
    items(
        name,
        &crate::portpolicy::services_conflicts(app, name, services),
    )
}

fn taken(name: &str, profile: &str) -> Vec<StartItem> {
    items(
        name,
        &crate::ports::check_port_conflicts(name.into(), profile.into()).unwrap_or_default(),
    )
}

fn items(name: &str, conflicts: &[PortConflictInfo]) -> Vec<StartItem> {
    if conflicts.is_empty() {
        return vec![];
    }
    let original = config::original_of(name);
    let own_ports = config::peek_copy_ports(&original).is_some();
    conflicts
        .iter()
        .filter(|c| !crate::portpolicy::frees(c))
        .map(|c| {
            let sibling =
                !c.lpm_project.is_empty() && config::original_of(&c.lpm_project) == original;
            item(c, (sibling && !own_ports).then_some(original.as_str()))
        })
        .collect()
}

/// `shared_with`: the original whose copies all sit on its ports.
fn item(c: &PortConflictInfo, shared_with: Option<&str>) -> StartItem {
    let holder = if c.lpm_project.is_empty() {
        "process"
    } else {
        "project"
    };
    let own_ports = shared_with
        .map(|original| {
            format!(
                ", or set copyPorts: true in {}'s config so each copy runs on its own ports",
                config::project_display_name(original)
            )
        })
        .unwrap_or_default();
    let place = if c.folder.is_empty() {
        String::new()
    } else {
        format!(" It runs in {}.", c.folder)
    };
    StartItem {
        id: format!("port:{}:{}", c.service, c.port),
        kind: "port",
        title: format!("Port {} is in use by {}", c.port, c.description),
        detail: format!(
            "{} can't start on it. Stop that {holder} first{own_ports}.{place}",
            c.service
        ),
        action: None,
        command: None,
        started: false,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn held_by(lpm_project: &str, description: &str) -> PortConflictInfo {
        PortConflictInfo {
            service: "api".into(),
            port: 20410,
            pid: 52643,
            process: "node".into(),
            lpm_project: lpm_project.into(),
            description: description.into(),
            port_conflict: String::new(),
            folder: String::new(),
            started_at: 0,
        }
    }

    #[test]
    fn a_copy_on_its_originals_port_is_told_how_to_get_its_own() {
        let found = item(&held_by("shop", "lpm project \"shop\""), Some("shop"));
        assert_eq!(found.id, "port:api:20410");
        assert_eq!(found.kind, "port");
        assert_eq!(found.title, "Port 20410 is in use by lpm project \"shop\"");
        assert_eq!(
            found.detail,
            "api can't start on it. Stop that project first, or set copyPorts: true in shop's config so each copy runs on its own ports."
        );
        assert_eq!((found.action, found.command), (None, None));
    }

    #[test]
    fn anything_else_holding_it_is_named() {
        let project = item(&held_by("blog", "lpm project \"blog\""), None);
        assert_eq!(
            project.detail,
            "api can't start on it. Stop that project first."
        );
        let process = item(&held_by("", "node (PID 52643)"), None);
        assert_eq!(process.title, "Port 20410 is in use by node (PID 52643)");
        assert_eq!(
            process.detail,
            "api can't start on it. Stop that process first."
        );
        let mut placed = held_by("", "node (PID 52643)");
        placed.folder = "~/code/old-blog".into();
        assert_eq!(
            item(&placed, None).detail,
            "api can't start on it. Stop that process first. It runs in ~/code/old-blog."
        );
    }
}
