// A forward whose tunnel died with its connection. The project's terminals come
// back by themselves after a drop, so the page the user had open through the
// tunnel does too: on the local port it had, retried as patiently as they are.
use super::*;

const FIRST_WAIT: Duration = Duration::from_secs(2);
const LONGEST_WAIT: Duration = Duration::from_secs(30);

/// The forwards being brought back, by project. The poller leaves these ports
/// alone, or it would take them first, on a local port of its own choosing.
pub(super) type Reopening = Mutex<HashMap<String, Vec<PortForward>>>;

fn wait_before(attempt: u32) -> Duration {
    (FIRST_WAIT * (1 << attempt.min(4))).min(LONGEST_WAIT)
}

pub(super) fn note(state: &PortFwdState, project: &str, lost: PortForward) {
    let mut reopening = state.reopening.lock().unwrap();
    let list = reopening.entry(project.to_string()).or_default();
    list.retain(|pf| pf.remote_port != lost.remote_port);
    list.push(lost);
}

pub(super) fn is_reopening(state: &PortFwdState, project: &str, remote_port: u16) -> bool {
    let reopening = state.reopening.lock().unwrap();
    reopening
        .get(project)
        .is_some_and(|v| v.iter().any(|pf| pf.remote_port == remote_port))
}

fn forget(state: &PortFwdState, project: &str, remote_port: u16) {
    let mut reopening = state.reopening.lock().unwrap();
    if let Some(list) = reopening.get_mut(project) {
        list.retain(|pf| pf.remote_port != remote_port);
        if list.is_empty() {
            reopening.remove(project);
        }
    }
}

fn same_run(state: &PortFwdState, project: &str, epoch: u64) -> bool {
    !state.quitting.load(Ordering::SeqCst)
        && state.epochs.lock().unwrap().get(project).copied() == Some(epoch)
}

/// Blocks until the forward is back, or nobody wants it: the project stopped or
/// was removed, lpm is quitting, or the user forwarded the port again.
pub(super) fn run(app: &AppHandle, project: &str, lost: PortForward, epoch: u64) {
    let state = app.state::<PortFwdState>();
    for attempt in 0.. {
        std::thread::sleep(wait_before(attempt));
        if !same_run(&state, project, epoch) {
            return; // a stop forgot it already
        }
        if is_forwarded(&state, project, lost.remote_port)
            || !config::spawn_info(project).is_ok_and(|info| info.is_remote)
        {
            break;
        }
        let local_port = if ports::can_bind(i64::from(lost.local_port)) {
            lost.local_port
        } else {
            0
        };
        let remote_port = i64::from(lost.remote_port);
        let back = forward_impl(
            app,
            &state,
            project,
            remote_port,
            i64::from(local_port),
            epoch,
        );
        if let Ok(pf) = back {
            if pf.local_port != lost.local_port {
                let moved = AutoForwarded {
                    project: project.to_string(),
                    remote_port: pf.remote_port,
                    local_port: pf.local_port,
                };
                let _ = app.emit("port-auto-forwarded", moved);
            }
            break;
        }
    }
    if same_run(&state, project, epoch) {
        forget(&state, project, lost.remote_port);
        remember(&state);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn pf(local_port: u16, remote_port: u16) -> PortForward {
        PortForward {
            local_port,
            remote_port,
        }
    }

    fn record(state: &PortFwdState) -> crate::portforwardstore::Saved {
        on_record(
            &state.forwards.lock().unwrap(),
            &state.reopening.lock().unwrap(),
        )
    }

    #[test]
    fn waits_grow_to_half_a_minute_and_stay_there() {
        let waits: Vec<u64> = (0..7).map(|n| wait_before(n).as_secs()).collect();
        assert_eq!(waits, [2, 4, 8, 16, 30, 30, 30]);
        assert_eq!(wait_before(u32::MAX), LONGEST_WAIT);
    }

    #[test]
    fn a_stop_or_the_quit_ends_the_retries() {
        let state = PortFwdState::default();
        let epoch = armed_epoch(&state, "web");
        assert!(same_run(&state, "web", epoch));
        *state.epochs.lock().unwrap().get_mut("web").unwrap() += 1;
        assert!(!same_run(&state, "web", epoch));

        let epoch = armed_epoch(&state, "web");
        begin_quit(&state);
        assert!(!same_run(&state, "web", epoch));
    }

    #[test]
    fn a_forward_on_its_way_back_stays_on_record_and_off_the_suggestions() {
        let state = PortFwdState::default();
        note(&state, "web", pf(15432, 5432));
        note(&state, "web", pf(15432, 5432));
        assert!(is_reopening(&state, "web", 5432));
        assert!(!is_reopening(&state, "api", 5432));

        let saved = record(&state);
        let ports: Vec<_> = saved["web"]
            .iter()
            .map(|p| (p.local_port, p.remote_port))
            .collect();
        assert_eq!(ports, [(15432, 5432)]);

        forget(&state, "web", 5432);
        assert!(!is_reopening(&state, "web", 5432));
        assert!(record(&state).is_empty());
    }

    #[test]
    fn a_forward_that_is_back_is_recorded_once() {
        let state = PortFwdState::default();
        note(&state, "web", pf(15432, 5432));
        let live = Forward {
            id: 1,
            local_port: 5432,
            remote_port: 5432,
            pid: 0,
        };
        state
            .forwards
            .lock()
            .unwrap()
            .insert("web".into(), vec![live]);
        let saved = record(&state);
        let ports: Vec<_> = saved["web"]
            .iter()
            .map(|p| (p.local_port, p.remote_port))
            .collect();
        assert_eq!(ports, [(5432, 5432)]);
    }
}
