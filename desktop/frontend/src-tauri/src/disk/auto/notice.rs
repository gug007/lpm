//! What a cleanup lpm did by itself says once it's over, and that the disk is getting
//! full: a toast in the app, a banner while nobody is looking at it, and a
//! notification on the paired phones. A connected computer's shows here too, but
//! phones hear of it from that computer.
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
    say_done(app, &title, &body);
}

/// `name` was in use when someone asked to clean it, and isn't any more.
pub(in crate::disk) fn say_waited(app: &AppHandle, name: &str, freed: u64) {
    let free = crate::diskspace::machine_disk_space().map(|space| space.free);
    let body = format!(
        "Nothing was using {name} any more, so lpm cleaned it as you asked.{}",
        free_now(free)
    );
    say_done(app, &format!("Freed {}", size(freed)), &body);
}

fn say_done(app: &AppHandle, title: &str, body: &str) {
    let _ = app.emit(DONE_EVENT, json!({ "title": title, "body": body }));
    banner(app, NotificationEvent::DiskCleanup, title, body);
    crate::remote::push_disk_cleaned(app, title, body);
}

fn free_now(free: Option<u64>) -> String {
    free.map(|free| format!(" {} is free now.", size(free)))
        .unwrap_or_default()
}

pub(super) fn say_low(app: &AppHandle, free: u64, could_go: u64) {
    let body = format!(
        "{} is free. lpm can clean up about {} that comes back by itself.",
        size(free),
        size(could_go)
    );
    let _ = app.emit(LOW_EVENT, json!({ "title": LOW_TITLE, "body": body }));
    banner(app, NotificationEvent::DiskLow, LOW_TITLE, &body);
    crate::remote::push_disk_low(app, &size(free), &size(could_go));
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
    let mut groups: Vec<Group> = done.cleaned.iter().map(|gone| gone.group).collect();
    groups.sort_by_key(|group| group.rank());
    groups.dedup();
    let what: Vec<&str> = groups.into_iter().map(Group::word).collect();
    let (last, rest) = what.split_last()?;
    let what = if rest.is_empty() {
        last.to_string()
    } else {
        format!("{} and {last}", rest.join(", "))
    };
    let why = match done.urgent {
        true => "The disk was nearly full, so lpm didn't wait until you were away. It",
        false => "lpm",
    };
    Some((
        format!("Freed {}", size(freed)),
        format!(
            "{why} cleaned up {what} you hadn't used lately.{}",
            free_now(free)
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
