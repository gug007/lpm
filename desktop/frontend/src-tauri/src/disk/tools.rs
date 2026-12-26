//! The tools whose folders the page offers to delete: whether one is using its
//! cache right now, and running one for its answer.
use crate::osproc;
use std::path::Path;
use std::process::{Command, Stdio};
use std::sync::mpsc::channel;
use std::time::Duration;

#[derive(Clone, Copy, Debug, PartialEq)]
pub(super) enum Tool {
    Npm,
    Yarn,
    Pip,
    Gradle,
    Go,
    CocoaPods,
    Xcode,
}

/// The commands of npm and Yarn that read or write their cache. A dev server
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
            Tool::Go => "Go",
            Tool::CocoaPods => "CocoaPods",
            Tool::Xcode => "Xcode",
        }
    }

    /// Whether the program started with `line` is this tool, at work.
    fn is_at_work(self, line: &str) -> bool {
        let words = words(line);
        let early = words.len().min(EARLY);
        let place = |names: &[&str]| words[..early].iter().position(|w| names.contains(&name(w)));
        let next = |at: usize| words[at + 1..].iter().find(|w| !w.starts_with('-'));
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
                .is_some_and(|w| name(w) == "go" || w.replace('\\', "/").contains("/pkg/tool/")),
            Tool::CocoaPods => place(&["pod"]).is_some(),
            Tool::Xcode => place(XCODE).is_some(),
        }
    }

    /// What uses `cache` right now, and what to do about it when that's sure:
    /// this tool at work, or any program that names it.
    pub(super) fn used_by(self, cache: &Path) -> Result<Option<String>, String> {
        let lines = running_programs()?;
        Ok(self.why_busy(&lines, &cache.to_string_lossy()))
    }

    fn why_busy(self, lines: &[String], cache: &str) -> Option<String> {
        let busy: Vec<&String> = lines
            .iter()
            .filter(|line| self.is_at_work(line) || line.contains(cache))
            .collect();
        let first = busy.first()?;
        let waits = |line: &&String| match self {
            Tool::Gradle => line.contains(GRADLE_HELPER),
            Tool::Xcode => words(line).first().is_some_and(|w| name(w) == "Xcode"),
            _ => false,
        };
        Some(match self {
            Tool::Gradle if busy.iter().all(waits) => {
                "Its helper is still running. It usually stops 3 hours after the last build".into()
            }
            Tool::Xcode if busy.iter().all(waits) => "It's open. Close it to clean this".into(),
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

/// What `cmd` prints. One that takes longer than `patience` is ended.
pub(super) fn output_within(mut cmd: Command, patience: Duration) -> Result<String, String> {
    let child = cmd
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .map_err(|e| e.to_string())?;
    let pid = child.id();
    let (done, finished) = channel();
    std::thread::spawn(move || done.send(child.wait_with_output()));
    match finished.recv_timeout(patience) {
        Ok(Ok(out)) if out.status.success() => Ok(String::from_utf8_lossy(&out.stdout).into()),
        Ok(Ok(out)) => {
            let said = String::from_utf8_lossy(&out.stderr).trim().to_string();
            Err(if said.is_empty() {
                format!("it stopped with {}", out.status)
            } else {
                said
            })
        }
        Ok(Err(e)) => Err(e.to_string()),
        Err(_) => {
            osproc::kill(pid);
            Err(format!("no answer after {} seconds", patience.as_secs()))
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn at_work(line: &str) -> Vec<&'static str> {
        use Tool::*;
        [Npm, Yarn, Pip, Gradle, Go, CocoaPods, Xcode]
            .into_iter()
            .filter(|tool| tool.is_at_work(line))
            .map(Tool::name)
            .collect()
    }

    #[test]
    fn an_install_uses_the_cache_and_a_script_does_not() {
        for (line, tools) in [
            ("npm install", vec!["npm"]),
            ("npm ci --prefer-offline", vec!["npm"]),
            ("node /opt/homebrew/bin/npm-cli.js --silent i", vec!["npm"]),
            (
                r#""C:\Program Files\nodejs\node.exe" "C:\Program Files\nodejs\node_modules\npm\bin\npm-cli.js" install"#,
                vec!["npm"],
            ),
            ("npm run dev", vec![]),
            ("npm exec @playwright/mcp@latest", vec![]),
            ("node /usr/local/bin/yarn", vec!["Yarn"]),
            ("node /usr/local/bin/yarn add left-pad", vec!["Yarn"]),
            ("node /usr/local/bin/yarn dev", vec![]),
        ] {
            assert_eq!(at_work(line), tools, "{line}");
        }
    }

    #[test]
    fn other_tools_count_whatever_they_do() {
        for (line, tools) in [
            ("/usr/bin/python3 -m pip install torch", vec!["pip"]),
            ("/usr/bin/python3 /usr/local/bin/pip3.12 list", vec!["pip"]),
            (
                "/usr/bin/java -cp x org.gradle.launcher.daemon.bootstrap.GradleDaemon 9.0",
                vec!["Gradle"],
            ),
            ("/opt/homebrew/bin/go test ./...", vec!["Go"]),
            ("/opt/go/pkg/tool/darwin_arm64/compile -o x", vec!["Go"]),
            ("ruby /usr/local/bin/pod install", vec!["CocoaPods"]),
            (
                "/Applications/Xcode.app/Contents/MacOS/Xcode",
                vec!["Xcode"],
            ),
            ("xcodebuild -scheme App", vec!["Xcode"]),
        ] {
            assert_eq!(at_work(line), tools, "{line}");
        }
    }

    #[test]
    fn an_agents_prompt_names_no_tool() {
        for line in [
            "claude --model opus fix the npm install and the go build",
            "/opt/homebrew/bin/gopls serve",
            "vim docs/pod.md",
        ] {
            assert_eq!(at_work(line), Vec::<&str>::new(), "{line}");
        }
    }

    #[cfg(unix)]
    #[test]
    fn a_program_naming_the_cache_counts() {
        let dir = tempfile::tempdir().unwrap();
        let file = dir.path().join("app");
        std::fs::write(&file, "").unwrap();
        assert_eq!(Tool::CocoaPods.used_by(dir.path()), Ok(None));
        let mut reads = osproc::command("tail");
        let mut reads = reads.arg("-f").arg(&file).spawn().unwrap();
        let used = Tool::CocoaPods.used_by(dir.path());
        reads.kill().unwrap();
        reads.wait().unwrap();
        assert_eq!(used, Ok(Some("tail is using it right now".into())));
    }

    #[test]
    fn says_what_to_do_only_when_that_helps() {
        let why = |tool: Tool, lines: &[&str]| {
            let lines: Vec<String> = lines.iter().map(|line| line.to_string()).collect();
            tool.why_busy(&lines, "/me/cache").unwrap_or_default()
        };
        let helper = format!("/usr/bin/java -cp x {GRADLE_HELPER} 9.0");
        let build = "/usr/bin/java -cp x org.gradle.wrapper.GradleWrapperMain assemble";
        let xcode = "/Applications/Xcode.app/Contents/MacOS/Xcode";
        for (tool, lines, said) in [
            (
                Tool::Gradle,
                vec![&*helper],
                "Its helper is still running. It usually stops 3 hours after the last build",
            ),
            (
                Tool::Gradle,
                vec![&*helper, build],
                "It's at work right now",
            ),
            (
                Tool::Xcode,
                vec![xcode],
                "It's open. Close it to clean this",
            ),
            (
                Tool::Xcode,
                vec![xcode, "xcodebuild -scheme App"],
                "It's at work right now",
            ),
            (Tool::Npm, vec!["npm install"], "It's at work right now"),
            (
                Tool::Npm,
                vec!["node x --at /me/cache"],
                "Another program is using it right now",
            ),
            (Tool::Go, vec!["claude go"], ""),
        ] {
            assert_eq!(why(tool, &lines), said, "{lines:?}");
        }
    }

    #[cfg(unix)]
    #[test]
    fn a_command_that_hangs_is_ended() {
        let mut slow = osproc::command("sleep");
        slow.arg("30");
        let why = output_within(slow, Duration::from_millis(50)).unwrap_err();
        assert!(why.starts_with("no answer"), "{why}");
        let mut quick = osproc::command("echo");
        quick.arg("hi");
        assert_eq!(
            output_within(quick, Duration::from_secs(20)).unwrap(),
            "hi\n"
        );
    }
}
