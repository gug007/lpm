//! The tools whose folders the page offers to delete: whether one is using its
//! cache right now, and running one for its answer.
use crate::osproc;
use crate::ttl_cache::TtlCache;
use std::path::Path;
use std::process::{Command, Stdio};
use std::sync::mpsc::channel;
use std::sync::Arc;
use std::time::Duration;

#[derive(Clone, Copy, Debug, PartialEq)]
pub(super) enum Tool {
    Npm,
    Yarn,
    Pip,
    Gradle,
    Go,
    /// Go's downloads, which an editor's helper reads, too.
    GoModules,
    Cargo,
    CocoaPods,
    Xcode,
    Swift,
    NodeGyp,
    Pnpm,
    Uv,
}

/// The commands of npm, Yarn and pnpm that read or write their cache. A dev server
/// started with `npm run dev`, or an MCP server with `npx`, stays open for days.
const INSTALLS: &[&str] = &[
    "add",
    "audit",
    "cache",
    "ci",
    "cit",
    "create",
    "dedupe",
    "global",
    "i",
    "import",
    "init",
    "install",
    "install-ci-test",
    "install-test",
    "it",
    "link",
    "pack",
    "prune",
    "publish",
    "rebuild",
    "remove",
    "rm",
    "un",
    "uninstall",
    "up",
    "update",
    "upgrade",
];
const PNPM: &[&str] = &["deploy", "dlx", "fetch", "patch-commit", "store"];
const CARGO: &[&str] = &[
    "cargo",
    "clippy-driver",
    "rust-analyzer",
    "rustc",
    "rustdoc",
];
const XCODE: &[&str] = &[
    "Xcode",
    "xcodebuild",
    "swift-build",
    "swift-package",
    "swift-run",
    "swift-test",
];

/// Gradle's background helper. It stays for the next build, by default for 3 hours.
const GRADLE_HELPER: &str = "org.gradle.launcher.daemon.bootstrap.GradleDaemon";

/// Their names say nothing about what they run.
const RUNS_OTHERS: &[&str] = &[
    "bash", "bun", "deno", "java", "node", "python", "python3", "ruby", "sh", "sudo", "zsh",
];

/// A program's own name comes this early in its command line, after a `node`, a
/// `ruby` or an `xcrun`. Later words may be anything, an agent's prompt included.
const EARLY: usize = 3;

impl Tool {
    pub(super) fn name(self) -> &'static str {
        match self {
            Tool::Npm => "npm",
            Tool::Yarn => "Yarn",
            Tool::Pip => "pip",
            Tool::Gradle => "Gradle",
            Tool::Go | Tool::GoModules => "Go",
            Tool::Cargo => "Cargo",
            Tool::CocoaPods => "CocoaPods",
            Tool::Xcode => "Xcode",
            Tool::Swift => "Swift",
            Tool::NodeGyp => "node-gyp",
            Tool::Pnpm => "pnpm",
            Tool::Uv => "uv",
        }
    }

    /// Whether the program started with `line` is this tool, at work.
    fn is_at_work(self, line: &str) -> bool {
        let words = words(line);
        let early = words.len().min(EARLY);
        let place = |names: &[&str]| words[..early].iter().position(|w| names.contains(&name(w)));
        let next = |at: usize| words[at + 1..].iter().find(|w| !w.starts_with('-'));
        let first = words.first().map_or("", |word| name(word));
        match self {
            Tool::Npm => place(&["npm", "npm-cli.js"])
                .and_then(next)
                .is_some_and(|word| INSTALLS.contains(word)),
            Tool::Yarn => place(&["yarn", "yarn.js", "yarnpkg"])
                .is_some_and(|at| next(at).is_none_or(|word| INSTALLS.contains(word))),
            Tool::Pip => words[..early].iter().any(|word| {
                name(word)
                    .strip_prefix("pip")
                    .is_some_and(|v| v.chars().all(|c| c.is_ascii_digit() || c == '.'))
            }),
            Tool::Gradle => line.contains("org.gradle."),
            Tool::Go => words
                .first()
                .is_some_and(|w| first == "go" || w.replace('\\', "/").contains("/pkg/tool/")),
            Tool::GoModules => Tool::Go.is_at_work(line) || first == "gopls",
            Tool::Cargo => CARGO.contains(&first) || first.starts_with("cargo-"),
            Tool::CocoaPods => place(&["pod"]).is_some(),
            Tool::Xcode | Tool::Swift => place(XCODE).is_some(),
            Tool::NodeGyp => place(&["node-gyp", "node-gyp.js"]).is_some(),
            Tool::Pnpm => place(&["pnpm", "pnpm.cjs", "pnpm.mjs", "pnpm.js", "pnpx"])
                .and_then(next)
                .is_some_and(|word| INSTALLS.contains(word) || PNPM.contains(word)),
            // Whatever it runs, it holds on to its cache until that ends.
            Tool::Uv => matches!(first, "uv" | "uvx"),
        }
    }

    /// What uses `cache` right now, and what to do about it when that's sure:
    /// this tool at work, or any program that names it.
    pub(super) fn used_by(self, cache: &Path) -> Result<Option<String>, String> {
        Ok(self.why_busy(&running_programs()?, cache))
    }

    /// The same among the programs started with `lines`.
    pub(super) fn why_busy(self, lines: &[String], cache: &Path) -> Option<String> {
        let busy: Vec<&String> = lines
            .iter()
            .filter(|line| self.is_at_work(line) || names_folder(line, cache))
            .collect();
        let first = busy.first()?;
        let waits = |line: &&String| match self {
            Tool::Gradle => line.contains(GRADLE_HELPER),
            Tool::Xcode | Tool::Swift => words(line).first().is_some_and(|w| name(w) == "Xcode"),
            _ => false,
        };
        Some(match self {
            Tool::Gradle if busy.iter().all(waits) => {
                "Its helper is still running. It usually stops 3 hours after the last build".into()
            }
            Tool::Xcode if busy.iter().all(waits) => "It's open. Close it to clean this".into(),
            Tool::Swift if busy.iter().all(waits) => "Xcode is open. Close it to clean this".into(),
            _ if busy.iter().any(|line| self.is_at_work(line)) => "It's at work right now".into(),
            _ => match words(first).first().map(|word| name(word)) {
                Some(program) if !RUNS_OTHERS.contains(&program) => {
                    format!("{program} is using it right now")
                }
                _ => "Another program is using it right now".into(),
            },
        })
    }
}

