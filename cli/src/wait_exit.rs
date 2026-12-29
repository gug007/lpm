//! The services `lpm wait` waits on whose command ended by itself. One that stays
//! that way isn't going to be ready, so the wait says which and stops there. Not
//! at once: a restart leaves its old exit on show for a moment. A service lpm
//! restarts on a crash is waited for as before.

use serde_json::{json, Value};
use std::collections::HashMap;
use std::time::{Duration, Instant};

const SETTLED: Duration = Duration::from_secs(2);

#[derive(Clone, Debug, PartialEq)]
pub struct Exited {
    pub service: String,
    pub code: i32,
    pub restarts: bool,
}

#[derive(Default)]
pub struct ExitWatch {
    since: HashMap<String, Instant>,
}

impl ExitWatch {
    /// Takes one poll's exits; true once a service has stayed ended too long to be
    /// restarting.
    pub fn gave_up(&mut self, exited: &[Exited], now: Instant) -> bool {
        let ended: Vec<&Exited> = exited.iter().filter(|e| !e.restarts).collect();
        self.since
            .retain(|service, _| ended.iter().any(|e| e.service == *service));
        ended.iter().any(|e| {
            let since = *self.since.entry(e.service.clone()).or_insert(now);
            now.duration_since(since) >= SETTLED
        })
    }
}

/// `api exited with code 1`, for each, and where to read why.
pub fn said(exited: &[Exited], project: &str) -> Option<String> {
    let first = exited.first()?;
    let each: Vec<String> = exited
        .iter()
        .map(|e| format!("{} exited with code {}", e.service, e.code))
        .collect();
    Some(format!(
        "{}\nsee `lpm logs {} -p {project}`",
        each.join(", "),
        first.service
    ))
}

pub fn to_json(exited: &[Exited]) -> Value {
    exited
        .iter()
        .map(|e| json!({ "service": e.service, "exitCode": e.code }))
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn exited(service: &str, restarts: bool) -> Exited {
        Exited {
            service: service.into(),
            code: 1,
            restarts,
        }
    }

    #[test]
    fn a_service_that_stays_ended_is_given_up_on_but_not_at_once() {
        let mut watch = ExitWatch::default();
        let start = Instant::now();
        let api = [exited("api", false)];
        assert!(!watch.gave_up(&api, start));
        assert!(!watch.gave_up(&api, start + Duration::from_millis(1900)));
        assert!(watch.gave_up(&api, start + SETTLED));
    }

    #[test]
    fn one_that_ran_again_starts_over() {
        let mut watch = ExitWatch::default();
        let start = Instant::now();
        let api = [exited("api", false)];
        assert!(!watch.gave_up(&api, start));
        assert!(!watch.gave_up(&[], start + Duration::from_secs(1)));
        assert!(!watch.gave_up(&api, start + SETTLED));
        assert!(watch.gave_up(&api, start + SETTLED * 2));
    }

    #[test]
    fn a_service_lpm_restarts_is_never_given_up_on() {
        let mut watch = ExitWatch::default();
        let start = Instant::now();
        let worker = [exited("worker", true)];
        assert!(!watch.gave_up(&worker, start));
        assert!(!watch.gave_up(&worker, start + SETTLED * 10));
    }

    #[test]
    fn every_exit_is_named_with_where_to_look() {
        assert_eq!(said(&[], "shop"), None);
        assert_eq!(
            said(&[exited("api", false), exited("web", false)], "shop").unwrap(),
            "api exited with code 1, web exited with code 1\nsee `lpm logs api -p shop`"
        );
        assert_eq!(
            to_json(&[exited("api", false)]),
            json!([{ "service": "api", "exitCode": 1 }])
        );
    }
}
