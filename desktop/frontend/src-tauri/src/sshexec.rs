// Routing seam for git/file subprocesses on remote (SSH) projects. The frontend
// keeps passing a project's `root` as the `cwd` argument, unaware it is remote;
// this module maps that cwd back to its SSH host and builds the equivalent
// `ssh <exec_args> <script>` command. Unlike terminal spawns (config's
// ssh_command_argv) these are tty-less (config::ssh_exec_args) so binary blobs
// and porcelain `-z` output survive unmangled.
use crate::config::{self, SshSettings};
use crate::osproc;
use std::collections::HashMap;
use std::process::Command;
use std::sync::{Mutex, OnceLock};

/// The SSH project (if any) whose frontend-visible root equals `path`. A match
/// means the git/file command must run on that host. Empty path never matches.
pub fn remote_project_for_path(path: &str) -> Option<SshSettings> {
    match_remote_root(path, &config::remote_project_roots())
}

fn match_remote_root(path: &str, roots: &[(String, SshSettings)]) -> Option<SshSettings> {
    if path.is_empty() {
        return None;
    }
    roots
        .iter()
        .find(|(root, _)| root == path)
        .map(|(_, ssh)| ssh.clone())
}

/// The SSH project whose root is `path` or contains it — for commands handed a
/// file path rather than a project root.
pub fn remote_project_containing(path: &str) -> Option<SshSettings> {
    match_remote_containing(path, &config::remote_project_roots())
}

fn match_remote_containing(path: &str, roots: &[(String, SshSettings)]) -> Option<SshSettings> {
    if path.is_empty() {
        return None;
    }
    roots
        .iter()
        .find(|(root, _)| {
            let root = root.trim_end_matches('/');
            path == root
                || path
                    .strip_prefix(root)
                    .is_some_and(|rest| rest.starts_with('/'))
        })
        .map(|(_, ssh)| ssh.clone())
}

/// Run `program` in `dir` on the host and hand back its stdout; a failure
/// reports the host's stderr so the caller can show why.
pub fn remote_output(
    ssh: &SshSettings,
    dir: &str,
    program: &str,
    args: &[&str],
) -> Result<Vec<u8>, String> {
    let out = remote_command(ssh, dir, program, args, &[])
        .output()
        .map_err(|e| e.to_string())?;
    if !out.status.success() {
        let err = String::from_utf8_lossy(&out.stderr).trim().to_string();
        return Err(if err.is_empty() {
            format!("{program} failed on the host")
        } else {
            err
        });
    }
    Ok(out.stdout)
}

/// Build `ssh <exec_args> "cd <dir> && export … && exec <program> <args…>"`,
/// every path/arg/value shell-quoted. `dir` follows the same `~`-expands-on-the-
/// remote-side rule as terminal spawns. The program name is resolved to an
/// absolute path on first use per host (remote git/gh may be off the non-login
/// PATH) and cached.
pub fn remote_command(
    ssh: &SshSettings,
    dir: &str,
    program: &str,
    args: &[&str],
    envs: &[(&str, &str)],
) -> Command {
    let resolved = resolve_program(ssh, program);
    let args = guarded_args(program, args);
    let script = build_remote_exec(dir, &resolved, &args, envs);
    let mut cmd = osproc::command("ssh");
    cmd.args(config::ssh_exec_args(ssh));
    cmd.arg(script);
    cmd
}

/// `args` as `program` is to be given them, after what `osproc::guard` adds.
pub(crate) fn guarded_args<'a>(program: &str, args: &[&'a str]) -> Vec<&'a str> {
    [osproc::guard(program.as_ref()), args].concat()
}

/// Where `program` is on the host's login PATH, or None when it has none.
pub fn remote_program(ssh: &SshSettings, program: &str) -> Option<String> {
    Some(resolve_program(ssh, program)).filter(|path| path.contains('/'))
}

