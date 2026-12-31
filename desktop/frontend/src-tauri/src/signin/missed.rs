// Sign-ins agents stopped waiting for. The card goes when its time runs out, so
// a notice stays in its place until the person closes it, with what the agent
// was after and a way to sign in for the next time. One a paired Mac's agent
// missed is shown here as well, as its card was.
use super::approval::Request;
use crate::missedlist::MissedList;
use crate::peerclient::PeerClientHub;
use crate::rt::AppHandle;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::time::Duration;
use tauri::{Emitter, Manager};

pub(crate) const MISSED_EVENT: &str = "signin-missed";

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub(crate) struct Missed {
    id: String,
    agent: String,
    /// The tab that asked, when lpm could tell and it's one here.
    #[serde(default)]
    pane: String,
    project: String,
    site: String,
    /// What it waited for: "asking", "code" or "signingIn".
    stage: String,
    minutes: u64,
    /// Unix seconds: when it stopped waiting.
    #[serde(default)]
    at: i64,
    /// The paired computer whose agent asked, empty for this one's.
    #[serde(default)]
    machine: String,
    /// Someone can sign the project's browser in from here: not a server's.
    sign_in: bool,
}

impl Missed {
    fn about(&self, machine: &str, project: &str, site: &str) -> bool {
        (&*self.machine, &*self.project, &*self.site) == (machine, project, site)
    }
}

static MISSED: MissedList<Missed> = MissedList::new();

fn keep(missed: Missed) {
    MISSED.keep(missed, |a, b| a.about(&b.machine, &b.project, &b.site));
}

/// Nobody answered `req` at `stage` in `waited`.
pub(super) fn note(app: &AppHandle, req: &Request, stage: &'static str, waited: Duration) {
    let missed = Missed {
        id: req.id.clone(),
        agent: req.agent.clone(),
        pane: req.pane.clone(),
        project: req.project.clone(),
        site: req.site.clone(),
        stage: stage.into(),
        minutes: waited.as_secs() / 60,
        at: chrono::Utc::now().timestamp(),
        machine: req.machine.clone(),
        sign_in: req.machine.is_empty(),
    };
    keep(missed.clone());
    // A server's was on the card of every Mac it asked, and each says so itself.
    if missed.sign_in {
        let _ = app.emit(MISSED_EVENT, &missed);
    } else {
        changed(app);
    }
}

/// The person answered `req`, which an agent asked before and nobody did.
pub(super) fn answered(app: &AppHandle, req: &Request) {
    drop_where(app, |m| m.about(&req.machine, &req.project, &req.site));
}

pub(crate) fn from_peer(app: &AppHandle, slug: &str, payload: &Value) {
    let Ok(mut missed) = serde_json::from_value::<Missed>(payload.clone()) else {
        return;
    };
    let Some(hub) = app.try_state::<PeerClientHub>() else {
        return;
    };
    missed.machine = hub.peer_alias(slug);
    missed.project = crate::projectnotify::peer_name(slug, &missed.project);
    if !missed.pane.is_empty() {
        missed.pane = crate::projectnotify::peer_name(slug, &missed.pane);
    }
    keep(missed);
    changed(app);
}

fn drop_where(app: &AppHandle, gone: impl Fn(&Missed) -> bool) {
    if MISSED.drop_where(gone) {
        changed(app);
    }
}

/// With no payload, so a Mac driving this one takes it for nothing new.
fn changed(app: &AppHandle) {
    let _ = app.emit(MISSED_EVENT, ());
}

#[tauri::command]
pub fn signin_missed() -> Vec<Missed> {
    MISSED.all()
}

/// The person closed the notice of request `id`.
#[tauri::command]
pub fn signin_missed_close(app: AppHandle, id: String) {
    drop_where(&app, |m| m.id == id);
}

#[cfg(test)]
mod tests {
    use super::*;

    fn missed(id: &str, project: &str, site: &str) -> Missed {
        Missed {
            id: id.into(),
            agent: "Codex".into(),
            pane: "pty-1".into(),
            project: project.into(),
            site: site.into(),
            stage: "asking".into(),
            minutes: 5,
            at: 0,
            machine: String::new(),
            sign_in: true,
        }
    }

    #[test]
    fn an_agent_that_keeps_asking_leaves_one_notice() {
        keep(missed("m1", "missed-shop", "linear.app"));
        keep(missed("m2", "missed-shop", "github.com"));
        keep(missed("m3", "missed-shop", "linear.app"));
        let ids: Vec<String> = signin_missed()
            .into_iter()
            .filter(|m| m.project == "missed-shop")
            .map(|m| m.id)
            .collect();
        MISSED.drop_where(|m| m.project == "missed-shop");
        assert_eq!(ids, ["m2", "m3"]);
    }

    #[test]
    fn a_change_with_no_payload_is_nobodys_missed_sign_in() {
        assert!(serde_json::from_value::<Missed>(Value::Null).is_err());
    }
}
