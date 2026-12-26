//! Programs working in a folder, whoever started them: a dev server from another
//! terminal app, a build, a second copy of lpm. Another user's processes can't be
//! read. Windows doesn't say where a process works, and refuses to move or delete
//! a folder one is using, so nothing is looked up there.
use std::collections::HashSet;
use std::path::Path;

/// Kept running beside an agent so the Mac stays awake. It uses no files.
#[cfg(unix)]
const KEEPS_AWAKE: &str = "caffeinate";

/// Every program but lpm and `idle`.
#[cfg(unix)]
pub(super) fn others(idle: &HashSet<i32>) -> Result<Vec<i32>, String> {
    let own = std::process::id() as i32;
    let mut pids: Vec<i32> = crate::osproc::process_starts()
        .into_iter()
        .map(|(pid, _, _)| pid as i32)
        .collect();
    if pids.is_empty() {
        return Err("the list of running programs couldn't be read".into());
    }
    pids.retain(|pid| *pid != own && !idle.contains(pid));
    Ok(pids)
}

/// What `pid` is called, unless it's one that uses no files: the shell of an open
/// terminal, or what keeps the Mac awake.
#[cfg(unix)]
pub(super) fn counted(pid: i32) -> Option<String> {
    let (_, name) = crate::procpath::entry(pid)?;
    (!is_terminal_shell(pid, &name))
        .then(|| short(&name).to_string())
        .filter(|name| name != KEEPS_AWAKE)
}

/// The names of the programs working in `folder` or below it, besides lpm,
/// `idle` and the shells of open terminals.
#[cfg(unix)]
pub(super) fn inside(folder: &Path, idle: &HashSet<i32>) -> Result<Vec<String>, String> {
    Ok(others(idle)?
        .into_iter()
        .filter(|pid| {
            crate::procpath::folder(*pid)
                .is_some_and(|at| at != Path::new("/") && crate::deletable::holds(folder, &at))
        })
        .filter_map(counted)
        .collect())
}

#[cfg(windows)]
pub(super) fn inside(_: &Path, _: &HashSet<i32>) -> Result<Vec<String>, String> {
    Ok(Vec::new())
}

/// "node", or "node, vim" and how many more.
pub(super) fn named(programs: &[String]) -> Option<String> {
    let mut names: Vec<&str> = programs.iter().map(String::as_str).collect();
    names.sort_unstable();
    names.dedup();
    let (shown, more) = names.split_at(names.len().min(3));
    match more.len() {
        _ if shown.is_empty() => None,
        0 => Some(shown.join(", ")),
        n => Some(format!("{} and {n} more", shown.join(", "))),
    }
}

/// The processes from a tab's `shell` down to its `agent`, which some CLIs start
/// through a script of their own.
#[cfg(unix)]
pub(super) fn from_shell(shell: i32, agent: i32) -> Vec<i32> {
    match crate::procpath::ancestry(agent, shell, 64) {
        Some(path) if path.last().is_some_and(|p| p.0 == shell) => {
            path.into_iter().map(|p| p.0).collect()
        }
        _ => vec![agent],
    }
}

/// Whether this is the shell a terminal opened with. What it runs has a process
/// of its own. A shell something else started, running a script, does count.
#[cfg(unix)]
fn is_terminal_shell(pid: i32, name: &str) -> bool {
    crate::procwin::is_shell(short(name))
        && crate::procpath::has_terminal(pid)
        && (name.starts_with('-') || crate::osproc::session_of(pid as u32) == Some(pid as u32))
}

/// `/bin/zsh` and a login shell's `-zsh` are both zsh.
#[cfg(unix)]
fn short(name: &str) -> &str {
    let base = name.rsplit('/').next().unwrap_or(name);
    base.strip_prefix('-').unwrap_or(base)
}

#[cfg(test)]
pub(super) mod tests {
    use super::*;

