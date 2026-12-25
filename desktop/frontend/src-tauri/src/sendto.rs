// Where an automation's results are sent. "lpm" is the app itself — its toast,
// system notification and phone push; every other destination is an outside
// service that gets the run's report as a message. Adding one is a module that
// implements `Destination` plus an entry in `EXTERNAL`.
//
// A destination id is a service ("telegram") or one of its targets
// ("telegram:releases"); the bare service means its default target.

use crate::notifychannels::NotificationEvent;
use crate::rt::AppHandle;
use serde_json::{json, Value};
use std::sync::Arc;
use tauri::{Emitter, Manager};

pub const LPM: &str = "lpm";

/// What a destination is handed for one run.
pub struct Report {
    /// A glyph for how the run ended, for destinations that lead with one.
    pub mark: &'static str,
    /// One line naming the job and how the run ended.
    pub title: String,
    /// What the run reported, when it said anything.
    pub body: Option<String>,
    /// The question the run is waiting on, for destinations that can take an
    /// answer.
    pub asking: Option<Asking>,
    /// The run it's about, to say what a failed send lost.
    pub job: Option<JobNews>,
}

pub struct JobNews {
    pub project: String,
    pub job_id: String,
    /// `title` as lpm itself says it, without the quotes.
    pub news: String,
}

/// Why a send failed.
#[derive(Debug)]
pub struct SendError {
    /// In plain words, with the way out.
    pub reason: String,
    /// As the service said it.
    pub raw: String,
}

impl From<String> for SendError {
    fn from(text: String) -> Self {
        SendError {
            reason: text.clone(),
            raw: text,
        }
    }
}

/// A result couldn't be sent: shown here, and on the computers driving this one.
pub(crate) const FAILED_EVENT: &str = "send-to-failed";

pub struct Asking {
    pub project: String,
    pub job_id: String,
    pub ask: crate::jobs::askform::Ask,
}

pub trait Destination: Sync {
    fn id(&self) -> &'static str;
    fn label(&self) -> &'static str;
    /// `target` names one of the service's targets; None is its default.
    fn send(&self, target: Option<&str>, report: &Report) -> Result<(), SendError>;
}

static EXTERNAL: &[&dyn Destination] = &[&crate::telegram::Telegram];

/// "telegram:releases" → ("telegram", Some("releases")).
fn split(id: &str) -> (&str, Option<&str>) {
    match id.split_once(':') {
        Some((service, target)) => (service, Some(target)),
        None => (id, None),
    }
}

fn external(service: &str) -> Option<&'static dyn Destination> {
    EXTERNAL.iter().copied().find(|d| d.id() == service)
}

/// Whether lpm can send to `id` at all. A target is only checked for shape
/// here: whether it's still connected is for the send to find out.
pub fn is_known(id: &str) -> bool {
    match split(id) {
        (LPM, None) => true,
        (service, target) => external(service).is_some() && target.map_or(true, |t| !t.is_empty()),
    }
}

/// Hands the report to each outside destination in `ids`, each on its own
/// thread: a slow or unreachable service never holds up the scheduler or the
/// other destinations. A failed send is said in lpm, since the message it
/// carried would otherwise vanish without a word.
pub fn deliver(app: &AppHandle, ids: &[String], report: Report) {
    let report = Arc::new(report);
    for id in ids {
        let (service, target) = split(id);
        let Some(dest) = external(service) else {
            continue;
        };
        let target = target.map(str::to_string);
        let report = Arc::clone(&report);
        let app = app.clone();
        std::thread::spawn(move || {
            if let Err(e) = dest.send(target.as_deref(), &report) {
                let news = report.job.as_ref().map_or(&report.title, |j| &j.news);
                let payload = json!({
                    "destination": dest.label(),
                    "title": news,
                    "reason": e.reason,
                    "error": e.raw,
                    "jobId": report.job.as_ref().map(|j| &j.job_id),
                    "project": report.job.as_ref().map(|j| &j.project),
                });
                let _ = app.emit(FAILED_EVENT, &payload);
                banner(&app, &payload, "");
            }
        });
    }
}

fn banner(app: &AppHandle, failed: &Value, from: &str) {
    let text = |key: &str| failed[key].as_str().unwrap_or_default();
    let reason = failed["reason"].as_str().unwrap_or(text("error"));
    if crate::statusnotify::should_notify(
        app,
        NotificationEvent::Automation,
        crate::projectnotify::About::App,
    ) {
        crate::statusnotify::notify(
            app,
            &format!("Couldn't send to {}{from}", text("destination")),
            &format!("{} {reason}", text("title")),
        );
    }
}

/// A connected computer couldn't send a result: a server has nobody at it to
/// see a banner. The app shows the rest itself.
pub(crate) fn from_peer(app: &AppHandle, slug: &str, failed: &Value) {
    let Some(hub) = app.try_state::<crate::peerclient::PeerClientHub>() else {
        return;
    };
    if failed["destination"].is_string() {
        banner(app, failed, &format!(" from {}", hub.peer_alias(slug)));
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn knows_services_and_their_targets() {
        assert!(is_known("lpm"));
        assert!(is_known("telegram"));
        assert!(is_known("telegram:releases"));
        assert!(!is_known("telegram:"));
        assert!(!is_known("lpm:phone"));
        assert!(!is_known("fax"));
        assert!(!is_known("fax:office"));
    }
}
