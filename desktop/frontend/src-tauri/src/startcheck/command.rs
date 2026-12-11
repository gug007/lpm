//! A service's command read as the programs it runs and the folder each runs
//! in. Anything this can't follow (a substitution, a loop) reads as nothing, so
//! a check is never made on a guess.
use std::path::{Path, PathBuf};

#[derive(Debug, Clone, PartialEq)]
pub(super) struct Step {
    pub dir: PathBuf,
    pub program: String,
    pub args: Vec<String>,
}

impl Step {
    pub fn arg(&self, at: usize) -> &str {
        self.args.get(at).map_or("", String::as_str)
    }

    pub fn has(&self, words: &[&str]) -> bool {
        self.args.iter().any(|a| words.contains(&a.as_str()))
    }

    /// Run by a path rather than looked up on PATH.
    pub fn by_path(&self) -> bool {
        self.program.contains(['/', '\\'])
    }

    /// Puts packages in place itself.
    pub fn installs(&self) -> bool {
        match self.program.as_str() {
            "yarn" if self.args.is_empty() => true,
            "npm" | "pnpm" | "yarn" | "bun" | "bundle" | "composer" | "pip" | "pip3" | "poetry"
            | "pipenv" => self.has(&["install", "i", "ci", "add", "update"]),
            "uv" => self.has(&["sync", "pip", "venv"]),
            "mix" => self.has(&["deps.get", "setup"]),
            "python" | "python3" => self.has(&["pip", "venv"]),
            _ => false,
        }
    }
}

/// Programs that only run the one named after them.
const WRAPPERS: &[&str] = &[
    "exec",
    "env",
    "time",
    "nohup",
    "command",
    "cross-env",
    "caffeinate",
];

/// Programs that change what the ones after them find or read: a secrets
/// manager, a version manager, a shell that loads its own environment.
const CHANGES_ENV: &[&str] = &[
    "source",
    ".",
    "eval",
    "nvm",
    "fnm",
    "asdf",
    "mise",
    "rtx",
    "direnv",
    "nix",
    "nix-shell",
    "devbox",
    "flox",
    "op",
    "doppler",
    "infisical",
    "dotenvx",
    "dotenv",
    "vault",
    "chamber",
    "aws-vault",
    "sops",
    "teller",
    "envchain",
    "sudo",
    "ssh",
    "pkgx",
    "tea",
];

pub(super) fn steps(cmd: &str, dir: &Path) -> Option<Vec<Step>> {
    let mut dir = dir.to_path_buf();
    let mut out = Vec::new();
    for words in lines(cmd)? {
        let mut words = words.into_iter().peekable();
        while words.peek().is_some_and(|w| {
            assigns(w) || WRAPPERS.contains(&w.as_str()) || matches!(w.as_str(), "(" | "{")
        }) {
            words.next();
        }
        let Some(program) = words.next() else {
            continue;
        };
        let args: Vec<String> = words.filter(|w| !matches!(w.as_str(), ")" | "}")).collect();
        match program.as_str() {
            "if" | "for" | "while" | "until" | "case" | "function" | "select" | "then" | "do"
            | "[[" => return None,
            "cd" | "pushd" => {
                dir = crate::project_paths::fold(
                    &dir.join(args.first().filter(|to| !to.starts_with(['~', '$', '-']))?),
                )
            }
            _ => out.push(Step {
                dir: dir.clone(),
                program,
                args,
            }),
        }
    }
    Some(out)
}

/// Whether a step before `at`, or the step itself, changes what `at` finds.
pub(super) fn env_changed(steps: &[Step], at: usize) -> bool {
    steps[..=at]
        .iter()
        .any(|s| CHANGES_ENV.contains(&s.program.as_str()))
}

fn assigns(word: &str) -> bool {
    word.split_once('=').is_some_and(|(name, _)| {
        !name.is_empty()
            && !name.starts_with(|c: char| c.is_ascii_digit())
            && name.chars().all(|c| c.is_ascii_alphanumeric() || c == '_')
    })
}

/// The command split at `&&`, `||`, `|`, `;` and `&`, each part as its words.
/// None when it holds something only a shell can work out.
fn lines(cmd: &str) -> Option<Vec<Vec<String>>> {
    let mut out: Vec<Vec<String>> = vec![Vec::new()];
    let mut word = String::new();
    let mut open = false;
    let mut quote: Option<char> = None;
    let mut chars = cmd.chars().peekable();
    while let Some(c) = chars.next() {
        if c == '`' && quote != Some('\'') {
            return None;
        }
        if c == '$' && quote != Some('\'') && chars.peek() == Some(&'(') {
            return None;
        }
        if let Some(q) = quote {
            match c {
                _ if c == q => quote = None,
                '\\' if q == '"' && matches!(chars.peek(), Some('"' | '\\' | '$')) => {
                    word.extend(chars.next())
                }
                _ => word.push(c),
            }
            continue;
        }
        match c {
            '\'' | '"' => {
                quote = Some(c);
                open = true;
            }
            '\\' if cfg!(unix) || chars.peek() == Some(&'\n') => {
                let next = chars.next();
                if next != Some('\n') {
                    word.extend(next);
                    open = true;
                }
            }
            '<' if chars.peek() == Some(&'<') => return None,
            '#' if !open && word.is_empty() => {
                while chars.peek().is_some_and(|c| *c != '\n') {
                    chars.next();
                }
            }
            '&' if word.ends_with('>') || chars.peek() == Some(&'>') => word.push(c),
            ';' | '|' | '&' | '\n' | '(' | ')' => {
                end_word(&mut out, &mut word, &mut open);
                if out.last().is_some_and(|w| !w.is_empty()) {
                    out.push(Vec::new());
                }
            }
            c if c.is_whitespace() => end_word(&mut out, &mut word, &mut open),
            _ => word.push(c),
        }
    }
    if quote.is_some() {
        return None;
    }
    end_word(&mut out, &mut word, &mut open);
    out.retain(|words| !words.is_empty());
    Some(out)
}

fn end_word(out: &mut [Vec<String>], word: &mut String, open: &mut bool) {
    if !word.is_empty() || *open {
        if let Some(line) = out.last_mut() {
            line.push(std::mem::take(word));
        }
    }
    *open = false;
}
