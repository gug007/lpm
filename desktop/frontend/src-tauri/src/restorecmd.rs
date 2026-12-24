//! Rewrites a button's command so its tab can come back to the same
//! conversation after a restart.

/// `cmd`'s words as a shell parts them: a space inside quotes or after a
/// backslash doesn't end one.
fn words(cmd: &str) -> Vec<&str> {
    let mut words = Vec::new();
    let mut start = None;
    let mut quote = None;
    let mut escaped = false;
    for (at, c) in cmd.char_indices() {
        if c.is_whitespace() && quote.is_none() && !escaped {
            words.extend(start.take().map(|from: usize| &cmd[from..at]));
            continue;
        }
        start.get_or_insert(at);
        match (escaped, quote, c) {
            (true, ..) => escaped = false,
            (_, None | Some('"'), '\\') => escaped = true,
            (_, None, '"' | '\'') => quote = Some(c),
            (_, Some(open), _) if open == c => quote = None,
            _ => {}
        }
    }
    words.extend(start.map(|from| &cmd[from..]));
    words
}

/// (startCmd, resumeCmd). Known recipe: claude --session-id/--resume <uuid>.
/// Unknown programs return an empty resumeCmd (not persisted). Codex is NOT
/// handled here — it has no launch-time session id; its resumeCmd is assigned
/// after the fact from the SessionStart hook -> socketsrv `set_resume` ->
/// provider-aware `agent-session` event (see hooks/ and useTerminals.ts).
pub fn resolve(cmd: &str) -> (String, String) {
    let words = words(cmd);
    // The program is the first word that isn't a `KEY=value` in front of it.
    match words.iter().position(|word| !word.contains('=')) {
        Some(at) if words[at] == "claude" => {
            let id = uuid::Uuid::new_v4().to_string();
            let with = |flag: &str| {
                let (program, options) = words.split_at(at + 1);
                [program, &[flag, &id], options].concat().join(" ")
            };
            (with("--session-id"), with("--resume"))
        }
        _ => (cmd.to_string(), String::new()),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn resolved(cmd: &str) -> (String, String) {
        let (start, resume) = resolve(cmd);
        let id = start
            .split_whitespace()
            .skip_while(|word| *word != "--session-id")
            .nth(1)
            .unwrap_or_default()
            .to_string();
        let plain = |s: String| match id.as_str() {
            "" => s,
            id => s.replace(id, "ID"),
        };
        (plain(start), plain(resume))
    }

    #[test]
    fn claude_keeps_its_options_in_both_commands() {
        assert_eq!(
            resolved("claude --model opus --permission-mode plan"),
            (
                "claude --session-id ID --model opus --permission-mode plan".into(),
                "claude --resume ID --model opus --permission-mode plan".into()
            )
        );
        assert_eq!(
            resolved("claude\n  --model  opus\n").1,
            "claude --resume ID --model opus"
        );
    }

    #[test]
    fn a_quoted_value_in_front_is_one_word() {
        assert_eq!(
            resolved(r#"API=1 RELEASE="Spring  2027" claude --permission-mode plan"#).1,
            r#"API=1 RELEASE="Spring  2027" claude --resume ID --permission-mode plan"#
        );
        assert_eq!(
            resolved("NOTE='it is' claude").0,
            "NOTE='it is' claude --session-id ID"
        );
        assert_eq!(
            resolved(r"NOTE=two\ words claude").1,
            r"NOTE=two\ words claude --resume ID"
        );
    }

    #[test]
    fn other_programs_are_left_as_they_are() {
        for cmd in [
            "codex",
            "NOTE='claude' codex",
            "npm run dev",
            "NOTE='a claude",
            "",
        ] {
            assert_eq!(resolved(cmd), (cmd.to_string(), String::new()));
        }
    }
}