/// Whether a program started with `line` was given `folder`, or something in it.
/// Windows takes either slash and any case, and tools there write paths their own way.
pub(super) fn names_folder(line: &str, folder: &Path) -> bool {
    let folder = folder.to_string_lossy();
    if cfg!(windows) {
        let spelled = |path: &str| path.replace('\\', "/").to_lowercase();
        return spelled(line).contains(&spelled(&folder));
    }
    line.contains(&*folder)
}

/// The words of a command line; one in double quotes may hold spaces.
pub(super) fn words(line: &str) -> Vec<&str> {
    let mut words = Vec::new();
    let mut rest = line.trim_start();
    while !rest.is_empty() {
        let (word, after) = match rest.strip_prefix('"') {
            Some(quoted) => quoted.split_once('"').unwrap_or((quoted, "")),
            None => rest.split_once(char::is_whitespace).unwrap_or((rest, "")),
        };
        words.push(word);
        rest = after.trim_start();
    }
    words
}

/// The program's name without its folder, or the `.exe` or `.cmd` of Windows.
fn name(word: &str) -> &str {
    let base = word.rsplit(['/', '\\']).next().unwrap_or(word);
    [".exe", ".cmd"]
        .iter()
        .find_map(|end| base.strip_suffix(end))
        .unwrap_or(base)
}

/// What every program was started with; an error when that can't be told.
pub(super) fn running_programs() -> Result<Vec<String>, String> {
    let lines = command_lines()?;
    match lines.is_empty() {
        true => Err("the list of running programs couldn't be read".into()),
        false => Ok(lines),
    }
}

/// [`running_programs`] for the page, which looks at one cache after another. Never
/// for a delete.
pub(super) fn programs_lately() -> Result<Arc<Vec<String>>, String> {
    static LATELY: TtlCache<(), Arc<Vec<String>>> = TtlCache::new(Duration::from_secs(5));
    LATELY.try_get_or((), || running_programs().map(Arc::new))
}

#[cfg(target_os = "linux")]
fn command_lines() -> Result<Vec<String>, String> {
    let all = std::fs::read_dir("/proc").map_err(|e| e.to_string())?;
    Ok(all
        .flatten()
        .filter_map(|entry| std::fs::read(entry.path().join("cmdline")).ok())
        .map(|line| {
            String::from_utf8_lossy(&line)
                .replace('\0', " ")
                .trim()
                .to_string()
        })
        .filter(|line| !line.is_empty())
        .collect())
}

#[cfg(not(target_os = "linux"))]
fn command_lines() -> Result<Vec<String>, String> {
    let (program, args): (_, &[&str]) = if cfg!(windows) {
        (
            "powershell.exe",
            &[
                "-NoProfile",
                "-NonInteractive",
                "-Command",
                "(Get-CimInstance Win32_Process).CommandLine",
            ],
        )
    } else {
        ("/bin/ps", &["-axww", "-o", "args="])
    };
    let mut ask = osproc::command(program);
    ask.args(args);
    Ok(output_within(ask, Duration::from_secs(20))?
        .lines()
        .map(|line| line.trim().to_string())
        .filter(|line| !line.is_empty())
        .collect())
}

/// Why there is nothing from [`output_within`].
#[derive(Debug)]
pub(super) enum ToolError {
    /// It gave no answer at all in the time it had.
    Silent(Duration),
    Failed(String),
}

impl std::fmt::Display for ToolError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            Self::Silent(patience) => write!(f, "no answer after {} seconds", patience.as_secs()),
            Self::Failed(why) => f.write_str(why),
        }
    }
}

impl From<ToolError> for String {
    fn from(why: ToolError) -> Self {
        why.to_string()
    }
}

/// What `cmd` prints. One that takes longer than `patience` is ended.
pub(super) fn output_within(mut cmd: Command, patience: Duration) -> Result<String, ToolError> {
    let failed = |e: std::io::Error| ToolError::Failed(e.to_string());
    let child = cmd
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .map_err(failed)?;
    let pid = child.id();
    let (done, finished) = channel();
    std::thread::spawn(move || done.send(child.wait_with_output()));
    match finished.recv_timeout(patience) {
        Ok(Ok(out)) if out.status.success() => Ok(String::from_utf8_lossy(&out.stdout).into()),
        Ok(Ok(out)) => {
            let said = String::from_utf8_lossy(&out.stderr).trim().to_string();
            Err(ToolError::Failed(if said.is_empty() {
                format!("it stopped with {}", out.status)
            } else {
                said
            }))
        }
        Ok(Err(e)) => Err(failed(e)),
        Err(_) => {
            osproc::kill(pid);
            Err(ToolError::Silent(patience))
        }
    }
}

#[cfg(test)]
#[path = "tools_tests.rs"]
mod tests;
