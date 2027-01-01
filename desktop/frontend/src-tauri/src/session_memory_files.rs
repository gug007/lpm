// Session-memory files: `~/.lpm/memory/<project>/<session>.md`.
//
// They live in the lpm config dir rather than inside the checkout (the
// precedent is ~/.lpm/notes/<project> and the per-project instructions dir), so
// memory survives a moved or deleted working copy, never shows up in a diff,
// and needs no gitignore handling at all. Agent CLIs write the same files
// through the lpm-memory skill while the pane is open, so a save is
// compare-and-swap against the text the UI loaded — an agent's newer entry is
// never silently clobbered.
//
// Which project's folder that is comes from session_memory_scope: a duplicate
// shares its original's.
use serde::Serialize;
use std::path::Path;
use std::time::UNIX_EPOCH;

const MAX_DOC_BYTES: u64 = 1024 * 1024;
const TOO_LARGE: &str =
    "_This session file is too large to show here. Open it from ~/.lpm/memory/._";
const MAX_NAME_LEN: usize = 64;
const BAD_NAME: &str = "A session name may only use lowercase letters, numbers and dashes.";

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MemorySession {
    pub name: String,
    pub title: String,
    /// Absolute path to the file — the composer's "@" mention inserts it, so it
    /// has to resolve from any terminal's cwd.
    pub path: String,
    pub updated_at: i64,
    pub size: u64,
    pub content: String,
}

/// `dir` is the memory directory the project shares (`~/.lpm/memory/<project>`,
/// the original's for a duplicate), filled in even when `exists` is false.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MemoryState {
    pub exists: bool,
    pub dir: String,
    pub sessions: Vec<MemorySession>,
}

/// The project's folder. The project must exist and be local: an SSH project's
/// agents run on the other host, where this Mac's ~/.lpm/memory means nothing.
/// The root itself is no longer used for storage, so a rootless project is fine.
pub(crate) fn ensure_local_project(project: &str) -> Result<String, String> {
    if project == crate::config::RESERVED_PROJECT_NAME {
        return Ok(crate::config::global_root());
    }
    let (root, is_remote) = crate::config::project_root(project)?;
    if is_remote {
        return Err("Session memory isn't available for SSH projects.".into());
    }
    Ok(root)
}

#[tauri::command(async)]
pub fn read_memory_sessions(project: String) -> Result<MemoryState, String> {
    ensure_local_project(&project)?;
    read_sessions_at(&crate::session_memory_scope::memory_dir(&project)?)
}

fn read_sessions_at(dir: &Path) -> Result<MemoryState, String> {
    let dir_str = dir.to_string_lossy().into_owned();
    let entries = match std::fs::read_dir(dir) {
        Ok(entries) => entries,
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => {
            return Ok(MemoryState {
                exists: false,
                dir: dir_str,
                sessions: Vec::new(),
            })
        }
        Err(e) => return Err(format!("Can't open the folder {dir_str}: {e}")),
    };
    let mut sessions: Vec<MemorySession> = entries.flatten().filter_map(read_session).collect();
    sessions.sort_by(|a, b| {
        b.updated_at
            .cmp(&a.updated_at)
            .then_with(|| a.name.cmp(&b.name))
    });
    Ok(MemoryState {
        exists: true,
        dir: dir_str,
        sessions,
    })
}

fn read_session(entry: std::fs::DirEntry) -> Option<MemorySession> {
    let path = entry.path();
    if path.extension().and_then(|e| e.to_str()) != Some("md") {
        return None;
    }
    let name = path.file_stem().and_then(|s| s.to_str())?;
    if name.is_empty() || name.starts_with('.') {
        return None;
    }
    let meta = entry.metadata().ok()?;
    if !meta.is_file() {
        return None;
    }
    let content = if meta.len() > MAX_DOC_BYTES {
        TOO_LARGE.to_string()
    } else {
        std::fs::read_to_string(&path).ok()?
    };
    let updated_at = meta
        .modified()
        .ok()
        .and_then(|m| m.duration_since(UNIX_EPOCH).ok())
        .map(|d| d.as_secs() as i64)
        .unwrap_or(0);
    Some(MemorySession {
        title: title_of(&content, name),
        name: name.to_string(),
        path: path.to_string_lossy().into_owned(),
        updated_at,
        size: meta.len(),
        content,
    })
}

