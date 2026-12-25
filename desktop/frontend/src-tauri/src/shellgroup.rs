//! A project's command as the end of a line that first goes to its folder and
//! exports its variables.

/// `cmd`, held together when it sends something to the background. bash, sh and
/// dash read `cd … && export … && a & b` as all of `cd … && export … && a` in
/// the background: `b` would start in another folder, without the variables.
/// `eval` holds it in every shell the line may go to: fish takes `{ … }` for a
/// group only since 4.1.
pub fn grouped(cmd: &str) -> String {
    let cmd = cmd.trim();
    if !has_background(cmd) {
        return cmd.to_string();
    }
    format!("eval {}", crate::config::shell_quote(cmd))
}

/// Whether an `&` outside quotes ends a command, rather than being half of `&&`
/// or part of a redirection (`2>&1`, `&>log`, `|&`).
fn has_background(cmd: &str) -> bool {
    let mut quote = None;
    let mut before = ' ';
    let mut chars = cmd.chars().peekable();
    while let Some(c) = chars.next() {
        match (quote, c) {
            (Some('\''), '\'') | (Some('"'), '"') => quote = None,
            (Some('\''), _) => {}
            (_, '\\') => {
                chars.next();
            }
            (Some(_), _) => {}
            (None, '\'' | '"') => quote = Some(c),
            (None, '&') => match chars.peek() {
                Some('&') => {
                    chars.next();
                }
                Some('>') => {}
                _ if matches!(before, '>' | '<' | '|') => {}
                _ => return true,
            },
            _ => {}
        }
        before = c;
    }
    false
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_command_without_a_background_part_is_left_alone() {
        for cmd in [
            "npm run dev",
            "npm run build && npm start",
            "node api.js 2>&1 | tee log",
            "node api.js &>log",
            "node api.js |& tee log",
            "exec 3<&0; cat",
            "curl 'http://localhost/?a=1&b=2'",
            "curl \"http://localhost/?a=1&b=2\"",
            r"curl http://localhost/?a=1\&b=2",
        ] {
            assert_eq!(grouped(cmd), cmd);
        }
    }

    #[test]
    fn a_background_part_keeps_the_command_in_one_group() {
        for (cmd, line) in [
            ("a & b", "eval 'a & b'"),
            ("a&b", "eval 'a&b'"),
            (" a & b & ", "eval 'a & b &'"),
            ("a && b & wait", "eval 'a && b & wait'"),
            ("echo 'it' & b", r"eval 'echo '\''it'\'' & b'"),
            ("a & b # both", "eval 'a & b # both'"),
            ("a &\nb", "eval 'a &\nb'"),
        ] {
            assert_eq!(grouped(cmd), line);
        }
    }

    #[cfg(unix)]
    #[test]
    fn both_halves_run_in_the_folder_with_the_variables() {
        let say = |name: &str| format!("sh -c 'echo {name} $MODE ${{PWD##*/}}'");
        let forms = [
            format!("{} & {}; wait", say("a"), say("b")),
            format!("{} & {} & wait", say("a"), say("b")),
            format!("{} & {}\nwait # both", say("a"), say("b")),
            format!(
                "{} & find . -maxdepth 0 -exec {} \\; ; wait",
                say("a"),
                say("b")
            ),
        ];
        for shell in [
            "/bin/bash",
            "/bin/sh",
            "/bin/zsh",
            "/bin/dash",
            "/usr/bin/fish",
            "/opt/homebrew/bin/fish",
        ] {
            if !std::path::Path::new(shell).exists() {
                continue;
            }
            for cmd in &forms {
                let line = format!("cd /usr/bin && export MODE='on' && {}", grouped(cmd));
                let out = std::process::Command::new(shell)
                    .args(["-c", &line])
                    .current_dir("/")
                    .output()
                    .unwrap();
                let text = String::from_utf8_lossy(&out.stdout);
                let mut lines: Vec<_> = text.lines().collect();
                lines.sort_unstable();
                assert_eq!(lines, ["a on bin", "b on bin"], "{shell}: {line}");
            }
        }
    }
}
