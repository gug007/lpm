//! What `lpm automations test-check` says of an automation an email starts: the
//! emails of the last 30 days its search finds.

use crate::config::Ctx;
use crate::error::RunError;
use crate::job::{ensure_ok, request_value_within, value_text};
use crate::job_runtime::{projects, verb_line, Target};
use crate::util::{day_and_time, now_millis};
use serde_json::Value;
use std::time::Duration;

/// Gmail is signed in to for each account, on the computer the automation runs on.
const WAIT: Duration = Duration::from_secs(75);

pub(crate) fn starts_from_mail(body: &serde_norway::Mapping) -> bool {
    let on = body.get("schedule").and_then(|s| s.get("on"));
    on.and_then(serde_norway::Value::as_str)
        .is_some_and(|on| on.eq_ignore_ascii_case("mailReceived"))
}

pub(crate) fn ask(ctx: &Ctx, target: &Target) -> Result<Value, RunError> {
    let project = projects(ctx, target)?
        .into_iter()
        .next()
        .unwrap_or_default();
    let line = verb_line("job_mail_preview", &project, &target.job_id, "");
    let mut reply = request_value_within(ctx, &line, WAIT)?;
    let mail = reply["mail"].take();
    ensure_ok(reply)?;
    Ok(mail)
}

pub(crate) fn print(mail: &Value) {
    for line in lines(mail, now_millis()) {
        println!("{line}");
    }
}

fn lines(mail: &Value, now_ms: i64) -> Vec<String> {
    let count = mail["count"].as_u64().unwrap_or(0);
    let mut out = vec![match count {
        0 => "no email from the last 30 days matches, so none would have started it".to_string(),
        1 => "1 email in the last 30 days matches".to_string(),
        n => format!("{n} emails in the last 30 days match"),
    }];
    let emails = mail["emails"].as_array().into_iter().flatten();
    out.extend(emails.map(|e| {
        let at = e["at"].as_i64().unwrap_or(0) / 1000;
        let (from, subject) = (value_text(e, "from"), value_text(e, "subject"));
        format!("  {}  {from}: {subject}", day_and_time(at, now_ms))
    }));
    let unchecked: Vec<&str> = mail["unchecked"]
        .as_array()
        .into_iter()
        .flatten()
        .filter_map(Value::as_str)
        .collect();
    if !unchecked.is_empty() {
        out.push(format!("couldn't check {}", unchecked.join(", ")));
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn the_newest_emails_follow_how_many_match() {
        let now = 1_797_000_000_000;
        let mail = json!({
            "count": 4,
            "emails": [{ "from": "Stripe", "subject": "Invoice INV-2043 is past due", "at": now - 1000 }],
            "unchecked": ["Support"],
        });
        let lines = lines(&mail, now);
        assert_eq!(lines[0], "4 emails in the last 30 days match");
        assert!(
            lines[1].ends_with("  Stripe: Invoice INV-2043 is past due"),
            "{}",
            lines[1]
        );
        assert_eq!(lines[2], "couldn't check Support");
    }

    #[test]
    fn nothing_found_says_so() {
        let none = json!({ "count": 0, "emails": [], "unchecked": [] });
        assert_eq!(
            lines(&none, 0),
            ["no email from the last 30 days matches, so none would have started it"]
        );
    }

    #[test]
    fn only_an_email_automation_looks_at_mail() {
        let body = |text: &str| serde_norway::from_str(text).unwrap();
        assert!(starts_from_mail(&body(
            "schedule: { on: mailReceived, search: x }"
        )));
        assert!(!starts_from_mail(&body("schedule: { on: ciFailed }")));
        assert!(!starts_from_mail(&body("schedule: { every: 6h }")));
    }
}
