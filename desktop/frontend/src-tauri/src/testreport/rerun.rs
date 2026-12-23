//! The command that runs only the tests that failed: the action's own, with the
//! tool's filter after it. Only where what's added is sure to reach the tool: a
//! plain test command, or a package script that is one.
use super::{shellwords, Found, Ran, Tool, NOT_RUN};
use crate::config::shell_quote;
use regex::escape;
use std::path::Path;

const MAX_TESTS: usize = 100;
const MAX_ADDED: usize = 8_000;

pub(super) fn command(ran: &Ran, head: &[String], found: &Found) -> Option<String> {
    if found.failures.is_empty() || found.failures.len() > MAX_TESTS {
        return None;
    }
    let cmd = ran.cmd.trim();
    let last = shellwords::last_command(cmd)?;
    let call = call(&last)?;
    // The run before this one was the same command, already looked at.
    let again = ran.rerun.is_some_and(|rerun| rerun.starts_with(cmd));
    let args = match &call {
        Call::Tool(tool, args) => {
            if *tool != found.tool {
                return None;
            }
            args.clone()
        }
        Call::Script(script) if again => script.args.clone(),
        Call::Script(script) => {
            let echoed = shellwords::last_command(&echoed(head, &script.name)?)?;
            let Some(Call::Tool(tool, mut args)) = self::call(&echoed) else {
                return None;
            };
            if tool != found.tool {
                return None;
            }
            args.extend(script.args.iter().cloned());
            args
        }
    };
    let added = filter(found, &args)?;
    if added.is_empty() || added.iter().map(String::len).sum::<usize>() > MAX_ADDED {
        return None;
    }
    let script = matches!(call, Call::Script(_));
    // cmd.exe, which runs a package's scripts on Windows, reads these itself.
    if cfg!(windows) && script && added.iter().any(|arg| arg.contains(['"', '%'])) {
        return None;
    }
    let quoted: Vec<String> = added.iter().map(|arg| quoted(arg)).collect();
    let dashes = match &call {
        Call::Script(script) if script.needs_dashes => " --",
        _ => "",
    };
    Some(format!("{cmd}{dashes} {}", quoted.join(" ")))
}

fn quoted(arg: &str) -> String {
    let plain = |c: char| c.is_ascii_alphanumeric() || "-_./:=@,+".contains(c);
    match arg.chars().all(plain) {
        true => arg.to_string(),
        false => shell_quote(arg),
    }
}

enum Call {
    Tool(Tool, Vec<String>),
    Script(Script),
}

struct Script {
    name: String,
    /// What the command itself passes on to the script.
    args: Vec<String>,
    /// npm keeps arguments to itself until "--".
    needs_dashes: bool,
}

/// What a command runs, past the settings and runners in front of it.
fn call(words: &[String]) -> Option<Call> {
    let mut words = words;
    loop {
        let first = words.first()?;
        let rest = &words[1..];
        let name = Path::new(first).file_name()?.to_str()?;
        let name = name.trim_end_matches(".exe").trim_end_matches(".cmd");
        words = match name {
            _ if is_setting(first) => rest,
            "env" | "cross-env" | "time" | "npx" | "bunx" | "dotenv" => {
                let skip = rest
                    .iter()
                    .take_while(|w| matches!(w.as_str(), "-y" | "--yes" | "--"));
                &rest[skip.count()..]
            }
            "uv" | "poetry" | "pipenv" | "pdm" | "hatch" | "rye" if rest.first()? == "run" => {
                &rest[1..]
            }
            "python" | "python3" | "py" if rest.first()? == "-m" => &rest[1..],
            "vitest" => return Some(Call::Tool(Tool::Vitest, after(rest, "run"))),
            "jest" => return Some(Call::Tool(Tool::Jest, rest.to_vec())),
            "mocha" => return Some(Call::Tool(Tool::Mocha, rest.to_vec())),
            "pytest" | "py.test" => return Some(Call::Tool(Tool::Pytest, rest.to_vec())),
            "playwright" if rest.first()? == "test" => {
                return Some(Call::Tool(Tool::Playwright, rest[1..].to_vec()))
            }
            "go" if rest.first()? == "test" => {
                return Some(Call::Tool(Tool::Go, rest[1..].to_vec()))
            }
            "cargo" => {
                let toolchain = usize::from(rest.first()?.starts_with('+'));
                let verb = rest.get(toolchain)?;
                let args = rest[toolchain + 1..].to_vec();
                return matches!(verb.as_str(), "test" | "t")
                    .then_some(Call::Tool(Tool::Cargo, args));
            }
            "npm" | "pnpm" | "yarn" | "bun" => {
                if name != "npm" && rest.first()? == "exec" {
                    &rest[1..]
                } else {
                    return script(name, rest);
                }
            }
            _ => return None,
        };
    }
}