fn title_of(content: &str, name: &str) -> String {
    let heading = content
        .lines()
        .find(|l| l.trim_start().starts_with('#'))
        .map(|l| l.trim_start().trim_start_matches('#').trim())
        .unwrap_or_default();
    if heading.is_empty() {
        name.to_string()
    } else {
        heading.to_string()
    }
}

/// `^[a-z0-9][a-z0-9-]{0,63}$` — the slug becomes a filename, so nothing that
/// could traverse, hide, or collide case-insensitively is allowed through.
pub(crate) fn is_valid_name(name: &str) -> bool {
    let bytes = name.as_bytes();
    if bytes.is_empty() || bytes.len() > MAX_NAME_LEN {
        return false;
    }
    let head_ok = bytes[0].is_ascii_lowercase() || bytes[0].is_ascii_digit();
    head_ok
        && bytes
            .iter()
            .all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || *b == b'-')
}

fn check_name(name: &str) -> Result<(), String> {
    if !is_valid_name(name) {
        return Err(BAD_NAME.into());
    }
    if cfg!(windows) && is_windows_device_name(name) {
        return Err(format!(
            "“{name}” is a name Windows reserves, so it can't be a session name."
        ));
    }
    Ok(())
}

/// Agents name files freely, and a session the pane lists is one it must be able
/// to edit, rename and delete, so a name outside the rules passes once its file
/// is there. It still can't point outside the folder.
fn check_known_name(dir: &Path, name: &str) -> Result<(), String> {
    let plain = !name.is_empty() && !name.starts_with('.') && !name.contains(['/', '\\', ':']);
    if plain && !is_valid_name(name) && is_listed(dir, name) {
        return Ok(());
    }
    check_name(name)
}

/// By its exact spelling: a disk that ignores case would find `keep.md` for `Keep`.
fn is_listed(dir: &Path, name: &str) -> bool {
    let file = format!("{name}.md");
    std::fs::read_dir(dir).is_ok_and(|entries| {
        entries
            .flatten()
            .any(|e| e.file_name() == file.as_str() && e.path().is_file())
    })
}

/// `con.md` and friends open a device, not a file, on Windows.
fn is_windows_device_name(name: &str) -> bool {
    matches!(name, "con" | "prn" | "aux" | "nul")
        || ((name.starts_with("com") || name.starts_with("lpt"))
            && name.len() == 4
            && name.as_bytes()[3].is_ascii_digit())
}

/// `baseline` is the content the caller last loaded: Some means "only write if
/// the file still reads exactly like this", None means overwrite unconditionally.
#[tauri::command(async)]
pub fn write_memory_session(
    project: String,
    name: String,
    content: String,
    baseline: Option<String>,
) -> Result<(), String> {
    ensure_local_project(&project)?;
    write_session_at(
        &crate::session_memory_scope::memory_dir(&project)?,
        &name,
        &content,
        baseline.as_deref(),
    )
}

pub(crate) fn write_session_at(
    dir: &Path,
    name: &str,
    content: &str,
    baseline: Option<&str>,
) -> Result<(), String> {
    check_known_name(dir, name)?;
    let path = dir.join(format!("{name}.md"));
    if let Some(expected) = baseline {
        let current = match std::fs::read(&path) {
            Ok(bytes) => Some(String::from_utf8_lossy(&bytes).into_owned()),
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => None,
            Err(e) => return Err(format!("cannot read {}: {e}", path.display())),
        };
        let unchanged = match current {
            Some(ref on_disk) => on_disk == expected,
            None => expected.is_empty(),
        };
        if !unchanged {
            return Err("modified".into());
        }
    }
    std::fs::create_dir_all(dir).map_err(|e| format!("cannot create {}: {e}", dir.display()))?;
    crate::fsatomic::write(
        &path,
        content.as_bytes(),
        crate::fsatomic::Mode::Preserve(0o644),
    )
    .map_err(|e| format!("cannot write {}: {e}", path.display()))
}

