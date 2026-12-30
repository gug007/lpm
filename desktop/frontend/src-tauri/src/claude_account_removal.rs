//! Removing one of the user's Claude accounts. Its folder goes with it, so the
//! conversations in it can move to the main login first, where Resume session
//! still finds them. Their contents are never read or rewritten.
use crate::claude_session_move::{create_parent, move_file};
use crate::config;
use crate::releases::is_real_dir;
use std::fs::DirEntry;
use std::path::{Path, PathBuf};

/// What an account's folder keeps of its conversations: the transcripts with
/// their folders, and the file checkpoints a rewind goes back to.
const KEPT: [&str; 2] = ["projects", "file-history"];

/// How many conversations the account's folder holds.
#[tauri::command(async)]
pub fn claude_account_conversations(id: String) -> Result<usize, String> {
    count(&account_dir(&id)?)
}

/// Remove an account from this computer: sign it out, then delete its folder.
/// With `keep_conversations` they move to the main login first, and one that
/// can't be moved leaves the account as it was.
#[tauri::command(async)]
pub fn remove_claude_account(id: String, keep_conversations: Option<bool>) -> Result<(), String> {
    let dir = account_dir(&id)?;
    if keep_conversations == Some(true) {
        let main = crate::claude_transcripts::claude_sessions_root_of(config::ClaudeEnv::Scrub);
        move_conversations(&dir, &main)?;
    }
    crate::claude_pool::log_out(&id);
    config::remove_claude_account(&id)
}

fn account_dir(id: &str) -> Result<PathBuf, String> {
    if !config::valid_claude_account_id(id) {
        return Err(format!("invalid account id {id:?}"));
    }
    Ok(config::claude_account_dir(id))
}

/// What `dir` holds, nothing when it doesn't exist. A folder that can't be read
/// is an error, never an empty one: what it holds would be deleted unmoved.
fn entries(dir: &Path) -> Result<Vec<DirEntry>, String> {
    match std::fs::read_dir(dir).and_then(|found| found.collect()) {
        Err(e) if e.kind() != std::io::ErrorKind::NotFound => {
            Err(format!("could not read {}: {e}", dir.display()))
        }
        found => Ok(found.unwrap_or_default()),
    }
}

/// A subagent's transcript sits in the same folders under a name of its own.
fn is_conversation(path: &Path) -> bool {
    path.extension().is_some_and(|e| e == "jsonl")
        && path
            .file_stem()
            .and_then(|s| s.to_str())
            .is_some_and(|s| uuid::Uuid::parse_str(s).is_ok())
        && std::fs::metadata(path).is_ok_and(|m| m.is_file() && m.len() > 0)
}

fn count(config_dir: &Path) -> Result<usize, String> {
    let mut found = 0;
    for project in entries(&config_dir.join("projects"))? {
        if project.path().is_dir() {
            found += entries(&project.path())?
                .iter()
                .filter(|file| is_conversation(&file.path()))
                .count();
        }
    }
    Ok(found)
}

fn move_conversations(from: &Path, to: &Path) -> Result<(), String> {
    for name in KEPT {
        let (src, dst) = (from.join(name), to.join(name));
        if is_real_dir(&src) {
            merge(&src, &dst)?;
        }
    }
    Ok(())
}

/// Move what `from` holds into `to`. Of a transcript both have, the one written
/// last is the conversation: a fork leaves a copy behind on the account it
/// started on. Any other file `to` already has stays as it is.
fn merge(from: &Path, to: &Path) -> Result<(), String> {
    if !to.exists() {
        create_parent(to)?;
        return crate::projects_crud::move_dir(from, to);
    }
    for entry in entries(from)? {
        let (src, dst) = (entry.path(), to.join(entry.file_name()));
        if is_real_dir(&src) {
            merge(&src, &dst)?;
        } else if !dst.exists() || (is_conversation(&src) && newer(&src, &dst)) {
            move_file(&src, &dst)?;
        }
    }
    Ok(())
}

