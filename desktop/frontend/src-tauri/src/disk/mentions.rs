//! What the files of a project mention.
use crate::git;
use std::path::Path;

/// Which of `names` are in the files under `root` that Git doesn't ignore; `like` are
/// the patterns of the ones to read, none for all of them.
pub(super) fn in_files(root: &Path, names: &[String], like: &[&str]) -> Result<Vec<String>, String> {
    let mut args = vec!["grep", "--no-index", "--exclude-standard", "-ohwF"];
    for name in names {
        args.extend(["-e", name]);
    }
    args.push("--");
    args.extend(like);
    let out = git::git_command(&root.to_string_lossy(), &args, &[])
        .output()
        .map_err(|e| e.to_string())?;
    // 1 is that there are none.
    if !matches!(out.status.code(), Some(0 | 1)) {
        return Err(String::from_utf8_lossy(&out.stderr).trim().to_string());
    }
    let said = String::from_utf8_lossy(&out.stdout);
    let mut found: Vec<String> = said.lines().map(str::to_string).collect();
    found.sort_unstable();
    found.dedup();
    Ok(found)
}