/// Deleting takes no baseline: the user is throwing the whole session away, so
/// an agent having appended to it since the pane loaded doesn't change the
/// decision. An already-missing file is success — another window or an agent
/// getting there first is the same outcome the caller asked for.
#[tauri::command(async)]
pub fn delete_memory_session(project: String, name: String) -> Result<(), String> {
    ensure_local_project(&project)?;
    delete_session_at(&crate::session_memory_scope::memory_dir(&project)?, &name)
}

fn delete_session_at(dir: &Path, name: &str) -> Result<(), String> {
    check_known_name(dir, name)?;
    let path = dir.join(format!("{name}.md"));
    match std::fs::remove_file(&path) {
        Ok(()) => Ok(()),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(()),
        Err(e) => Err(format!("cannot delete {}: {e}", path.display())),
    }
}

/// Renaming moves the file and leaves its text alone: what changes is the id an
/// agent continues the work by. Unlike delete this refuses to act on a missing
/// or an already-taken name — merging two workstreams into one file, or
/// resurrecting a session an agent just removed, is never what was meant.
#[tauri::command(async)]
pub fn rename_memory_session(
    project: String,
    name: String,
    new_name: String,
) -> Result<(), String> {
    ensure_local_project(&project)?;
    rename_session_at(
        &crate::session_memory_scope::memory_dir(&project)?,
        &name,
        &new_name,
    )
}

fn rename_session_at(dir: &Path, from: &str, to: &str) -> Result<(), String> {
    check_known_name(dir, from)?;
    check_name(to)?;
    if from == to {
        return Ok(());
    }
    let src = dir.join(format!("{from}.md"));
    let dst = dir.join(format!("{to}.md"));
    if !src.is_file() {
        return Err("This session was removed.".into());
    }
    // `Auth.md` and `auth.md` are one file on a disk that ignores case.
    let same_file = from.eq_ignore_ascii_case(to)
        && matches!((src.canonicalize(), dst.canonicalize()), (Ok(a), Ok(b)) if a == b);
    if dst.exists() && !same_file {
        return Err(format!("“{to}” is already taken by another session."));
    }
    std::fs::rename(&src, &dst).map_err(|e| format!("cannot rename {}: {e}", src.display()))
}

/// Drop a removed project's own memory folder. Numbered duplicate names get
/// reused, so the next project under a reused name must not inherit the old
/// one's sessions — the same reason notes and the instructions dir are purged
/// there. Deliberately `own_memory_dir`, not the shared one: this runs for
/// duplicates, whose sessions belong to an original that is staying. Routed
/// through it so the name guard stands between a config value and a recursive
/// delete; an unusable name removes nothing.
pub fn purge_project(project: &str) {
    let Ok(dir) = crate::session_memory_scope::own_memory_dir(project) else {
        return;
    };
    let _ = crate::config::remove_dir_all_retry(&dir);
}

#[cfg(test)]
mod tests {
    use super::*;

    fn write_memory(dir: &Path, name: &str, body: &str) {
        std::fs::create_dir_all(dir).unwrap();
        std::fs::write(dir.join(name), body).unwrap();
    }

    fn names(state: &MemoryState) -> Vec<&str> {
        state.sessions.iter().map(|s| s.name.as_str()).collect()
    }

    fn set_mtime(path: &Path, when: std::time::SystemTime) {
        let file = std::fs::File::options().write(true).open(path).unwrap();
        file.set_modified(when).unwrap();
    }

    #[test]
    fn a_folder_that_cannot_be_read_is_an_error_not_an_empty_one() {
        let tmp = tempfile::tempdir().unwrap();
        let dir = tmp.path().join("web");
        assert!(!read_sessions_at(&dir).unwrap().exists);
        std::fs::write(&dir, "not a folder").unwrap();
        assert!(read_sessions_at(&dir).is_err());
    }

    #[test]
    fn missing_dir_reports_not_exists_with_the_dir() {
        let tmp = tempfile::tempdir().unwrap();
        let dir = tmp.path().join("memory").join("web");
        let state = read_sessions_at(&dir).unwrap();
        assert!(!state.exists);
        assert!(state.sessions.is_empty());
        assert_eq!(state.dir, dir.to_string_lossy());
    }

