// The time zone a computer's automations follow (jobs run by chrono::Local),
// told to a paired computer or a phone, whose editor shows the runs of an
// automation that lives here by this computer's clock.
use crate::peer::PeerEntry;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
pub(crate) struct TimeZone {
    /// "Europe/Berlin", whose clock changes the other end works out itself.
    /// Empty where this computer only knows how far from UTC it is.
    #[serde(default)]
    pub(crate) name: String,
    /// Minutes ahead of UTC right now, all there is to go by without a name.
    pub(crate) offset: i32,
}

/// The longest name in the tz database is 32 characters.
const MAX_NAME: usize = 64;
/// UTC+14 and UTC-12 are the furthest there are.
const MAX_OFFSET: i32 = 24 * 60;

pub(crate) fn here() -> TimeZone {
    TimeZone {
        name: name().unwrap_or_default(),
        offset: chrono::Local::now().offset().local_minus_utc() / 60,
    }
}

fn plausible(name: &str) -> bool {
    !name.is_empty()
        && name.len() <= MAX_NAME
        && name
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || matches!(b, b'/' | b'_' | b'-' | b'+'))
}

/// chrono::Local follows `TZ` where it's set, which the system's own zone
/// knows nothing of. A rule written out ("CET-1CEST") has no name to give.
fn name() -> Option<String> {
    #[cfg(unix)]
    if let Ok(tz) = std::env::var("TZ") {
        return named_by_env(&tz);
    }
    iana_time_zone::get_timezone()
        .ok()
        .filter(|name| plausible(name))
}

#[cfg(unix)]
fn named_by_env(tz: &str) -> Option<String> {
    let name = tz.strip_prefix(':').unwrap_or(tz);
    if name == "UTC" {
        return Some(name.to_string());
    }
    (plausible(name) && name.contains('/') && !name.starts_with('/')).then(|| name.to_string())
}

/// What `frame` says of its sender's time zone. None from a build that doesn't
/// send it.
pub(crate) fn reported(frame: &Value) -> Option<TimeZone> {
    let mut zone: TimeZone = serde_json::from_value(frame.get("hostTimeZone")?.clone()).ok()?;
    if !plausible(&zone.name) {
        zone.name.clear();
    }
    (zone.offset.abs() <= MAX_OFFSET).then_some(zone)
}

/// The computers an automation can run on, each with its time zone once known.
pub(crate) fn add_to(mut machines: Vec<Value>, peers: &[PeerEntry]) -> Vec<Value> {
    for machine in &mut machines {
        let zone = if machine["here"] == json!(true) {
            Some(here())
        } else {
            peers
                .iter()
                .find(|p| !p.host_id.is_empty() && machine["id"] == json!(p.host_id))
                .and_then(|p| p.time_zone.clone())
        };
        if let Some(zone) = zone {
            machine["timeZone"] = json!(zone);
        }
    }
    machines
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn this_computer_reports_the_offset_its_automations_run_by() {
        let zone = here();
        assert_eq!(
            zone.offset,
            chrono::Local::now().offset().local_minus_utc() / 60
        );
        assert_eq!(
            reported(&json!({ "hostTimeZone": zone.clone() })),
            Some(zone)
        );
    }

    #[test]
    fn an_older_build_reports_none_and_a_strange_name_is_dropped() {
        assert_eq!(reported(&json!({ "t": "ready" })), None);
        assert_eq!(
            reported(&json!({ "hostTimeZone": { "name": "UTC", "offset": 90_000 } })),
            None
        );
        let odd = json!({ "hostTimeZone": { "name": "<b>Berlin</b>", "offset": 60 } });
        assert_eq!(
            reported(&odd),
            Some(TimeZone {
                name: String::new(),
                offset: 60
            })
        );
    }

    #[cfg(unix)]
    #[test]
    fn a_zone_set_for_the_process_is_the_one_its_runs_follow() {
        assert_eq!(
            named_by_env(":Europe/Berlin").as_deref(),
            Some("Europe/Berlin")
        );
        assert_eq!(named_by_env("UTC").as_deref(), Some("UTC"));
        assert_eq!(named_by_env("CET-1CEST,M3.5.0,M10.5.0/3"), None);
        assert_eq!(named_by_env("/etc/localtime"), None);
        assert_eq!(named_by_env(""), None);
    }
}