fn newer(a: &Path, b: &Path) -> bool {
    crate::claude_dirs::modified(a) > crate::claude_dirs::modified(b)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::time::{Duration, SystemTime};

    const ONE: &str = "0f8c2a51-6a8e-4c43-9a1e-2b7f3f5d9c10";
    const TWO: &str = "7d2b1c90-11aa-4b1e-8c55-0a4e7f6d2b31";

    fn put(path: PathBuf, text: &str, age_secs: u64) {
        std::fs::create_dir_all(path.parent().unwrap()).unwrap();
        std::fs::write(&path, text).unwrap();
        std::fs::File::options()
            .write(true)
            .open(&path)
            .unwrap()
            .set_modified(SystemTime::now() - Duration::from_secs(age_secs))
            .unwrap();
    }

    fn read(path: PathBuf) -> String {
        std::fs::read_to_string(path).unwrap()
    }

    #[test]
    fn counts_conversations_and_nothing_else() {
        let tmp = tempfile::tempdir().unwrap();
        let app = tmp.path().join("projects").join("app");
        assert_eq!(count(tmp.path()), Ok(0));
        put(app.join(format!("{ONE}.jsonl")), "{}\n", 0);
        put(app.join(format!("{TWO}.jsonl")), "", 0);
        put(app.join("agent-a1b2.jsonl"), "{}\n", 0);
        put(app.join("memory").join("MEMORY.md"), "notes", 0);
        put(
            tmp.path()
                .join("projects")
                .join("docs")
                .join(format!("{TWO}.jsonl")),
            "{}\n",
            0,
        );
        put(tmp.path().join("projects").join(".DS_Store"), "x", 0);
        assert_eq!(count(tmp.path()), Ok(2));
    }

    #[cfg(unix)]
    #[test]
    fn a_folder_that_cant_be_read_stops_the_removal() {
        use std::os::unix::fs::PermissionsExt;
        let tmp = tempfile::tempdir().unwrap();
        let (work, main) = (tmp.path().join("work"), tmp.path().join("main"));
        let app = |base: &Path| base.join("projects").join("app");
        put(app(&work).join(format!("{ONE}.jsonl")), "one\n", 0);
        put(app(&main).join(format!("{TWO}.jsonl")), "two\n", 0);
        let mode = |bits| {
            let bits = std::fs::Permissions::from_mode(bits);
            std::fs::set_permissions(app(&work), bits).unwrap();
        };
        mode(0o000);
        let readable = std::fs::read_dir(app(&work)).is_ok();
        let (counted, moved) = (count(&work), move_conversations(&work, &main));
        mode(0o700);
        // Root reads it whatever its mode says.
        if !readable {
            assert!(counted.is_err());
            assert!(moved.is_err());
            assert_eq!(count(&work), Ok(1));
        }
    }

    #[test]
    fn moves_every_conversation_with_what_belongs_to_it() {
        let tmp = tempfile::tempdir().unwrap();
        let (work, main) = (tmp.path().join("work"), tmp.path().join("main"));
        let app = |base: &Path| base.join("projects").join("app");
        put(app(&work).join(format!("{ONE}.jsonl")), "one\n", 0);
        put(
            app(&work).join(ONE).join("subagents").join("a.jsonl"),
            "sub\n",
            0,
        );
        put(
            work.join("projects")
                .join("docs")
                .join(format!("{TWO}.jsonl")),
            "two\n",
            0,
        );
        put(work.join("file-history").join(ONE).join("x@v1"), "v1", 0);
        put(work.join(".credentials.json"), "secret", 0);
        put(app(&main).join("memory").join("MEMORY.md"), "main's", 0);

        move_conversations(&work, &main).unwrap();

        assert_eq!(count(&main), Ok(2));
        assert_eq!(count(&work), Ok(0));
        assert_eq!(
            read(app(&main).join(ONE).join("subagents").join("a.jsonl")),
            "sub\n"
        );
        assert_eq!(read(main.join("file-history").join(ONE).join("x@v1")), "v1");
        assert!(!main.join(".credentials.json").exists());
    }

    #[test]
    fn keeps_the_newest_transcript_and_the_main_logins_own_notes() {
        let tmp = tempfile::tempdir().unwrap();
        let (work, main) = (tmp.path().join("work"), tmp.path().join("main"));
        let at = |base: &Path, name: String| base.join("projects").join("app").join(name);
        put(at(&work, format!("{ONE}.jsonl")), "newer\n", 0);
        put(at(&main, format!("{ONE}.jsonl")), "older\n", 60);
        put(at(&work, format!("{TWO}.jsonl")), "older\n", 60);
        put(at(&main, format!("{TWO}.jsonl")), "newer\n", 0);
        let note = |base: &Path, name: &str| at(base, "memory".into()).join(name);
        put(note(&work, "MEMORY.md"), "work's", 0);
        put(note(&work, "stack.md"), "Rust", 0);
        put(note(&main, "MEMORY.md"), "main's", 60);

        move_conversations(&work, &main).unwrap();

        assert_eq!(read(at(&main, format!("{ONE}.jsonl"))), "newer\n");
        assert_eq!(read(at(&main, format!("{TWO}.jsonl"))), "newer\n");
        assert_eq!(read(note(&main, "MEMORY.md")), "main's");
        assert_eq!(read(note(&main, "stack.md")), "Rust");
    }
}