    #[test]
    fn empty_dir_exists_with_no_sessions() {
        let tmp = tempfile::tempdir().unwrap();
        std::fs::create_dir_all(tmp.path()).unwrap();
        let state = read_sessions_at(tmp.path()).unwrap();
        assert!(state.exists);
        assert!(state.sessions.is_empty());
    }

    #[test]
    fn reads_newest_first_skipping_non_markdown_and_dotfiles() {
        let tmp = tempfile::tempdir().unwrap();
        let dir = tmp.path();
        write_memory(dir, "old.md", "# Old work");
        write_memory(dir, "new.md", "# New work");
        write_memory(dir, "notes.txt", "skip");
        write_memory(dir, ".hidden.md", "skip");
        std::fs::create_dir(dir.join("sub.md")).unwrap();

        let now = std::time::SystemTime::now();
        set_mtime(
            &dir.join("old.md"),
            now - std::time::Duration::from_secs(3600),
        );
        set_mtime(&dir.join("new.md"), now);

        let state = read_sessions_at(dir).unwrap();
        assert_eq!(names(&state), ["new", "old"]);
        assert_eq!(state.sessions[0].title, "New work");
        assert_eq!(state.sessions[0].content, "# New work");
        assert_eq!(state.sessions[0].size, "# New work".len() as u64);
        assert!(state.sessions[0].updated_at > state.sessions[1].updated_at);
    }

    /// The composer's "@" mention inserts this path from a terminal whose cwd is
    /// the project checkout, which no longer contains the file.
    #[test]
    fn each_session_carries_its_absolute_path() {
        let tmp = tempfile::tempdir().unwrap();
        write_memory(tmp.path(), "auth-refactor.md", "# Auth");
        let state = read_sessions_at(tmp.path()).unwrap();
        let expected = tmp.path().join("auth-refactor.md");
        assert_eq!(state.sessions[0].path, expected.to_string_lossy());
        assert!(Path::new(&state.sessions[0].path).is_absolute());
    }

    #[test]
    fn title_falls_back_to_the_slug() {
        assert_eq!(
            title_of("# Auth refactor\n\n## Goal", "auth"),
            "Auth refactor"
        );
        assert_eq!(title_of("   ###  Deep  \n", "auth"), "Deep");
        assert_eq!(title_of("no heading at all\n", "auth"), "auth");
        assert_eq!(title_of("", "auth"), "auth");
        assert_eq!(
            title_of("#\n# Real\n", "auth"),
            "auth",
            "an empty heading is not a title"
        );
    }

    #[test]
    fn oversized_files_come_back_as_a_placeholder() {
        let tmp = tempfile::tempdir().unwrap();
        let big = "x".repeat(MAX_DOC_BYTES as usize + 1);
        write_memory(tmp.path(), "huge.md", &big);
        let state = read_sessions_at(tmp.path()).unwrap();
        assert_eq!(state.sessions[0].content, TOO_LARGE);
        assert_eq!(state.sessions[0].size, big.len() as u64);
        assert_eq!(state.sessions[0].title, "huge");
    }

    #[test]
    fn rejects_names_that_are_not_plain_slugs() {
        for bad in [
            "",
            "../x",
            "a/b",
            ".hidden",
            "X",
            "Auth",
            "café",
            "a_b",
            "a b",
            "-lead",
            "a.md",
            &"a".repeat(MAX_NAME_LEN + 1),
        ] {
            assert!(!is_valid_name(bad), "{bad:?} should be rejected");
        }
        for good in [
            "a",
            "9",
            "auth-refactor",
            "fix-2-freeze",
            &"a".repeat(MAX_NAME_LEN),
        ] {
            assert!(is_valid_name(good), "{good:?} should be accepted");
        }
    }

    #[test]
    fn windows_device_names_are_recognised() {
        for device in ["con", "prn", "aux", "nul", "com1", "lpt9"] {
            assert!(is_windows_device_name(device), "{device}");
        }
        for name in ["console", "com", "com10", "lpt-1", "nul-check", "auth"] {
            assert!(!is_windows_device_name(name), "{name}");
        }
    }

