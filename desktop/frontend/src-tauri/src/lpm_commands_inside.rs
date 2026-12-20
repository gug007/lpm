// What a project's folder holds where its old .lpm/commands list is about to be
// moved. The move runs by itself the first time a list is read, so a repo that
// planted links there would have lpm write its files wherever they point. A
// skill the person saves may follow a link (a checkout's shared skills are ones).
use crate::config::quote_remote_path;
use crate::lpm_commands_git::{CLAUDE_ROOT, SHARED_ROOT};
use crate::lpm_commands_local::{is_symlink, LEGACY_DIR, LEGACY_DONE};
use std::io::ErrorKind;
use std::path::Path;

fn leads_out(what: &str) -> String {
    format!("{what} leads out of the project's folder.")
}

/// Whether a file written at `path` lands in `root`, links followed. False for a
/// broken link, which a write would follow to make the file it names.
pub(crate) fn stays_inside(root: &Path, path: &Path) -> bool {
    let Ok(root) = std::fs::canonicalize(root) else {
        return false;
    };
    for at in path.ancestors() {
        match std::fs::symlink_metadata(at) {
            Ok(_) => return std::fs::canonicalize(at).is_ok_and(|real| real.starts_with(&root)),
            Err(e) if e.kind() == ErrorKind::NotFound => {}
            Err(_) => return false,
        }
    }
    false
}

/// Refuses a move that a link in the project `root` would lead out of it.
pub(crate) fn check_roots(
    root: &Path,
    skills: &Path,
    claude: &Path,
    legacy: &Path,
) -> Result<(), String> {
    for dir in [skills, claude, legacy] {
        if !stays_inside(root, dir) {
            return Err(leads_out(&dir.to_string_lossy()));
        }
    }
    let done = legacy.join(LEGACY_DONE);
    if is_symlink(&done) {
        return Err(leads_out(&done.to_string_lossy()));
    }
    Ok(())
}

/// Every name a root holds, whatever is behind it: a folder with no skill in it,
/// or a link to nothing, isn't a skill the list shows, and can't be written into.
pub(crate) fn held_names(skills: &Path, claude: &Path) -> Vec<String> {
    let names = |dir: &Path, with_links: bool| -> Vec<String> {
        let Ok(entries) = std::fs::read_dir(dir) else {
            return Vec::new();
        };
        entries
            .flatten()
            .filter(|e| with_links || !is_symlink(&e.path()))
            .map(|e| e.file_name().to_string_lossy().to_lowercase())
            .collect()
    };
    [names(skills, true), names(claude, false)].concat()
}

/// `check_roots` and `held_names` on a host, one name a line. A host's files are
/// written beside their place first, so that name can't be a link either.
pub(crate) fn remote_script(root: &str) -> String {
    format!(
        "cd {root} || exit 1
P=$(pwd -P)
P=${{P%/}}
out() {{ echo \"$1 leads out of the project's folder.\" >&2; exit 1; }}
for d in {shared} {claude} .lpm/{legacy}; do
  at=$d
  while [ ! -e \"$at\" ] && [ ! -L \"$at\" ]; do at=$(dirname \"$at\"); done
  real=$(cd \"$at\" 2>/dev/null && pwd -P) || out \"$d\"
  case \"$real/\" in \"$P\"/*) ;; *) out \"$d\";; esac
done
for f in .lpm/{legacy}/{done} .lpm/{legacy}/{done}.lpmtmp; do
  if [ -L \"$f\" ]; then out \"$f\"; fi
done
for e in {shared}/*; do
  if [ -e \"$e\" ] || [ -L \"$e\" ]; then printf '%s\\n' \"${{e##*/}}\"; fi
done
for e in {claude}/*; do
  if [ -e \"$e\" ] && [ ! -L \"$e\" ]; then printf '%s\\n' \"${{e##*/}}\"; fi
done
",
        root = quote_remote_path(root),
        shared = SHARED_ROOT,
        claude = CLAUDE_ROOT,
        legacy = LEGACY_DIR,
        done = LEGACY_DONE,
    )
}

pub(crate) fn parse_names(bytes: &[u8]) -> Vec<String> {
    String::from_utf8_lossy(bytes)
        .lines()
        .map(str::to_lowercase)
        .collect()
}

#[cfg(all(test, unix))]
#[path = "lpm_commands_inside_tests.rs"]
mod tests;
