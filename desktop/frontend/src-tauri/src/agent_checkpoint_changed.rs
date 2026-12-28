//! What differs between two saved copies (agent_checkpoint_git.rs), file by
//! file, for the dialog that names what an undo changes.
use crate::agent_checkpoint_git::{run, DIFF};
use serde::Serialize;

/// A file an undo puts back, with what the agent did to it.
#[derive(Serialize, Clone, Debug, PartialEq, Default)]
#[serde(rename_all = "camelCase")]
pub struct Changed {
    /// From the worktree's top.
    pub path: String,
    /// Lines; both 0 for a binary file.
    pub added: u32,
    pub removed: u32,
    /// It wasn't there before, so undoing deletes it.
    #[serde(skip_serializing_if = "std::ops::Not::not")]
    pub created: bool,
    /// The agent deleted it, so undoing brings it back.
    #[serde(skip_serializing_if = "std::ops::Not::not")]
    pub deleted: bool,
    /// The name it had before the agent renamed it: undoing gives it back.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub from: Option<String>,
}

/// The file that `file` was renamed from or to between `from` and `to`, as (old
/// name, new name) with `file` one of them.
pub(crate) fn renamed(
    cwd: &str,
    from: &str,
    to: &str,
    file: &str,
) -> Result<Option<(String, String)>, String> {
    let args = [
        "diff-tree",
        "-r",
        "-M",
        "--diff-filter=R",
        "--name-status",
        "-z",
        "--ignore-submodules=all",
        from,
        to,
    ];
    let out = run(cwd, &args, None)?;
    let out = String::from_utf8_lossy(&out);
    let fields: Vec<&str> = out.split('\0').collect();
    Ok(fields
        .chunks_exact(3)
        .find(|renamed| renamed[2] == file)
        .map(|renamed| (renamed[1].to_string(), renamed[2].to_string())))
}

/// The files that differ from `from` to `to`, by path.
pub(crate) fn changed(cwd: &str, from: &str, to: &str) -> Result<Vec<Changed>, String> {
    let mut args = vec!["diff-tree", "--raw", "--numstat", "-z"];
    args.extend(DIFF);
    args.extend([from, to]);
    let out = run(cwd, &args, None)?;
    Ok(read(&String::from_utf8_lossy(&out)))
}

/// `git diff-tree --raw --numstat -z`: every file's ":<modes> <shas> <status>"
/// with its path after it, then every file's "<added>\t<removed>\t<path>".
fn read(out: &str) -> Vec<Changed> {
    let mut files: Vec<Changed> = Vec::new();
    let mut fields = out.split('\0').filter(|field| !field.is_empty());
    while let Some(field) = fields.next() {
        if field.starts_with(':') {
            let status = field.rsplit(' ').next().unwrap_or_default();
            files.push(Changed {
                path: fields.next().unwrap_or_default().to_string(),
                created: status == "A",
                deleted: status == "D",
                ..Changed::default()
            });
            continue;
        }
        let mut counts = field.splitn(3, '\t');
        let (added, removed) = (counts.next(), counts.next());
        let Some(path) = counts.next() else {
            continue;
        };
        if let Ok(at) = files.binary_search_by(|file| file.path.as_str().cmp(path)) {
            let lines = |n: Option<&str>| n.and_then(|n| n.parse().ok()).unwrap_or(0);
            files[at].added = lines(added);
            files[at].removed = lines(removed);
        }
    }
    files
}

#[cfg(test)]
#[path = "agent_checkpoint_changed_tests.rs"]
mod tests;
