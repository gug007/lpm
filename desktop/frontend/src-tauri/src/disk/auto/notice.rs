//! What a cleanup lpm did by itself says once it's over, and that the disk is getting
//! full: a toast in the app, a banner while nobody is looking at it, and a
//! notification on the paired phones. A connected computer's shows here too, but
//! phones hear of it from that computer.
use super::plan::GB;
use super::Cleanup;
use crate::disk::sizes::Grew;
use crate::disk::{at_unix, outlook, Group};
use crate::notifychannels::NotificationEvent;
use crate::projectnotify::About;
use crate::rt::AppHandle;
use crate::statusnotify::{notify, should_notify};
use serde_json::{json, Value};
use std::time::SystemTime;
use tauri::{Emitter, Manager};

pub(crate) const DONE_EVENT: &str = "disk-auto-done";
/// The disk is getting full, and automatic cleanup is off or can't keep up.
pub(crate) const LOW_EVENT: &str = "disk-low";
/// A connected computer's, never forwarded on.
const PEER_DONE_EVENT: &str = "peer-disk-auto-done";
const PEER_LOW_EVENT: &str = "peer-disk-low";

pub(super) fn send(app: &AppHandle, done: &Cleanup) {
    let free = crate::diskspace::machine_disk_space().map(|space| space.free);
    if let Some((title, body)) = wording(done, free) {
        say_done(app, &title, &body, done.asked);
    } else if done.asked {
        let told = json!({ "title": NOTHING_YET, "body": FROM_NOW_ON, "asked": true });
        let _ = app.emit(DONE_EVENT, told);
    }
}

const NOTHING_YET: &str = "Nothing to clean yet";
const FROM_NOW_ON: &str =
    "lpm cleans up by itself from now on, once something wasn't used for a while.";

/// `name` was in use when someone asked to clean it, and isn't any more.
pub(in crate::disk) fn say_waited(app: &AppHandle, name: &str, freed: u64) {
    let free = crate::diskspace::machine_disk_space().map(|space| space.free);
    let body = format!(
        "Nothing was using {name} any more, so lpm cleaned it as you asked.{}",
        free_now(free)
    );
    say_done(app, &format!("Freed {}", size(freed)), &body, false);
}

/// Someone freed this much from their phone. Only the phones hear of it: one that
/// shows how it goes isn't told, and the word takes the place of the disk being low.
pub(in crate::disk) fn say_freed_from_phone(app: &AppHandle, freed: u64) {
    let free = crate::diskspace::machine_disk_space().map(|space| space.free);
    let body = free_now(free);
    crate::remote::push_disk_cleaned(app, &format!("Freed {}", size(freed)), body.trim_start());
}

/// `asked` takes the place of the alert someone answered.
fn say_done(app: &AppHandle, title: &str, body: &str, asked: bool) {
    let told = json!({ "title": title, "body": body, "asked": asked });
    let _ = app.emit(DONE_EVENT, told);
    banner(app, NotificationEvent::DiskCleanup, title, body);
    crate::remote::push_disk_cleaned(app, title, body);
}

fn free_now(free: Option<u64>) -> String {
    free.map(|free| format!(" {} is free now.", size(free)))
        .unwrap_or_default()
}

/// What makes room on a disk that is getting full.
pub(super) enum Help {
    /// Automatic cleanup is off, and one would free this much.
    ComesBack(u64),
    /// It's on and took all it may; its owner could still free this much.
    Waits(Option<u64>),
}

impl Help {
    fn wording(&self, on_a_phone: bool) -> String {
        const NOTHING_LEFT: &str = "Automatic cleanup has nothing left it may clean.";
        match (self, on_a_phone) {
            (Help::ComesBack(bytes), _) => format!(
                "lpm can clean up about {} that comes back by itself.",
                size(*bytes)
            ),
            (Help::Waits(None), _) => NOTHING_LEFT.into(),
            (Help::Waits(Some(bytes)), false) => {
                format!(
                    "{NOTHING_LEFT} {} more waits for your choice.",
                    size(*bytes)
                )
            }
            (Help::Waits(Some(bytes)), true) => format!(
                "{NOTHING_LEFT} Open Disk space there to choose from {} more.",
                size(*bytes)
            ),
        }
    }
}

/// A disk that is getting full.
pub(super) struct Low {
    pub free: u64,
    pub help: Help,
    pub full_in_days: Option<u64>,
    pub grew: Option<Grew>,
}

impl Low {
    /// "31 GB is free, and at this pace the disk is full in about 2 weeks. web grew
    /// most, by 12 GB since Monday."
    fn wording(&self, now: SystemTime) -> String {
        let mut said = format!("{} is free", size(self.free));
        if let Some(days) = self.full_in_days {
            let when = outlook::when(days);
            said += &format!(", and at this pace the disk is full {when}");
        }
        said += ".";
        if let Some(Grew { name, more, since }) = &self.grew {
            let since = day_name(*since, now);
            said += &format!(" {name} grew most, by {} since {since}.", size(*more));
        }
        said
    }
}

