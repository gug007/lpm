//! A one-off run on Codex, Gemini or OpenCode (a commit message, PR text, a
//! branch name) that stopped because the agent's plan ran out. It fails as a
//! stop, like a Claude account's (aigen_limit.rs), so the window offers Claude
//! Code or another agent to write it, not the CLI's log.
use crate::claude_limit_stops::{Kind, StopView};
use chrono::{DateTime, Duration, NaiveDate, NaiveTime, TimeZone};
use regex::Regex;
use std::sync::LazyLock;

/// How the CLIs word a plan that ran out, lowercased: Codex's "You've hit your
/// usage limit", an API key's "insufficient_quota", Gemini's "exhausted your
/// daily quota".
const SIGNS: [&str; 5] = [
    "hit your usage limit",
    "usage_limit_reached",
    "insufficient_quota",
    "exhausted your daily quota",
    "quota exceeded",
];

/// The cause is among a failed run's last lines. Earlier ones echo the prompt,
/// whose diff may hold the same words.
const LAST_LINES: usize = 3;

/// Codex's reset: "try again at 6:52 PM" today, else "at Dec 9th, 2026 6:52 PM".
static TRY_AGAIN: LazyLock<Regex> = LazyLock::new(|| {
    Regex::new(
        r"(?i)try again at (?:([a-z]{3})[a-z]* (\d{1,2})(?:st|nd|rd|th)?,? (\d{4}) )?(\d{1,2}):(\d{2}) ?([ap]m)",
    )
    .expect("try-again pattern")
});

const MONTHS: [&str; 12] = [
    "jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec",
];

/// A failed run's error when its agent's plan ran out.
pub(crate) fn error(cli: &str, stderr: &str, stdout: &str) -> Option<String> {
    stop(cli, stderr, stdout, &chrono::Local::now()).map(crate::aigen_limit::stop_error)
}

fn stop<Tz: TimeZone>(
    cli: &str,
    stderr: &str,
    stdout: &str,
    now: &DateTime<Tz>,
) -> Option<StopView> {
    if cli == "claude" {
        return None;
    }
    let line = last_lines(stderr).chain(last_lines(stdout)).find(|line| {
        let line = line.to_ascii_lowercase();
        SIGNS.iter().any(|sign| line.contains(sign))
    })?;
    Some(StopView {
        kind: Kind::Limit,
        account: String::new(),
        account_label: name(cli).into(),
        window: None,
        model: None,
        resets_at: resets_at(line, now).unwrap_or(0),
        offer: None,
        first_free: None,
        agent: Some(cli.into()),
    })
}

fn last_lines(s: &str) -> impl Iterator<Item = &str> {
    s.lines()
        .rev()
        .map(str::trim)
        .filter(|l| !l.is_empty())
        .take(LAST_LINES)
}

fn name(cli: &str) -> &str {
    match cli {
        "codex" => "Codex",
        "gemini" => "Gemini",
        "opencode" => "OpenCode",
        other => other,
    }
}

fn resets_at<Tz: TimeZone>(line: &str, now: &DateTime<Tz>) -> Option<i64> {
    let c = TRY_AGAIN.captures(line)?;
    let num = |i| c.get(i).and_then(|m| m.as_str().parse::<u32>().ok());
    let pm = c[6].eq_ignore_ascii_case("pm");
    let time = NaiveTime::from_hms_opt(num(4)? % 12 + if pm { 12 } else { 0 }, num(5)?, 0)?;
    let date = match c.get(1) {
        Some(month) => {
            let month = MONTHS
                .iter()
                .position(|m| month.as_str().eq_ignore_ascii_case(m))?;
            NaiveDate::from_ymd_opt(num(3)? as i32, month as u32 + 1, num(2)?)?
        }
        None => now.date_naive(),
    };
    let at = now
        .timezone()
        .from_local_datetime(&date.and_time(time))
        .earliest()?;
    // A time with no date that has passed is tomorrow's.
    let at = if c.get(1).is_none() && at <= *now {
        at + Duration::days(1)
    } else {
        at
    };
    Some(at.timestamp())
}

#[cfg(test)]
mod tests {
    use super::*;
    use chrono::FixedOffset;
    use serde_json::Value;