    #[cfg(windows)]
    #[test]
    fn a_device_name_is_refused_for_what_it_is() {
        let err = check_name("con").unwrap_err();
        assert_ne!(err, BAD_NAME);
        assert!(err.contains("reserves"), "{err}");
        assert_eq!(check_name("Con").unwrap_err(), BAD_NAME);
    }

    #[test]
    fn write_rejects_a_bad_name_before_touching_the_disk() {
        let tmp = tempfile::tempdir().unwrap();
        let dir = tmp.path().join("web");
        assert!(write_session_at(&dir, "../escape", "x", None).is_err());
        assert!(!dir.exists());
    }

    #[test]
    fn write_creates_the_project_dir_and_the_file() {
        let tmp = tempfile::tempdir().unwrap();
        let dir = tmp.path().join("memory").join("web");
        write_session_at(&dir, "auth-refactor", "# Auth\n", None).unwrap();
        assert_eq!(
            std::fs::read_to_string(dir.join("auth-refactor.md")).unwrap(),
            "# Auth\n"
        );
    }

    #[test]
    fn cas_rejects_a_stale_baseline() {
        let tmp = tempfile::tempdir().unwrap();
        write_memory(tmp.path(), "auth.md", "on disk");

        let err = write_session_at(tmp.path(), "auth", "mine", Some("what I loaded")).unwrap_err();
        assert_eq!(err, "modified");
        assert_eq!(
            std::fs::read_to_string(tmp.path().join("auth.md")).unwrap(),
            "on disk"
        );

        write_session_at(tmp.path(), "auth", "mine", Some("on disk")).unwrap();
        assert_eq!(
            std::fs::read_to_string(tmp.path().join("auth.md")).unwrap(),
            "mine"
        );
    }

    #[test]
    fn cas_treats_a_missing_file_as_empty() {
        let tmp = tempfile::tempdir().unwrap();
        // Someone else deleted (or never created) the file the UI thinks it loaded.
        let err = write_session_at(tmp.path(), "gone", "mine", Some("had content")).unwrap_err();
        assert_eq!(err, "modified");
        // An empty baseline is the "new file" case and goes through.
        write_session_at(tmp.path(), "fresh", "mine", Some("")).unwrap();
        assert_eq!(
            std::fs::read_to_string(tmp.path().join("fresh.md")).unwrap(),
            "mine"
        );
    }

    #[test]
    fn delete_removes_only_the_named_session() {
        let tmp = tempfile::tempdir().unwrap();
        write_memory(tmp.path(), "auth.md", "# Auth");
        write_memory(tmp.path(), "freeze.md", "# Freeze");

        delete_session_at(tmp.path(), "auth").unwrap();
        assert!(!tmp.path().join("auth.md").exists());
        assert!(tmp.path().join("freeze.md").exists());

        // Whoever deletes second must not see an error.
        delete_session_at(tmp.path(), "auth").unwrap();
    }

    #[test]
    fn delete_rejects_a_bad_name_before_touching_the_disk() {
        let tmp = tempfile::tempdir().unwrap();
        let dir = tmp.path().join("memory").join("web");
        write_memory(&dir, "keep.md", "# Keep");
        // `..md` would resolve to the parent directory's file without the guard.
        std::fs::write(tmp.path().join("memory").join("escape.md"), "# Escape").unwrap();

        assert!(delete_session_at(&dir, "../escape").is_err());
        assert!(delete_session_at(&dir, "Keep").is_err());
        assert!(tmp.path().join("memory").join("escape.md").exists());
        assert!(dir.join("keep.md").exists());
    }

    #[test]
    fn rename_moves_the_file_and_keeps_its_text() {
        let tmp = tempfile::tempdir().unwrap();
        write_memory(tmp.path(), "auth.md", "# Auth\n\n## Goal\nShip it.\n");

        rename_session_at(tmp.path(), "auth", "auth-refactor").unwrap();
        assert!(!tmp.path().join("auth.md").exists());
        assert_eq!(
            std::fs::read_to_string(tmp.path().join("auth-refactor.md")).unwrap(),
            "# Auth\n\n## Goal\nShip it.\n",
            "the document is untouched — only the id changes"
        );
        // Renaming to the current name is a no-op, not a self-collision error.
        rename_session_at(tmp.path(), "auth-refactor", "auth-refactor").unwrap();
    }