fn is_setting(word: &str) -> bool {
    word.split_once('=').is_some_and(|(name, _)| {
        !name.is_empty() && name.chars().all(|c| c.is_ascii_alphanumeric() || c == '_')
    })
}

fn after(words: &[String], verb: &str) -> Vec<String> {
    let skip = usize::from(words.first().is_some_and(|word| word == verb));
    words[skip..].to_vec()
}

/// `npm test`, `npm run unit -- --bail`, `pnpm --filter web test`, `yarn unit`.
fn script(manager: &str, words: &[String]) -> Option<Call> {
    let mut at = 0;
    while words.get(at)?.starts_with('-') {
        let word = words[at].as_str();
        if matches!(word, "-s" | "--silent" | "-r" | "--recursive") {
            return None;
        }
        // Both take a value: `--filter web`, `-C web`, `--prefix web`.
        let takes_value = matches!(
            word,
            "-F" | "--filter" | "-C" | "--dir" | "--prefix" | "--cwd" | "-w" | "--workspace"
        );
        at += if takes_value { 2 } else { 1 };
    }
    let mut verb = words.get(at)?.as_str();
    if manager == "yarn" && verb == "workspace" {
        at += 2;
        verb = words.get(at)?.as_str();
    }
    let name = match verb {
        "run" | "run-script" => {
            at += 1;
            words.get(at)?.as_str()
        }
        "t" | "tst" if manager == "npm" => "test",
        "test" if manager != "bun" => "test",
        // `npm unit` isn't a script, and `bun test` is Bun's own runner.
        _ if matches!(manager, "npm" | "bun") => return None,
        _ => verb,
    };
    let rest = &words[at + 1..];
    let (args, needs_dashes) = match (manager, rest.iter().position(|word| word == "--")) {
        ("npm", Some(dashes)) => (rest[dashes + 1..].to_vec(), false),
        // npm's own, such as --workspace: never the script's.
        ("npm", None) if rest.iter().any(|w| matches!(w.as_str(), "-s" | "--silent")) => {
            return None
        }
        ("npm", None) => (Vec::new(), true),
        // They hand "--" on, and a tool reads what's after it as files.
        (_, Some(_)) => return None,
        (_, None) => (rest.to_vec(), false),
    };
    Some(Call::Script(Script {
        name: name.to_string(),
        args,
        needs_dashes,
    }))
}

/// The script a package manager says it runs: "> web@1.0.0 test" and then
/// "> vitest run", or "$ vitest run". With neither there's no telling.
fn echoed(head: &[String], script: &str) -> Option<String> {
    let named = head.windows(2).rev().find_map(|pair| {
        let mut title = pair[0].strip_prefix("> ")?.split(' ');
        let first = title.next()?;
        let is_it = first == script || title.next() == Some(script);
        is_it.then(|| pair[1].strip_prefix("> ")).flatten()
    });
    let mut printed = head.iter().filter_map(|line| line.strip_prefix("$ "));
    let only = printed.next().filter(|_| printed.next().is_none());
    named.or(only).map(str::to_string)
}

fn has(args: &[String], flags: &[&str]) -> bool {
    args.iter().any(|arg| {
        let name = arg.split_once('=').map_or(arg.as_str(), |(name, _)| name);
        flags.contains(&name)
    })
}

