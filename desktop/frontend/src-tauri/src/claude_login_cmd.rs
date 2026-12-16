// The line a sign-in terminal runs in the login shell. `claude auth login` signs
// in and exits, without the folder-trust question and first-run setup `/login`
// opens with; a Claude too old to have it runs `/login`. The check runs in that
// same shell so it sees the same `claude`, and is asked again after a failed
// sign-in because sh, bash, zsh and fish share `&&` and `;` but no if/else. The
// line exits 0 only when the sign-in went through, which is how the window that
// shows it knows an account already signed in was signed in again.
pub const LOGIN_LINE: &str =
    "claude auth --help 2>&1 | grep -q 'Usage: claude auth' && claude auth login && exit 0; \
     claude auth --help 2>&1 | grep -q 'Usage: claude auth' && exit 1; claude /login";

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

    fn runs(shell: &str, fake: &str, login_exit: &str) -> (Vec<String>, bool) {
        let dir = tempfile::tempdir().unwrap();
        let bin = dir.path().join("claude");
        std::fs::write(&bin, fake).unwrap();
        std::fs::set_permissions(&bin, std::fs::Permissions::from_mode(0o755)).unwrap();
        let log = dir.path().join("log");
        let status = Command::new(shell)
            .arg("-c")
            .arg(LOGIN_LINE)
            .env("PATH", format!("{}:/usr/bin:/bin", dir.path().display()))
            .env("LOG", &log)
            .env("LOGIN_EXIT", login_exit)
            .status()
            .unwrap();
        let ran = std::fs::read_to_string(&log)
            .unwrap_or_default()
            .lines()
            .filter(|l| !l.ends_with("--help"))
            .map(str::to_string)
            .collect();
        (ran, status.success())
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
            assert_eq!(runs(shell, NEW_CLAUDE, "0").0, ["auth login"], "{shell}");
            assert_eq!(runs(shell, NEW_CLAUDE, "1").0, ["auth login"], "{shell}");
        }
    }

    #[test]
    fn an_older_claude_signs_in_with_slash_login() {
        for shell in shells() {
            assert_eq!(runs(shell, OLD_CLAUDE, "0").0, ["/login"], "{shell}");
        }
    }

    #[test]
    fn it_exits_well_only_when_the_sign_in_went_through() {
        for shell in shells() {
            assert!(runs(shell, NEW_CLAUDE, "0").1, "{shell}");
            assert!(!runs(shell, NEW_CLAUDE, "1").1, "{shell}");
        }
    }
}
