// The line a sign-in terminal runs in the login shell. `claude auth login` signs
// in and exits, without the folder-trust question and first-run setup `/login`
// opens with; a Claude too old to have it runs `/login`. The check runs in that
// same shell so it sees the same `claude`, and is asked twice because sh, bash,
// zsh and fish share `&&`, `||` and `;` but no if/else.
pub const LOGIN_LINE: &str =
    "claude auth --help 2>&1 | grep -q 'Usage: claude auth' && claude auth login; \
     claude auth --help 2>&1 | grep -q 'Usage: claude auth' || claude /login";

#[cfg(all(test, unix))]
mod tests {
    use super::LOGIN_LINE;
    use std::os::unix::fs::PermissionsExt;
    use std::path::Path;
    use std::process::Command;

    const NEW_CLAUDE: &str = r#"#!/bin/sh
echo "$*" >> "$LOG"
case "$1 $2" in
  "auth --help") echo "Usage: claude auth [options] [command]" ;;
  "auth login") exit "${LOGIN_EXIT:-0}" ;;
esac
"#;

    const OLD_CLAUDE: &str = r#"#!/bin/sh
echo "$*" >> "$LOG"
case "$*" in *--help*) echo "Usage: claude [options] [command] [prompt]" ;; esac
"#;

    fn runs(shell: &str, fake: &str, login_exit: &str) -> Vec<String> {
        let dir = tempfile::tempdir().unwrap();
        let bin = dir.path().join("claude");
        std::fs::write(&bin, fake).unwrap();
        std::fs::set_permissions(&bin, std::fs::Permissions::from_mode(0o755)).unwrap();
        let log = dir.path().join("log");
        Command::new(shell)
            .arg("-c")
            .arg(LOGIN_LINE)
            .env("PATH", format!("{}:/usr/bin:/bin", dir.path().display()))
            .env("LOG", &log)
            .env("LOGIN_EXIT", login_exit)
            .status()
            .unwrap();
        std::fs::read_to_string(&log)
            .unwrap_or_default()
            .lines()
            .filter(|l| !l.ends_with("--help"))
            .map(str::to_string)
            .collect()
    }

    fn shells() -> Vec<&'static str> {
        [
            "/bin/sh",
            "/bin/bash",
            "/bin/zsh",
            "/usr/bin/fish",
            "/opt/homebrew/bin/fish",
        ]
        .into_iter()
        .filter(|s| Path::new(s).exists())
        .collect()
    }

    #[test]
    fn a_claude_with_auth_login_signs_in_with_it_once_even_when_it_fails() {
        for shell in shells() {
            assert_eq!(runs(shell, NEW_CLAUDE, "0"), ["auth login"], "{shell}");
            assert_eq!(runs(shell, NEW_CLAUDE, "1"), ["auth login"], "{shell}");
        }
    }

    #[test]
    fn an_older_claude_signs_in_with_slash_login() {
        for shell in shells() {
            assert_eq!(runs(shell, OLD_CLAUDE, "0"), ["/login"], "{shell}");
        }
    }
}