/// Files or folders the command already names: a word that is no flag, and
/// isn't a flag's value.
fn names_files(args: &[String]) -> bool {
    let value = |at: usize| at > 0 && args[at - 1].starts_with('-') && !args[at - 1].contains('=');
    (0..args.len()).any(|at| !args[at].starts_with('-') && !value(at))
}

/// Playwright takes its files as patterns; most names are one as they are.
fn pattern(file: &str) -> String {
    match file.contains(['[', ']', '(', ')', '{', '}', '+', '*', '?', '^', '$', '|']) {
        true => escape(file),
        false => file.to_string(),
    }
}

/// What to add so that only the failed tests run. Files that never got to
/// their tests have no names to pick: then it's every file with a failure.
fn filter(found: &Found, args: &[String]) -> Option<Vec<String>> {
    if has(args, &["--"]) && found.tool != Tool::Cargo {
        return None;
    }
    let mut files: Vec<String> = Vec::new();
    for failure in &found.failures {
        if !files.contains(&failure.spec) {
            files.push(failure.spec.clone());
        }
    }
    let whole_files = found
        .failures
        .iter()
        .any(|f| f.tag == NOT_RUN || f.title.is_empty());
    let names = |between: &str| {
        let title = |f: &super::Failure| {
            f.title
                .iter()
                .map(|t| escape(t))
                .collect::<Vec<_>>()
                .join(between)
        };
        found
            .failures
            .iter()
            .map(title)
            .collect::<Vec<_>>()
            .join("|")
    };
    let mut added = Vec::new();
    match found.tool {
        Tool::Vitest => {
            if has(args, &["-t", "--testNamePattern", "--test-name-pattern"])
                || (whole_files && names_files(args))
            {
                return None;
            }
            added.extend(files);
            if !whole_files {
                added.extend(["-t".into(), format!("(?:^| )(?:{})$", names(" (?:> )?"))]);
            }
        }
        Tool::Jest => {
            if has(
                args,
                &[
                    "-t",
                    "--testNamePattern",
                    "--runTestsByPath",
                    "--watch",
                    "--watchAll",
                ],
            ) {
                return None;
            }
            if !whole_files {
                added.extend(["-t".into(), format!("^(?:{})$", names(" "))]);
            }
            added.push("--runTestsByPath".into());
            added.extend(files);
        }
        Tool::Mocha => {
            if has(args, &["-g", "--grep", "-f", "--fgrep", "-i", "--invert"]) {
                return None;
            }
            added.extend(["-g".into(), format!("^(?:{})$", names(" "))]);
        }
        Tool::Playwright => {
            if names_files(args) || has(args, &["-g", "--grep", "--last-failed", "--shard"]) {
                return None;
            }
            added.extend(files.iter().map(|file| pattern(file)));
            let project = &found.failures.first()?.title.first()?;
            let one = found
                .failures
                .iter()
                .all(|f| f.title.first() == Some(project));
            if one && !project.is_empty() && !has(args, &["--project"]) {
                added.push(format!("--project={project}"));
            }
        }
        Tool::Pytest => {
            // It remembers what failed in its cache.
            if args.iter().any(|arg| arg.contains("no:cacheprovider")) {
                return None;
            }
            if !has(args, &["--lf", "--last-failed"]) {
                added.push("--lf".into());
            }
        }
        Tool::Cargo => {
            if !has(args, &["--"]) {
                added.push("--".into());
            }
            if !has(args, &["--exact"]) {
                added.push("--exact".into());
            }
            added.extend(found.failures.iter().map(|f| f.name.clone()));
        }
        Tool::Go => {
            if has(args, &["-args", "--args", "-json", "--json"]) {
                return None;
            }
            let mut tests: Vec<&str> = Vec::new();
            for failure in found.failures.iter().filter(|f| f.tag != NOT_RUN) {
                let test = failure.name.split('/').next().unwrap_or_default();
                if !tests.contains(&test) {
                    tests.push(test);
                }
            }
            if tests.is_empty() {
                return None;
            }
            added.extend(["-run".into(), format!("^({})$", tests.join("|"))]);
        }
        Tool::Node => return None,
    }
    Some(added)
}

#[cfg(test)]
#[path = "rerun_tests.rs"]
mod tests;
