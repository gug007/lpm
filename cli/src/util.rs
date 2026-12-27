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

/// Print a JSON value to stdout: pretty on a TTY, compact single-line when piped
/// or redirected (same terminal gate as `Style`), so agents parsing the output
/// pay for the fewest tokens.
/// Everything piped in, for an argument given as `-`.
pub fn read_stdin() -> Result<String, crate::error::RunError> {
    let mut text = String::new();
    std::io::Read::read_to_string(&mut std::io::stdin(), &mut text)
        .map_err(|e| crate::error::RunError::Internal(format!("couldn't read the text from stdin: {e}")))?;
    Ok(text)
}

pub fn print_json(value: &Value) {
    println!("{}", format_json(value, std::io::stdout().is_terminal()));
}

/// The warnings there are, one to a line.
pub fn joined_warnings(warnings: &[Option<&str>]) -> Option<String> {
    let said: Vec<&str> = warnings.iter().copied().flatten().collect();
    (!said.is_empty()).then(|| said.join("\n"))
}

/// Current unix time in milliseconds (0 if the clock is before the epoch).
/// "1 file", "3 files".
pub fn files_count(n: u64) -> String {
    if n == 1 {
        "1 file".into()
    } else {
        format!("{n} files")
    }
}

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
    format!("{n}{unit} ago")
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
