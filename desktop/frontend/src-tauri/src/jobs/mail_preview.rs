// What an automation that starts from an email would have started on lately,
// asked of the computer it runs on: that one holds the mail accounts.
use super::{events::EventKind, resolve_one, JobResolved, Schedule};
use crate::mail_preview::{mail_search_preview, MailPreview};
use crate::rt::AppHandle;
use serde_json::json;
use std::time::Duration;
use tauri::Manager;

const WAIT: Duration = Duration::from_secs(60);

/// The search and account of one that starts from an email.
fn wanted(job: &JobResolved) -> Option<(&str, &str)> {
    match &job.schedule {
        Schedule::Event(spec) if spec.kind == EventKind::MailReceived => {
            Some((&spec.search, &spec.account))
        }
        _ => None,
    }
}

/// None for an automation nothing in the mail starts.
pub(crate) fn of_job(
    app: &AppHandle,
    project: &str,
    id: &str,
) -> Result<Option<MailPreview>, String> {
    let job = resolve_one(project, id)?;
    let Some((search, account)) = wanted(&job) else {
        return Ok(None);
    };
    let first = job.machines.as_ref().and_then(|m| m.list.first());
    let elsewhere = first.filter(|id| **id != crate::peer::local_host_id());
    let Some(machine) = elsewhere else {
        return mail_search_preview(search.into(), account.into()).map(Some);
    };
    let hub = app.try_state::<crate::peerclient::PeerClientHub>();
    let found = hub.as_ref().and_then(|hub| {
        hub.paired_hosts()
            .into_iter()
            .find(|(id, _, _, up)| id == machine && *up)
            .map(|(_, slug, _, _)| (hub, slug))
    });
    let Some((hub, slug)) = found else {
        return Err("The computer it runs on isn't connected.".into());
    };
    let args = json!({ "search": search, "account": account });
    let found = hub.invoke_within(&slug, "mail_search_preview", args, WAIT)?;
    serde_json::from_value(found)
        .map(Some)
        .map_err(|e| e.to_string())
}
