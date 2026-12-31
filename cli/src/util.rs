//! Small shared helpers: time formatting and JSON output.

use serde_json::Value;
use std::io::IsTerminal;
use std::time::{SystemTime, UNIX_EPOCH};

/// Serialize a JSON value, pretty (indented) or compact (single line).
pub fn format_json(value: &Value, pretty: bool) -> String {
    let out = if pretty {
        serde_json::to_string_pretty(value)
    } else {
        serde_json::to_string(value)
    };
    out.unwrap_or_else(|_| "{}".into())
}

/// Everything piped in, for an argument given as `-`.
pub fn read_stdin() -> Result<String, crate::error::RunError> {
    let mut text = String::new();
    std::io::Read::read_to_string(&mut std::io::stdin(), &mut text)
        .map_err(|e| crate::error::RunError::Internal(format!("couldn't read the text from stdin: {e}")))?;
    Ok(text)
}

/// Print a JSON value to stdout: pretty on a TTY, compact single-line when piped
/// or redirected (same terminal gate as `Style`), so agents parsing the output
/// pay for the fewest tokens.
pub fn print_json(value: &Value) {
    println!("{}", format_json(value, std::io::stdout().is_terminal()));
}

/// The warnings there are, one to a line.
pub fn joined_warnings(warnings: &[Option<&str>]) -> Option<String> {
    let said: Vec<&str> = warnings.iter().copied().flatten().collect();
    (!said.is_empty()).then(|| said.join("\n"))
}

/// `text` in at most `room` characters, the last one "…" when some are left out.
pub fn cut(text: &str, room: usize) -> String {
    if text.chars().count() <= room {
        return text.to_string();
    }
    let kept: String = text.chars().take(room.saturating_sub(1)).collect();
    format!("{kept}…")
}

/// "a", "a and b", "a, b and c".
pub fn and_list<S: AsRef<str>>(items: &[S]) -> String {
    let items: Vec<&str> = items.iter().map(AsRef::as_ref).collect();
    match items.split_last() {
        Some((last, others)) if !others.is_empty() => format!("{} and {last}", others.join(", ")),
        _ => items.concat(),
    }
}

/// "1 file", "3 files".
pub fn files_count(n: u64) -> String {
    if n == 1 {
        "1 file".into()
    } else {
        format!("{n} files")
    }
}

/// Current unix time in milliseconds (0 if the clock is before the epoch).
pub fn now_millis() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as i64)
        .unwrap_or(0)
}

/// Human relative time for a past unix-millis timestamp, e.g. "3m ago".
pub fn relative(ts_ms: i64, now_ms: i64) -> String {
    if ts_ms <= 0 {
        return "unknown".into();
    }
    let secs = (now_ms - ts_ms) / 1000;
    if secs < 0 {
        return "in the future".into();
    }
    if secs < 10 {
        return "just now".into();
    }
    format!("{} ago", span(now_ms - ts_ms))
}

/// A stretch of time in its largest unit, e.g. "3h".
pub fn span(ms: i64) -> String {
    let secs = ms.max(0) / 1000;
    let (n, unit) = if secs < 60 {
        (secs, "s")
    } else if secs < 3600 {
        (secs / 60, "m")
    } else if secs < 86_400 {
        (secs / 3600, "h")
    } else if secs < 2_592_000 {
        (secs / 86_400, "d")
    } else if secs < 31_536_000 {
        (secs / 2_592_000, "mo")
    } else {
        (secs / 31_536_000, "y")
    };
    format!("{n}{unit}")
}

/// "45s", "4m", "2h 5m": what has elapsed, as the app's rows say it
/// (`shortDuration` in jobsFormat.ts).
pub fn short_duration(ms: i64) -> String {
    let mins = ms.max(0) / 60_000;
    match (mins / 60, mins % 60) {
        (0, 0) => span(ms),
        (0, mins) => format!("{mins}m"),
        (hours, 0) => format!("{hours}h"),
        (hours, mins) => format!("{hours}h {mins}m"),
    }
}

/// "47s", "21m 24s", "2h 5m": how long something took, as the app says it
/// (`formatDuration` in jobsFormat.ts).
pub fn took(secs: u64) -> String {
    match (secs / 3600, secs / 60 % 60, secs % 60) {
        (0, 0, secs) => format!("{secs}s"),
        (0, mins, 0) => format!("{mins}m"),
        (0, mins, secs) => format!("{mins}m {secs}s"),
        (hours, 0, _) => format!("{hours}h"),
        (hours, mins, _) => format!("{hours}h {mins}m"),
    }
}