/// Run `script` in the host's login bash (so its PATH and exports apply) with
/// only the script's own output on stdout. Whatever the login profile prints, a
/// banner or a `fortune`, goes to stderr instead of into the answer being read.
pub fn remote_login_script(ssh: &SshSettings, script: &str) -> Command {
    let mut cmd = osproc::command("ssh");
    cmd.args(config::ssh_exec_args(ssh));
    cmd.arg(login_script(script));
    cmd
}

fn login_script(script: &str) -> String {
    let inner = format!("exec 1>&3 3>&-; {script}");
    format!("exec bash -lc {} 3>&1 1>&2", config::shell_quote(&inner))
}

fn build_remote_exec(dir: &str, program: &str, args: &[&str], envs: &[(&str, &str)]) -> String {
    let mut parts: Vec<String> = Vec::new();
    let dir = dir.trim();
    if !dir.is_empty() {
        parts.push(format!("cd {}", config::quote_remote_path(dir)));
    }
    for (k, v) in envs {
        parts.push(format!("export {k}={}", config::shell_quote(v)));
    }
    let mut exec = format!("exec {}", config::shell_quote(program));
    for a in args {
        exec.push(' ');
        exec.push_str(&config::shell_quote(a));
    }
    parts.push(exec);
    parts.join(" && ")
}

fn host_key(ssh: &SshSettings) -> String {
    format!("{}@{}:{}", ssh.user, ssh.host, ssh.port)
}

fn program_cache() -> &'static Mutex<HashMap<(String, String), String>> {
    static CACHE: OnceLock<Mutex<HashMap<(String, String), String>>> = OnceLock::new();
    CACHE.get_or_init(|| Mutex::new(HashMap::new()))
}

fn resolve_program(ssh: &SshSettings, program: &str) -> String {
    let key = (host_key(ssh), program.to_string());
    if let Some(found) = program_cache().lock().unwrap().get(&key) {
        return found.clone();
    }
    let resolved = lookup_program(ssh, program).unwrap_or_else(|| program.to_string());
    program_cache()
        .lock()
        .unwrap()
        .insert(key, resolved.clone());
    resolved
}

/// Resolve `program` against the remote login PATH via `bash -lc 'command -v …'`.
/// None when the host is unreachable or the program is not found; the caller then
/// falls back to the bare name.
fn lookup_program(ssh: &SshSettings, program: &str) -> Option<String> {
    let out = remote_login_script(ssh, &format!("command -v {}", config::shell_quote(program)))
        .output()
        .ok()?;
    if !out.status.success() {
        return None;
    }
    last_path_line(&String::from_utf8_lossy(&out.stdout))
}