/// "yesterday", "Monday" within a week, else "December 3" (autoCleanup.ts).
fn day_name(at: u64, now: SystemTime) -> String {
    let day = |at: SystemTime| chrono::DateTime::<chrono::Local>::from(at).date_naive();
    let then = day(at_unix(at).unwrap_or(now));
    match (day(now) - then).num_days() {
        ..1 => "today".into(),
        1 => "yesterday".into(),
        2..7 => then.format("%A").to_string(),
        _ => then.format("%B %-d").to_string(),
    }
}

pub(super) fn say_low(app: &AppHandle, low: &Low) {
    let said = low.wording(SystemTime::now());
    let body = format!("{said} {}", low.help.wording(false));
    let is_off = matches!(low.help, Help::ComesBack(_));
    let told = json!({ "title": LOW_TITLE, "body": body, "automaticOff": is_off });
    let _ = app.emit(LOW_EVENT, told);
    banner(app, NotificationEvent::DiskLow, LOW_TITLE, &body);
    let there = format!("{said} {}", low.help.wording(true));
    crate::remote::push_disk_low(app, &there);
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
    let mut forwarded = json!({ "slug": slug, "title": title, "body": body });
    for key in ["asked", "automaticOff"] {
        if payload[key] == true {
            forwarded[key] = json!(true);
        }
    }
    let _ = app.emit(told, forwarded);
    banner(app, event, &title, body);
}

/// None when it freed nothing.
fn wording(done: &Cleanup, free: Option<u64>) -> Option<(String, String)> {
    let freed: u64 = done.cleaned.iter().map(|gone| gone.freed).sum();
    let mut groups: Vec<Group> = done.cleaned.iter().map(|gone| gone.group).collect();
    groups.sort_by_key(|group| group.rank());
    groups.dedup();
    // Caches go however lately they were used.
    let (used, unused): (Vec<Group>, Vec<Group>) = groups
        .into_iter()
        .partition(|group| *group == Group::Caches);
    let what = match (listed(unused), listed(used)) {
        (Some(unused), None) => format!("{unused} you hadn't used lately"),
        (Some(unused), Some(used)) => format!("{unused} you hadn't used lately, and {used}"),
        (None, used) => used?,
    };
    let why = match done.urgent {
        true => "The disk was nearly full, so lpm didn't wait until you were away. It",
        false => "lpm",
    };
    Some((
        format!("Freed {}", size(freed)),
        format!("{why} cleaned up {what}.{}", free_now(free)),
    ))
}

/// "build files and simulator pictures"; None without any.
fn listed(groups: Vec<Group>) -> Option<String> {
    let words: Vec<&str> = groups.into_iter().map(Group::word).collect();
    let (last, rest) = words.split_last()?;
    Some(match rest {
        [] => last.to_string(),
        rest => format!("{} and {last}", rest.join(", ")),
    })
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
            ..Cleanup::default()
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
            "lpm cleaned up build files you hadn't used lately, and download caches. 136 GB is free now."
        );
        let body = |groups: &[(Group, u64)]| wording(&cleaned(groups), None).unwrap().1;
        assert_eq!(
            body(&[(Group::Caches, GB)]),
            "lpm cleaned up download caches."
        );
        assert_eq!(
            body(&[(Group::Previews, GB), (Group::Build, GB)]),
            "lpm cleaned up build files and simulator pictures you hadn't used lately."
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
    fn a_disk_that_fills_up_is_told_with_when_and_why() {
        let now = SystemTime::now();
        let days_ago = |days: u64| super::super::now() - days * 24 * 60 * 60;
        let mut low = Low {
            free: 31 * GB,
            help: Help::ComesBack(GB),
            full_in_days: None,
            grew: None,
        };
        assert_eq!(low.wording(now), "31 GB is free.");
        low.full_in_days = Some(15);
        low.grew = Some(Grew {
            name: "web · core/target".into(),
            more: 12 * GB,
            since: days_ago(1),
        });
        assert_eq!(
            low.wording(now),
            "31 GB is free, and at this pace the disk is full in about 2 weeks. web · core/target grew most, by 12 GB since yesterday."
        );
        let day = day_name(days_ago(4), now);
        assert!(day.ends_with("day"), "{day}");
        let long_ago = day_name(days_ago(20), now);
        assert!(long_ago.split_once(' ').is_some(), "{long_ago}");
    }

    #[test]
    fn says_what_makes_room() {
        assert_eq!(
            Help::ComesBack(37 * GB).wording(false),
            "lpm can clean up about 37 GB that comes back by itself."
        );
        assert_eq!(
            Help::ComesBack(37 * GB).wording(true),
            Help::ComesBack(37 * GB).wording(false)
        );
        assert_eq!(
            Help::Waits(Some(60 * GB)).wording(false),
            "Automatic cleanup has nothing left it may clean. 60 GB more waits for your choice."
        );
        assert_eq!(
            Help::Waits(Some(60 * GB)).wording(true),
            "Automatic cleanup has nothing left it may clean. Open Disk space there to choose from 60 GB more."
        );
        assert_eq!(
            Help::Waits(None).wording(true),
            Help::Waits(None).wording(false)
        );
    }

    #[test]
    fn sizes_read_as_on_the_page() {
        assert_eq!(size(2 * GB), "2 GB");
        assert_eq!(size(250 * (GB / 1000)), "250 MB");
        assert_eq!(size(1_400 * GB), "1400 GB");
    }
}
