//! Requests to copy files to or run a command on another computer that nobody
//! answered in time (agentapprove.rs). The question goes when its time runs out,
//! so a notice stays in its place until the person closes it, with who asked and
//! for what: the agent went on without it, or stopped.
use crate::agentapprove::{Request, What};
use crate::missedlist::MissedList;
use crate::rt::AppHandle;
use serde::Serialize;
use std::time::Duration;
use tauri::Emitter;

pub(crate) const MISSED_EVENT: &str = "agent-request-missed";

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct Missed {
    #[serde(flatten)]
    req: Request,
    minutes: u64,
}

static MISSED: MissedList<Missed> = MissedList::new();

/// The same tab after the same thing.
fn alike(a: &Request, b: &Request) -> bool {
    let same = match (&a.what, &b.what) {
        (What::Run { command: a, .. }, What::Run { command: b, .. }) => a == b,
        (
            What::Copy { from, to, .. },
            What::Copy {
                from: from_b,
                to: to_b,
                ..
            },
        ) => (from, to) == (from_b, to_b),
        _ => false,
    };
    same && (&a.pane, &a.project, &a.machine) == (&b.pane, &b.project, &b.machine)
}

fn keep(missed: Missed) {
    MISSED.keep(missed, |a, b| alike(&a.req, &b.req));
}

/// Nobody answered `req` in `waited`.
pub(crate) fn note(app: &AppHandle, req: &Request, waited: Duration) {
    keep(Missed {
        req: req.clone(),
        minutes: waited.as_secs() / 60,
    });
    let _ = app.emit(MISSED_EVENT, ());
}

/// The person answered `req`, which an agent asked before and nobody did.
pub(crate) fn answered(app: &AppHandle, req: &Request) {
    drop_where(app, |m| alike(&m.req, req));
}

fn drop_where(app: &AppHandle, gone: impl Fn(&Missed) -> bool) {
    if MISSED.drop_where(gone) {
        let _ = app.emit(MISSED_EVENT, ());
    }
}

#[tauri::command]
pub fn peer_agent_missed() -> Vec<Missed> {
    MISSED.all()
}

/// The person closed the notice of request `id`.
#[tauri::command]
pub fn peer_agent_missed_close(app: AppHandle, id: String) {
    drop_where(&app, |m| m.req.id == id);
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::agentapprove::Caller;

    fn missed(pane: &str, what: What) -> Missed {
        let who = Caller {
            tab: Some((pane.into(), 1)),
            agent: "Claude".into(),
        };
        Missed {
            req: Request::new(&who, "missed-app", "Studio", what, true),
            minutes: 5,
        }
    }

    fn run(command: &str) -> What {
        What::Run {
            command: command.into(),
            cwd: "Studio:~".into(),
            code: None,
            brings: Vec::new(),
            setup: None,
            parts: None,
        }
    }

    fn copy(from: &str) -> What {
        What::Copy {
            pulling: false,
            from: from.into(),
            to: "Studio:~/app".into(),
            files: 3,
            bytes: 9,
            sensitive: Vec::new(),
            replaces: false,
        }
    }

    #[test]
    fn an_agent_that_asks_again_leaves_one_notice() {
        for what in [run("pnpm test"), copy("dist"), run("ls"), run("pnpm test")] {
            keep(missed("pty-m1", what));
        }
        keep(missed("pty-m2", run("ls")));
        let mine = |m: &Missed| m.req.project == "missed-app";
        let kept: Vec<serde_json::Value> = peer_agent_missed()
            .iter()
            .filter(|m| mine(m))
            .map(|m| serde_json::to_value(m).unwrap())
            .collect();
        MISSED.drop_where(mine);
        let said: Vec<(&str, &str)> = kept
            .iter()
            .map(|m| {
                let what = m["command"].as_str().or(m["from"].as_str());
                (m["pane"].as_str().unwrap(), what.unwrap())
            })
            .collect();
        assert_eq!(
            said,
            [
                ("pty-m1", "dist"),
                ("pty-m1", "ls"),
                ("pty-m1", "pnpm test"),
                ("pty-m2", "ls")
            ]
        );
        assert_eq!(kept[0]["minutes"], 5);
        assert_eq!(kept[0]["machine"], "Studio");
    }
}