/// The answer to a `bash -lc` query that prints an absolute path last. A login
/// profile can print first (a banner, `fortune`), and that text must not be
/// taken for the path.
pub fn last_path_line(output: &str) -> Option<String> {
    output
        .lines()
        .rev()
        .map(str::trim)
        .find(|line| line.starts_with('/'))
        .map(str::to_string)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn git_is_told_to_trust_no_folder_that_poses_as_a_repository() {
        assert_eq!(
            guarded_args("git", &["status", "-z"]),
            ["-c", "safe.bareRepository=explicit", "status", "-z"]
        );
        assert_eq!(guarded_args("gh", &["pr", "view"]), ["pr", "view"]);
    }

    #[cfg(unix)]
    #[test]
    fn a_login_script_answers_on_stdout_with_the_profile_on_stderr() {
        let home = tempfile::tempdir().unwrap();
        std::fs::write(
            home.path().join(".profile"),
            "echo 'Welcome to the build VM'\n",
        )
        .unwrap();
        let out = std::process::Command::new("sh")
            .args(["-c", &login_script("printf '%s' \"$HOME\"")])
            .env("HOME", home.path())
            .env_remove("BASH_ENV")
            .output()
            .unwrap();
        assert_eq!(
            String::from_utf8_lossy(&out.stdout),
            home.path().to_string_lossy()
        );
        assert!(String::from_utf8_lossy(&out.stderr).contains("Welcome"));
    }

    #[test]
    fn a_login_banner_is_not_the_answer() {
        assert_eq!(
            last_path_line("/usr/bin/bash\n").as_deref(),
            Some("/usr/bin/bash")
        );
        assert_eq!(
            last_path_line("Welcome to the build VM\n/usr/bin/bash\n").as_deref(),
            Some("/usr/bin/bash")
        );
        assert_eq!(
            last_path_line("Welcome\n/home/u").as_deref(),
            Some("/home/u")
        );
        assert_eq!(last_path_line("not found\n"), None);
    }

    fn ssh(dir: &str) -> SshSettings {
        SshSettings {
            host: "host".into(),
            user: "dev".into(),
            port: 0,
            key: String::new(),
            dir: dir.into(),
        }
    }

    #[test]
    fn containing_matches_the_root_and_paths_beneath_it() {
        let roots = vec![("/srv/app".to_string(), ssh("/srv/app"))];
        assert!(match_remote_containing("/srv/app", &roots).is_some());
        assert!(match_remote_containing("/srv/app/src/main.rs", &roots).is_some());
        assert!(match_remote_containing("/srv/application", &roots).is_none());
        assert!(match_remote_containing("/srv", &roots).is_none());
        assert!(match_remote_containing("", &roots).is_none());
    }

    #[test]
    fn build_exec_quotes_dir_program_and_args() {
        let script = build_remote_exec(
            "/srv/app",
            "/usr/bin/git",
            &["status", "--porcelain=v1"],
            &[],
        );
        assert_eq!(
            script,
            "cd '/srv/app' && exec '/usr/bin/git' 'status' '--porcelain=v1'"
        );
    }

    #[test]
    fn build_exec_expands_tilde_dir_on_remote() {
        let script = build_remote_exec("~/code/app", "git", &["fetch"], &[]);
        assert_eq!(script, "cd \"$HOME\"'/code/app' && exec 'git' 'fetch'");
    }

    #[test]
    fn build_exec_quotes_spaces_and_embedded_single_quotes() {
        // A commit message with a space and an apostrophe must survive intact.
        let script = build_remote_exec(
            "/w s",
            "git",
            &["commit", "-m", "fix: don't crash on 'weird' input"],
            &[],
        );
        assert_eq!(
            script,
            "cd '/w s' && exec 'git' 'commit' '-m' 'fix: don'\\''t crash on '\\''weird'\\'' input'"
        );
    }

    #[test]
    fn build_exec_handles_multiline_commit_message() {
        let script = build_remote_exec("/r", "git", &["commit", "-m", "line one\nline two"], &[]);
        assert_eq!(
            script,
            "cd '/r' && exec 'git' 'commit' '-m' 'line one\nline two'"
        );
    }

    #[test]
    fn build_exec_exports_envs_before_exec() {
        let script = build_remote_exec("/r", "git", &["status"], &[("GIT_TERMINAL_PROMPT", "0")]);
        assert_eq!(
            script,
            "cd '/r' && export GIT_TERMINAL_PROMPT='0' && exec 'git' 'status'"
        );
    }

    #[test]
    fn build_exec_omits_cd_when_dir_empty() {
        let script = build_remote_exec("   ", "git", &["status"], &[]);
        assert_eq!(script, "exec 'git' 'status'");
    }

    #[test]
    fn resolver_matches_remote_root_only() {
        let roots = vec![("/srv/app".to_string(), ssh("/srv/app"))];
        assert!(match_remote_root("/srv/app", &roots).is_some());
        assert!(match_remote_root("/some/local/path", &roots).is_none());
        assert!(match_remote_root("", &roots).is_none());
    }

    #[test]
    fn resolver_first_match_wins_on_collision() {
        let roots = vec![
            ("/dup".to_string(), ssh("/dup")),
            ("/dup".to_string(), {
                let mut s = ssh("/dup");
                s.host = "second".into();
                s
            }),
        ];
        assert_eq!(match_remote_root("/dup", &roots).unwrap().host, "host");
    }
}
