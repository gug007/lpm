//! What an automatic cleanup says once it's over, and that the disk is getting
//! full: a toast in the app, and a banner while nobody is looking at it. A
//! connected computer's shows here too.
use super::plan::GB;
use super::{Cleanup, Group};
use crate::notifychannels::NotificationEvent;
use crate::projectnotify::About;
use crate::rt::AppHandle;
use crate::statusnotify::{notify, should_notify};
use serde_json::{json, Value};
use tauri::{Emitter, Manager};

pub(crate) const DONE_EVENT: &str = "disk-auto-done";
/// The disk is getting full, and automatic cleanup is off.
pub(crate) const LOW_EVENT: &str = "disk-low";
/// A connected computer's, never forwarded on.
const PEER_DONE_EVENT: &str = "peer-disk-auto-done";
const PEER_LOW_EVENT: &str = "peer-disk-low";

pub(super) fn send(app: &AppHandle, done: &Cleanup) {
    let free = crate::diskspace::machine_disk_space().map(|space| space.free);
    let Some((title, body)) = wording(done, free) else {
        return;
    };
    let _ = app.emit(DONE_EVENT, json!({ "title": title, "body": body }));
    banner(app, NotificationEvent::DiskCleanup, &title, &body);
}

pub(super) fn say_low(app: &AppHandle, free: u64, could_go: u64) {
    let body = format!(
        "{} is free. lpm can clean up about {} that comes back by itself.",
        size(free),
        size(could_go)
    );
    let _ = app.emit(LOW_EVENT, json!({ "title": LOW_TITLE, "body": body }));
    banner(app, NotificationEvent::DiskLow, LOW_TITLE, &body);
}

const LOW_TITLE: &str = "The disk is getting full";

fn banner(app: &AppHandle, event: NotificationEvent, title: &str, body: &str) {
    if should_notify(app, event, About::App) {
        notify(app, title, body);
    }
}

/// [`DONE_EVENT`] or [`LOW_EVENT`] of the connected computer `slug`.
pub(crate) fn from_peer(app: &AppHandle, slug: &str, name: &str, payload: &Value) {
    let Some(hub) = app.try_state::<crate::peerclient::PeerClientHub>() else {
        return;
    };
    let (Some(title), Some(body)) = (payload["title"].as_str(), payload["body"].as_str()) else {
        return;
    };
    let machine = crate::ignoredsync::machine_name(hub.inner(), slug);
    let title = format!("{title} on {machine}");
    let (told, event) = match name {
        LOW_EVENT => (PEER_LOW_EVENT, NotificationEvent::DiskLow),
        _ => (PEER_DONE_EVENT, NotificationEvent::DiskCleanup),
    };
    let _ = app.emit(told, json!({ "slug": slug, "title": title, "body": body }));
    banner(app, event, &title, body);
}

/// None when it freed nothing.
fn wording(done: &Cleanup, free: Option<u64>) -> Option<(String, String)> {
    let freed: u64 = done.cleaned.iter().map(|gone| gone.freed).sum();
    let what: Vec<&str> = [
        (Group::Build, "build files"),
        (Group::Runs, "old test runs"),
        (Group::Caches, "download caches"),
    ]
    .into_iter()
    .filter(|(group, _)| done.cleaned.iter().any(|gone| gone.group == *group))
    .map(|(_, name)| name)
    .collect();
    let (last, rest) = what.split_last()?;
    let what = if rest.is_empty() {
        last.to_string()
    } else {
        format!("{} and {last}", rest.join(", "))
    };
    let free = free.map(|free| format!(" {} is free now.", size(free)));
    let why = match done.urgent {
        true => "The disk was nearly full, so lpm didn't wait until you were away. It",
        false => "lpm",
    };
    Some((
        format!("Freed {}", size(freed)),
        format!(
            "{why} cleaned up {what} you hadn't used lately.{}",
            free.unwrap_or_default()
        ),
    ))
}

/// As the page says it (diskItems.ts).
fn size(bytes: u64) -> String {
    let gb = bytes as f64 / GB as f64;
    if gb >= 99.95 {
        format!("{gb:.0} GB")
    } else if gb >= 0.9995 {
        format!("{gb:.1} GB").replace(".0 ", " ")
    } else {
        format!("{} MB", bytes / (GB / 1000))
    }
}

#[cfg(test)]
mod tests {
    use super::super::Gone;
    use super::*;

    fn cleaned(items: &[(Group, u64)]) -> Cleanup {
        let gone = |(group, freed): &(Group, u64)| Gone {
            group: *group,
            name: "web".into(),
            freed: *freed,
        };
        Cleanup {
            started: 1,
            finished: Some(2),
            cleaned: items.iter().map(gone).collect(),
            urgent: false,
        }
    }

    #[test]
    fn says_what_went_and_how_much_is_free() {
        let done = cleaned(&[
            (Group::Caches, GB),
            (Group::Build, 10 * GB),
            (Group::Build, 14 * GB / 10),
        ]);
        let (title, body) = wording(&done, Some(136 * GB)).unwrap();
        assert_eq!(title, "Freed 12.4 GB");
        assert_eq!(
            body,
            "lpm cleaned up build files and download caches you hadn't used lately. 136 GB is free now."
        );
    }

    #[test]
    fn says_why_it_came_while_someone_was_there() {
        let done = Cleanup {
            urgent: true,
            ..cleaned(&[(Group::Build, 8 * GB)])
        };
        let (_, body) = wording(&done, Some(21 * GB)).unwrap();
        assert_eq!(
            body,
            "The disk was nearly full, so lpm didn't wait until you were away. It cleaned up build files you hadn't used lately. 21 GB is free now."
        );
    }

    #[test]
    fn says_nothing_when_nothing_went() {
        assert_eq!(wording(&cleaned(&[]), Some(GB)), None);
    }

    #[test]
    fn sizes_read_as_on_the_page() {
        assert_eq!(size(2 * GB), "2 GB");
        assert_eq!(size(250 * (GB / 1000)), "250 MB");
        assert_eq!(size(1_400 * GB), "1400 GB");
    }
}
