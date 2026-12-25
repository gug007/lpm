//! What a server is asked to list one of its folders, and its answer.
//!
//! The path is an argument of the script, never part of it, so nothing typed or
//! named there can run. The answer's fields end in NUL, which no file name
//! holds, behind a mark of its own: whatever the login prints first (a banner,
//! a `fortune`) is not taken for a folder.
use crate::config;
use serde::Serialize;

/// Names sent back at most; the rest are only counted.
const MAX_NAMES: usize = 5000;
const MARK: &[u8] = b"\0LPM-FOLDERS\0";

/// `$1` is the folder, and `$2` is set when the home folder will do instead. On
/// one line, as csh ends a quoted text at a line break. `*/` also matches links
/// to folders, and `cd` keeps the way it came: a `current` that points at
/// today's release stays `current`.
const SCRIPT: &str = concat!(
    r#"unset CDPATH; say() { printf '%s\000' "$1"; }; "#,
    r#"why() { if [ -d "$1" ]; then say denied; return; fi; "#,
    r#"if [ -e "$1" ]; then say file; return; fi; a=$1; "#,
    r#"while [ ! -e "$a" ]; do case $a in */*) a=${a%/*}; [ -n "$a" ] || a=/;; *) a=.;; esac; done; "#,
    r#"if [ -d "$a" ] && [ ! -x "$a" ]; then say denied; else say missing; fi; }; "#,
    r#"case $1 in ''|'~') p=$HOME;; '~/'*) p=$HOME/${1#??};; /*) p=$1;; *) p=./$1;; esac; "#,
    r#"printf '\000LPM-FOLDERS\000'; "#,
    r#"if cd "$p" 2>/dev/null; then say ''; else why "$p"; "#,
    r#"[ -n "$2" ] || exit 0; cd "$HOME" 2>/dev/null || exit 0; fi; "#,
    r#"pwd; printf '\000'; if [ -r . ]; then say yes; else say no; fi; n=0; "#,
    r#"for d in */; do [ -d "$d" ] || continue; n=$((n+1)); "#,
    r#"[ "$n" -gt "$3" ] || say "${d%/}"; done; say ''; say "$n""#,
);

/// The folder's own path and what is in it.
#[derive(Serialize, Debug, PartialEq, Default)]
#[serde(rename_all = "camelCase")]
pub(crate) struct Listing {
    pub path: String,
    pub parent: Option<String>,
    pub dirs: Vec<String>,
    /// More than `dirs` holds in a folder with thousands of them.
    pub total: usize,
    /// False for one that can be opened but not looked into.
    pub readable: bool,
    /// Why the folder asked for isn't the one shown.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub note: Option<String>,
}

#[derive(Debug, PartialEq, Clone, Copy)]
pub(crate) enum Problem {
    Missing,
    Denied,
    NotAFolder,
}

#[derive(Debug, PartialEq, Default)]
pub(crate) struct Answer {
    pub problem: Option<Problem>,
    pub listing: Option<Listing>,
}

pub(crate) fn command(path: &str, or_home: bool) -> String {
    format!(
        "exec sh -c {} sh {} {} {MAX_NAMES}",
        config::shell_quote(SCRIPT),
        config::shell_quote(path.trim()),
        if or_home { "home" } else { "''" },
    )
}

/// None when the script never ran, or was cut off half way.
pub(crate) fn parse(out: &[u8]) -> Option<Answer> {
    let at = out.windows(MARK.len()).position(|w| w == MARK)? + MARK.len();
    let mut fields = out[at..].split(|b| *b == 0);
    let problem = match fields.next()? {
        b"" => None,
        b"missing" => Some(Problem::Missing),
        b"denied" => Some(Problem::Denied),
        b"file" => Some(Problem::NotAFolder),
        _ => return None,
    };
    let Some(path) = fields.next().filter(|p| !p.is_empty()) else {
        return problem.map(|p| Answer {
            problem: Some(p),
            listing: None,
        });
    };
    let path = std::str::from_utf8(path.strip_suffix(b"\n").unwrap_or(path)).ok()?;
    let readable = fields.next()? == b"yes";
    let mut dirs = Vec::new();
    for name in fields.by_ref() {
        if name.is_empty() {
            let total = std::str::from_utf8(fields.next()?).ok()?.parse().ok()?;
            dirs.sort_by_key(|n: &String| n.to_lowercase());
            return Some(Answer {
                problem,
                listing: Some(Listing {
                    path: path.to_string(),
                    parent: parent(path),
                    dirs,
                    total,
                    readable,
                    note: None,
                }),
            });
        }
        // One that isn't UTF-8 couldn't be opened by the name shown for it.
        if let Ok(name) = std::str::from_utf8(name) {
            dirs.push(name.to_string());
        }
    }
    None
}

fn parent(path: &str) -> Option<String> {
    let path = path.trim_end_matches('/');
    let (above, _) = path.rsplit_once('/')?;
    Some(if above.is_empty() { "/" } else { above }.to_string())
}

#[cfg(test)]
#[path = "sshfolderlist_tests.rs"]
mod tests;