    #[test]
    fn rename_never_swallows_another_session_or_a_missing_one() {
        let tmp = tempfile::tempdir().unwrap();
        write_memory(tmp.path(), "auth.md", "# Auth");
        write_memory(tmp.path(), "freeze.md", "# Freeze");

        assert!(rename_session_at(tmp.path(), "auth", "freeze").is_err());
        assert_eq!(
            std::fs::read_to_string(tmp.path().join("freeze.md")).unwrap(),
            "# Freeze"
        );
        assert!(tmp.path().join("auth.md").exists());

        // An agent deleted it while the pane had it listed: say so rather than
        // quietly creating an empty session under the new name.
        assert!(rename_session_at(tmp.path(), "gone", "still-here").is_err());
        assert!(!tmp.path().join("still-here.md").exists());
    }

    #[test]
    fn a_listed_file_with_a_free_form_name_can_be_changed() {
        let tmp = tempfile::tempdir().unwrap();
        let dir = tmp.path().join("web");
        write_memory(&dir, "Auth_Refactor.md", "# Auth");
        write_session_at(&dir, "Auth_Refactor", "# Auth 2", Some("# Auth")).unwrap();
        rename_session_at(&dir, "Auth_Refactor", "auth-refactor").unwrap();
        assert_eq!(names(&read_sessions_at(&dir).unwrap()), ["auth-refactor"]);
        assert_eq!(
            read_sessions_at(&dir).unwrap().sessions[0].content,
            "# Auth 2"
        );

        write_memory(&dir, "Old Notes.md", "# Old");
        delete_session_at(&dir, "Old Notes").unwrap();
        assert_eq!(names(&read_sessions_at(&dir).unwrap()), ["auth-refactor"]);
        assert!(write_session_at(&dir, "New Notes", "# New", None).is_err());
    }

    #[test]
    fn a_name_can_change_only_its_capitals() {
        let tmp = tempfile::tempdir().unwrap();
        let dir = tmp.path().join("web");
        write_memory(&dir, "Auth.md", "# Auth");
        rename_session_at(&dir, "Auth", "auth").unwrap();
        assert_eq!(names(&read_sessions_at(&dir).unwrap()), ["auth"]);
    }

    #[test]
    fn a_free_form_name_cannot_reach_outside_the_folder() {
        let tmp = tempfile::tempdir().unwrap();
        let dir = tmp.path().join("web");
        write_memory(&dir, "a.md", "# A");
        write_memory(tmp.path(), "Secret.md", "keep");
        write_memory(&dir, ".Hidden.md", "keep");
        for name in ["../Secret", ".Hidden", ""] {
            assert!(delete_session_at(&dir, name).is_err(), "{name}");
            assert!(rename_session_at(&dir, name, "b").is_err(), "{name}");
        }
        assert!(tmp.path().join("Secret.md").exists() && dir.join(".Hidden.md").exists());
    }

    #[test]
    fn rename_rejects_a_bad_name_on_either_side() {
        let tmp = tempfile::tempdir().unwrap();
        let dir = tmp.path().join("memory").join("web");
        write_memory(&dir, "keep.md", "# Keep");
        std::fs::write(tmp.path().join("memory").join("escape.md"), "# Escape").unwrap();

        assert!(rename_session_at(&dir, "keep", "../escape").is_err());
        assert!(rename_session_at(&dir, "../escape", "keep2").is_err());
        assert!(rename_session_at(&dir, "keep", "Keep").is_err());
        assert!(dir.join("keep.md").exists());
        assert_eq!(
            std::fs::read_to_string(tmp.path().join("memory").join("escape.md")).unwrap(),
            "# Escape"
        );
    }

    #[test]
    fn no_baseline_overwrites() {
        let tmp = tempfile::tempdir().unwrap();
        write_memory(tmp.path(), "auth.md", "on disk");
        write_session_at(tmp.path(), "auth", "mine", None).unwrap();
        assert_eq!(
            std::fs::read_to_string(tmp.path().join("auth.md")).unwrap(),
            "mine"
        );
    }
}