/// "$1.83", as the app says it (`formatCost`).
pub fn cost(usd: f64) -> String {
    if usd < 0.005 {
        "<$0.01".into()
    } else {
        format!("${usd:.2}")
    }
}

/// "Dec 27 03:00" where the person is, with the year when it isn't this one.
pub fn day_and_time(at_secs: i64, now_ms: i64) -> String {
    let local = |secs: i64| {
        chrono::DateTime::from_timestamp(secs, 0).map(|at| at.with_timezone(&chrono::Local))
    };
    let (Some(at), Some(now)) = (local(at_secs), local(now_ms / 1000)) else {
        return at_secs.to_string();
    };
    let same_year = at.format("%Y").to_string() == now.format("%Y").to_string();
    at.format(if same_year { "%b %-d %H:%M" } else { "%b %-d %Y %H:%M" }).to_string()
}

/// Replace a leading `$HOME` with `~` for compact display of absolute paths.
pub fn shorten_home(path: &str) -> String {
    let Some(home) = dirs::home_dir() else {
        return path.to_string();
    };
    shorten_under(path, &home.to_string_lossy(), crate::config::HOME_SEPARATORS)
}

fn shorten_under(path: &str, home: &str, separators: &[char]) -> String {
    if path == home {
        return "~".to_string();
    }
    match path.strip_prefix(home) {
        Some(rest) if rest.starts_with(separators) => format!("~{rest}"),
        _ => path.to_string(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn relative_buckets() {
        let now = 1_000_000_000;
        assert_eq!(relative(now, now), "just now");
        assert_eq!(relative(now - 30_000, now), "30s ago");
        assert_eq!(relative(now - 5 * 60_000, now), "5m ago");
        assert_eq!(relative(now - 3 * 3_600_000, now), "3h ago");
        assert_eq!(relative(now - 2 * 86_400_000, now), "2d ago");
        assert_eq!(relative(0, now), "unknown");
    }

    #[test]
    fn times_and_costs_read_as_they_do_in_the_app() {
        let said: Vec<String> = [47, 60, 1284, 3600, 7500].map(took).into();
        assert_eq!(said, ["47s", "1m", "21m 24s", "1h", "2h 5m"]);
        let said: Vec<String> = [0.001, 0.0712, 1.8304].map(cost).into();
        assert_eq!(said, ["<$0.01", "$0.07", "$1.83"]);
        let said: Vec<String> = [500, 41 * 60_000, 7_200_000, 7_500_000].map(short_duration).into();
        assert_eq!(said, ["0s", "41m", "2h", "2h 5m"]);
    }

    #[test]
    fn a_day_has_its_year_only_when_that_is_another_one() {
        // Noon UTC on Jun 15 is the same day in every time zone but the last few.
        let june = 1_781_524_800;
        let same = day_and_time(june, (june + 86_400) * 1000);
        assert!(same.starts_with("Jun 15 ") || same.starts_with("Jun 16 "), "{same}");
        assert_eq!(same.len(), "Jun 15 12:00".len());
        assert!(day_and_time(june, (june + 366 * 86_400) * 1000).contains(" 2026 "));
    }

    #[test]
    fn shorten_under_collapses_only_the_home_directory_itself() {
        let unix = &['/'][..];
        assert_eq!(shorten_under("/Users/a", "/Users/a", unix), "~");
        assert_eq!(shorten_under("/Users/a/code", "/Users/a", unix), "~/code");
        assert_eq!(shorten_under("/Users/ab/code", "/Users/a", unix), "/Users/ab/code");
        assert_eq!(shorten_under("/srv/code", "/Users/a", unix), "/srv/code");

        let windows = &['/', '\\'][..];
        let home = r"C:\Users\a";
        assert_eq!(shorten_under(r"C:\Users\a\code", home, windows), r"~\code");
        assert_eq!(shorten_under(r"C:\Users\a\code", home, unix), r"C:\Users\a\code");
        assert_eq!(shorten_under(r"C:\Users\ab", home, windows), r"C:\Users\ab");
    }

    #[test]
    fn format_json_compact_vs_pretty() {
        let v = serde_json::json!({ "a": 1, "b": [2, 3] });
        let compact = format_json(&v, false);
        let pretty = format_json(&v, true);
        assert!(!compact.contains('\n'));
        assert_eq!(compact, r#"{"a":1,"b":[2,3]}"#);
        assert!(pretty.contains('\n'));
        assert!(pretty.contains("  "));
    }
}