    fn at(y: i32, mo: u32, d: u32, h: u32, mi: u32) -> DateTime<FixedOffset> {
        FixedOffset::east_opt(4 * 3600)
            .unwrap()
            .with_ymd_and_hms(y, mo, d, h, mi, 0)
            .unwrap()
    }

    fn reset(line: &str, now: DateTime<FixedOffset>) -> Option<i64> {
        resets_at(line, &now)
    }

    // `codex exec` on a Plus plan that ran out (codex-cli 0.174.0, exit 1).
    const CODEX_STDERR: &str = r#"Reading additional input from stdin...
OpenAI Codex v0.174.0
--------
workdir: /tmp/repo
model: gpt-5.6-luna
provider: openai
approval: on-request
sandbox: read-only
reasoning effort: high
reasoning summaries: none
session id: 01a250b0-f85f-7e03-bade-c54f87ad9dbe
--------
user
Write a commit message
2026-12-07T13:28:25.283845Z  WARN codex_mcp_startup: MCP server unavailable server_name="workos" reason="authentication required; sign in to the MCP server"
2026-12-07T13:28:26.286223Z ERROR rmcp::transport::worker: worker quit with fatal: Transport channel closed, when AuthRequired(AuthRequiredError { www_authenticate_header: "Bearer error=\"unauthorized\", error_description=\"Authorization needed\"" })
hook: SessionStart
hook: SessionStart Completed
hook: UserPromptSubmit
hook: UserPromptSubmit Completed
ERROR: You’ve hit your usage limit. Upgrade to Pro (https://chatgpt.com/explore/pro), visit https://chatgpt.com/settings/usage to purchase more credits or try again at 6:52 PM.
ERROR: You’ve hit your usage limit. Upgrade to Pro (https://chatgpt.com/explore/pro), visit https://chatgpt.com/settings/usage to purchase more credits or try again at 6:52 PM.
"#;

    #[test]
    fn a_codex_run_out_of_its_plan_fails_as_a_stop() {
        let err = crate::aigen::failed("codex", CODEX_STDERR, "");
        let stop = crate::aigen_limit::stop_in(&err).expect("a stop, got the raw log");
        assert_eq!(stop["agent"], "codex");
        assert_eq!(stop["accountLabel"], "Codex");
        assert_eq!(stop["kind"], "limit");
        assert!(stop["resetsAt"].as_i64().unwrap_or(0) > 0, "{stop}");
        assert!(stop.get("offer").is_none_or(Value::is_null));
    }

    #[test]
    fn codex_says_when_it_resets() {
        let now = at(2026, 12, 7, 17, 24);
        let today = "or try again at 6:52 PM.";
        assert_eq!(reset(today, now), Some(at(2026, 12, 7, 18, 52).timestamp()));
        let dated = "You've hit your usage limit. Try again at Dec 9th, 2026 9:05 AM.";
        assert_eq!(reset(dated, now), Some(at(2026, 12, 9, 9, 5).timestamp()));
        let past = "try again at 12:10 AM.";
        assert_eq!(reset(past, now), Some(at(2026, 12, 8, 0, 10).timestamp()));
        assert_eq!(
            reset("You've hit your usage limit. Try again later.", now),
            None
        );
    }

    #[test]
    fn a_limit_without_a_time_is_still_a_stop() {
        let now = at(2026, 12, 7, 17, 24);
        let v = stop(
            "codex",
            "ERROR: You've hit your usage limit. Try again later.",
            "",
            &now,
        )
        .expect("a stop");
        assert_eq!(v.resets_at, 0);
        assert_eq!(v.agent.as_deref(), Some("codex"));
    }

    #[test]
    fn the_words_in_the_echoed_diff_are_no_stop() {
        let now = at(2026, 12, 7, 17, 24);
        let echo = "user\n+ ERROR: You've hit your usage limit.\nhook: SessionStart\nhook: SessionStart Completed\nERROR: stream disconnected before completion";
        assert!(stop("codex", echo, "", &now).is_none());
    }

    #[test]
    fn gemini_out_of_quota_is_a_stop_and_claude_is_left_to_its_stream() {
        let now = at(2026, 12, 7, 17, 24);
        let gemini = "Error: You have exhausted your daily quota on this model.";
        assert_eq!(
            stop("gemini", gemini, "", &now).unwrap().account_label,
            "Gemini"
        );
        assert!(stop("claude", "You've hit your usage limit", "", &now).is_none());
    }
}