    #[test]
    fn programs_are_named_once_and_counted_past_three() {
        let named =
            |names: &[&str]| named(&names.iter().map(|n| n.to_string()).collect::<Vec<_>>());
        assert_eq!(named(&[]), None);
        assert_eq!(named(&["node", "node"]), Some("node".into()));
        assert_eq!(named(&["vim", "node"]), Some("node, vim".into()));
        assert_eq!(
            named(&["a", "b", "c", "d", "e"]),
            Some("a, b, c and 2 more".into())
        );
    }

    #[cfg(unix)]
    pub(in crate::inuse) struct Running(pub std::process::Child);

    #[cfg(unix)]
    impl Drop for Running {
        fn drop(&mut self) {
            let _ = self.0.kill();
            let _ = self.0.wait();
        }
    }

    #[cfg(unix)]
    pub(in crate::inuse) fn run_in(dir: &Path, program: &str, args: &[&str]) -> Running {
        let child = crate::osproc::command(program)
            .args(args)
            .current_dir(dir)
            .stdin(std::process::Stdio::piped())
            .spawn()
            .unwrap();
        Running(child)
    }

    /// Waits for `want` to run in `base`: a program is still another one for a
    /// moment after it's started.
    #[cfg(unix)]
    pub(in crate::inuse) fn until(base: &std::path::Path, want: &[&str]) {
        let give_up = std::time::Instant::now() + std::time::Duration::from_secs(10);
        loop {
            let seen = inside(base, &HashSet::new()).unwrap();
            if seen == want || std::time::Instant::now() > give_up {
                assert_eq!(seen, want);
                return;
            }
            std::thread::sleep(std::time::Duration::from_millis(20));
        }
    }

    #[cfg(unix)]
    #[test]
    fn a_program_counts_for_the_folder_it_works_in_and_those_above() {
        let dir = tempfile::tempdir().unwrap();
        let base = dunce::canonicalize(dir.path()).unwrap();
        let (web, inner, other) = (
            base.join("web"),
            base.join("web/api"),
            base.join("web-copy"),
        );
        for folder in [&inner, &other] {
            std::fs::create_dir_all(folder).unwrap();
        }
        assert_eq!(inside(&web, &HashSet::new()), Ok(vec![]));

        let running = run_in(&inner, "sleep", &["60"]);
        let pid = running.0.id() as i32;
        until(&web, &["sleep"]);
        assert_eq!(inside(&other, &HashSet::new()), Ok(vec![]));
        assert_eq!(inside(&web, &HashSet::from([pid])), Ok(vec![]));

        drop(running);
        assert_eq!(inside(&web, &HashSet::new()), Ok(vec![]));
    }

    #[cfg(unix)]
    #[test]
    fn a_shell_running_a_script_counts() {
        let dir = tempfile::tempdir().unwrap();
        let base = dunce::canonicalize(dir.path()).unwrap();
        let _script = run_in(&base, "sh", &["-c", "read line; echo done"]);
        until(&base, &["sh"]);
    }

    #[cfg(unix)]
    #[test]
    fn a_terminals_own_shell_does_not_count_but_what_it_runs_does() {
        use portable_pty::{native_pty_system, CommandBuilder, PtySize};
        let dir = tempfile::tempdir().unwrap();
        let base = dunce::canonicalize(dir.path()).unwrap();
        let pty = native_pty_system().openpty(PtySize::default()).unwrap();
        let mut command = CommandBuilder::new("/bin/sh");
        command.cwd(&base);
        let mut shell = pty.slave.spawn_command(command).unwrap();
        let mut typed = pty.master.take_writer().unwrap();
        let pid = shell.process_id().unwrap() as i32;
        until(&base, &[]);
        assert_eq!(crate::procpath::folder(pid), Some(base.clone()));
        std::io::Write::write_all(&mut typed, b"sleep 60\n").unwrap();
        until(&base, &["sleep"]);
        crate::proctree::trees(&[pid])
            .into_iter()
            .filter(|p| *p != pid)
            .for_each(|p| crate::osproc::kill(p as u32));
        // macOS keeps a shell from exiting while its output waits to be read.
        drop((typed, pty));
        shell.kill().unwrap();
        let _ = shell.wait();
    }
}
