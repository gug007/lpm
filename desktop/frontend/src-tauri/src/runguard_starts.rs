// A service an automation run asks lpm to start runs in lpm's own pane, outside
// the run's processes, where it could do what the run is refused (answer the
// run's own question). So the panes lpm opens or reruns a service in for a run
// count as the run's (runguard.rs). Starting them stays allowed, since
// automations restart their servers.
use crate::sessionproto::PaneInfo;
use crate::socketsrv::parse_options;

/// A start a run asked for, with the project's panes from before it.
pub(crate) struct Starting {
    run: u64,
    session: String,
    service: Option<String>,
    restart: bool,
    before: Vec<PaneInfo>,
}

const STARTS: [&str; 4] = [
    "start_project",
    "start_services",
    "start_service",
    "restart_service",
];

/// For one of `STARTS` from a caller in a run, the panes as they are before lpm
/// starts anything.
pub(crate) fn before(verb: &str, args: &[String], peer: Option<u32>) -> Option<Starting> {
    if !STARTS.contains(&verb) {
        return None;
    }
    let (positional, _) = parse_options(args);
    let project = positional.first()?;
    let run = crate::runguard::run_of(peer)?;
    let session = crate::config::spawn_info(project).ok()?.session;
    let before = crate::sessions::panes_of(&session);
    Some(Starting {
        run,
        session,
        service: positional.get(1).cloned(),
        restart: verb == "restart_service",
        before,
    })
}

impl Starting {
    /// Counts the panes the start opened or ran a service in again as the run's.
    pub(crate) fn after(self) {
        let after = crate::sessions::panes_of(&self.session);
        let pids = started(&self.before, after, self.service.as_deref(), self.restart);
        crate::runguard::adopt(self.run, &pids);
    }
}

/// The live service panes that weren't there before, and the named service's
/// pane when it was restarted, or started again after its line had ended.
fn started(
    before: &[PaneInfo],
    after: Vec<PaneInfo>,
    service: Option<&str>,
    restart: bool,
) -> Vec<u32> {
    after
        .into_iter()
        .filter(|pane| !pane.service.is_empty() && pane.pid > 0)
        .filter(
            |pane| match before.iter().find(|b| b.id == pane.id && b.pid == pane.pid) {
                None => true,
                Some(was) => service == Some(pane.service.as_str()) && (restart || was.ended),
            },
        )
        .filter_map(|pane| u32::try_from(pane.pid).ok())
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn pane(id: &str, service: &str, pid: i64) -> PaneInfo {
        PaneInfo {
            id: id.into(),
            service: service.into(),
            pid,
            ..Default::default()
        }
    }

    #[test]
    fn panes_a_person_started_stay_theirs() {
        let web = pane("%1", "web", 11);
        let before = vec![web.clone(), pane("%2", "db", 12)];
        let after = || {
            vec![
                web.clone(),
                pane("%2", "db", 12),
                pane("%3", "api", 13),
                pane("%4", "", 14),
            ]
        };
        assert_eq!(started(&before, after(), Some("api"), false), vec![13]);
        assert_eq!(
            started(&before, after(), Some("web"), false),
            vec![13],
            "already running"
        );
        assert_eq!(started(&before, after(), None, false), vec![13]);
    }

    #[test]
    fn a_service_run_again_in_its_pane_counts() {
        let ended = PaneInfo {
            ended: true,
            ..pane("%1", "web", 11)
        };
        let after = || vec![pane("%1", "web", 11), pane("%2", "db", 12)];
        assert_eq!(
            started(&[ended, pane("%2", "db", 12)], after(), Some("web"), false),
            vec![11]
        );
        let running = [pane("%1", "web", 11), pane("%2", "db", 12)];
        assert_eq!(started(&running, after(), Some("db"), true), vec![12]);
        let respawned = vec![pane("%5", "web", 21), pane("%2", "db", 12)];
        assert_eq!(started(&running, respawned, Some("web"), true), vec![21]);
    }
}
