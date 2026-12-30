// The time until a limit resets, "(2h 14m)", after its percentage.

/// Claude Code sends the reset as Unix seconds. Prints nothing without one, or
/// once it has passed.
pub(super) const STATUSLINE_LEFT_FN: &str = r##"left() {
    s=$(jqr ".rate_limits.${1}.resets_at | numbers | . - now | round")
    [ "${s:-0}" -gt 0 ] || return 0
    m=$(( (s + 30) / 60 )); [ "$m" -gt 0 ] || m=1
    h=$((m / 60)) d=$((m / 1440))
    if [ "$d" -gt 0 ]; then
        h=$((h % 24)); t="${d}d"; [ "$h" -gt 0 ] && t="$t ${h}h"
    elif [ "$h" -gt 0 ]; then
        m=$((m % 60)); t="${h}h"; [ "$m" -gt 0 ] && t="$t ${m}m"
    else
        t="${m}m"
    fi
    printf ' %s(%s)%s' "$DIM" "$t" "$RESET"
}
"##;

/// What follows the percentage of the limit Claude Code calls `window`.
pub(super) fn reset_suffix(window: &str, on: bool) -> String {
    if on {
        format!("$(left {window})")
    } else {
        String::new()
    }
}

#[cfg(test)]
mod tests {
    use super::super::*;
    use crate::hooks::test_support::posix_sh;

    fn run(shell: &str, spec: &CustomSpec, five: Option<i64>, seven: Option<i64>) -> String {
        use std::io::Write;
        let now = crate::agent_limits::now_secs();
        let window = |used: u32, left: Option<i64>| match left {
            Some(left) => serde_json::json!({ "used_percentage": used, "resets_at": now + left }),
            None => serde_json::json!({ "used_percentage": used }),
        };
        let payload = serde_json::json!({
            "rate_limits": { "five_hour": window(34, five), "seven_day": window(62, seven) },
        });
        let dir = tempfile::tempdir().unwrap();
        let script = dir.path().join("line.sh");
        std::fs::write(&script, build_custom_statusline(spec).unwrap()).unwrap();
        let mut child = std::process::Command::new(shell)
            .arg(&script)
            .stdin(std::process::Stdio::piped())
            .stdout(std::process::Stdio::piped())
            .stderr(std::process::Stdio::piped())
            .spawn()
            .unwrap();
        child
            .stdin
            .take()
            .unwrap()
            .write_all(payload.to_string().as_bytes())
            .unwrap();
        let out = child.wait_with_output().unwrap();
        assert_eq!(String::from_utf8_lossy(&out.stderr), "");
        String::from_utf8_lossy(&out.stdout)
            .replace("\u{1b}[0m", "")
            .replace("\u{1b}[2m", "")
    }

    fn spec(style: &str) -> CustomSpec {
        CustomSpec {
            segments: vec![seg("five"), seg("seven")],
            meter_style: style.into(),
            reset_times: true,
            icons: false,
            ..default_custom_spec()
        }
    }

    const MIN: i64 = 60;
    const HOUR: i64 = 60 * MIN;
    const DAY: i64 = 24 * HOUR;

    #[test]
    fn both_limits_end_with_the_time_until_their_reset() {
        let mut shells = vec![posix_sh()];
        // On Windows a bare `bash` is WSL's, not the Git Bash the line runs in.
        if cfg!(unix) {
            shells.extend(["bash", "zsh", "dash"].into_iter().filter_map(which));
        }
        for shell in &shells {
            for style in METER_STYLES {
                let text = run(
                    shell,
                    &spec(style),
                    Some(2 * HOUR + 14 * MIN),
                    Some(3 * DAY),
                );
                assert!(text.contains("34% (2h 14m)"), "{shell} {style}: {text:?}");
                assert!(text.ends_with("62% (3d)"), "{shell} {style}: {text:?}");
            }
        }
    }

    #[test]
    fn a_time_reads_as_lpm_writes_it_everywhere_else() {
        let left = |secs| run(&posix_sh(), &spec("percent"), Some(secs), None);
        assert!(left(20).contains("34% (1m)"));
        assert!(left(9 * MIN).contains("34% (9m)"));
        assert!(left(2 * HOUR).contains("34% (2h)"));
        assert!(left(3 * DAY + 5 * HOUR + 10 * MIN).contains("34% (3d 5h)"));
    }

    #[test]
    fn a_limit_with_no_reset_ahead_keeps_its_percentage_alone() {
        let text = run(&posix_sh(), &spec("percent"), Some(-HOUR), None);
        assert!(text.contains("34%") && text.ends_with("62%"), "{text:?}");
        assert!(!text.contains('('), "{text:?}");
    }

    #[test]
    fn a_line_saved_before_the_switch_is_written_as_it_was() {
        let saved = r#"{"segments":[{"id":"five"}],"separator":"·","meterStyle":"bar"}"#;
        let old: CustomSpec = serde_json::from_str(saved).unwrap();
        assert!(!old.reset_times);
        let source = build_custom_statusline(&old).unwrap();
        assert!(!source.contains("left"), "{source}");
        let ctx_only = CustomSpec {
            segments: vec![seg("ctx")],
            ..spec("bar")
        };
        assert!(!build_custom_statusline(&ctx_only)
            .unwrap()
            .contains("left()"));
    }

    fn which(shell: &str) -> Option<String> {
        crate::sys::which(shell).then(|| shell.to_string())
    }
}
