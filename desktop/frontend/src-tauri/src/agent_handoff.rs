//! Continue a conversation in another agent: save it to session memory, where
//! the next agent picks it up through the lpm-memory skill. The tab's own
//! session, when it has one, gets a timeline entry; otherwise a new session is
//! named after the work.
use crate::agent_conversation::{locate, Reader};
use crate::agent_handoff_doc::{
    append_entry, new_session, session_title, slug_of, timeline_entry, Conversation, GitFacts,
    Handoff,
};
use crate::agent_session_titles::AgentProvider;
use crate::agentkind::AgentKind;
use crate::git::git_out;
use crate::rowstats::{changed_files, parse_shortstat};
use crate::session_memory_files::{ensure_local_project, is_valid_name, write_session_at};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::path::Path;

/// Enough of the conversation's end to say where it stands.
const WANT_ITEMS: usize = 400;
const MAX_SUFFIX: usize = 99;

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HandoffMemory {
    pub name: String,
    pub path: String,
}

impl HandoffMemory {
    fn in_dir(dir: &Path, name: String) -> Self {
        let path = dir.join(format!("{name}.md"));
        HandoffMemory {
            path: path.to_string_lossy().into_owned(),
            name,
        }
    }
}

/// `to_agent` is the CLI that continues ("codex"). `session` is the memory
/// session the tab already works under, `title` the conversation's, and
/// `reason` why it moves ("Work hit its 5-hour limit").
#[tauri::command(async)]
pub fn write_handoff_memory(
    project: String,
    provider: String,
    session_id: String,
    to_agent: String,
    title: Option<String>,
    session: Option<String>,
    reason: Option<String>,
) -> Result<HandoffMemory, String> {
    write(
        &project,
        &provider,
        &session_id,
        &to_agent,
        title,
        session,
        reason.as_deref(),
    )
}

pub(crate) fn write(
    project: &str,
    provider: &str,
    session_id: &str,
    to_agent: &str,
    title: Option<String>,
    session: Option<String>,
    reason: Option<&str>,
) -> Result<HandoffMemory, String> {
    let to = agent_name(to_agent).ok_or("unknown agent")?;
    let from = agent_name(provider).ok_or("unsupported agent session provider")?;
    let root = ensure_local_project(project)?;
    let transcript = locate(project, provider, session_id)?
        .ok_or("This conversation isn't saved yet, so there's nothing to hand over.")?;
    let reader = Reader::open(transcript.clone(), WANT_ITEMS)
        .map_err(|e| format!("Couldn't read the conversation: {e}"))?;
    let conversation = Conversation::read(reader.items(), reader.partial(), &root);
    if conversation.prompts.is_empty() && conversation.answer.is_none() {
        return Err("This conversation has nothing to hand over yet.".into());
    }
    let git = git_facts(&root);
    let now = chrono::Local::now();
    let (date, time) = (
        now.format("%Y-%m-%d").to_string(),
        now.format("%H:%M").to_string(),
    );
    let transcript_path = match transcript.provider {
        AgentProvider::OpenCode => opencode_session(&transcript.path),
        _ => transcript.path.to_string_lossy().into_owned(),
    };
    let handoff = Handoff {
        from_cli: provider,
        from,
        to,
        date: &date,
        time: &time,
        reason: reason.map(str::trim).filter(|r| !r.is_empty()),
        git: git.as_ref(),
        transcript: &transcript_path,
        conversation: &conversation,
    };
    let dir = crate::session_memory_scope::memory_dir(project)?;
    let existing = session.filter(|s| is_valid_name(s) && dir.join(format!("{s}.md")).is_file());
    let name = match existing {
        Some(name) => append_to(&dir, name, &timeline_entry(&handoff))?,
        None => {
            let title = session_title(title.as_deref(), &conversation);
            create_in(&dir, &slug_of(&title), &new_session(&title, &handoff))?
        }
    };
    Ok(HandoffMemory::in_dir(&dir, name))
}

/// The memory of a conversation that goes on in the same agent on another
/// computer, whole: `{ name, doc }`, as `install` takes it there.
pub(crate) fn write_to_send(
    project: &str,
    provider: &str,
    session_id: &str,
    title: Option<String>,
    session: Option<String>,
    reason: Option<&str>,
) -> Result<Value, String> {
    let saved = write(
        project, provider, session_id, provider, title, session, reason,
    )?;
    let doc = std::fs::read_to_string(&saved.path).map_err(|e| e.to_string())?;
    Ok(json!({ "name": saved.name, "doc": doc }))
}

/// A memory session handed over from another computer, put in `project`'s
/// memory under its own name when that name is free here or holds an earlier
/// copy of the same session, and under a new one otherwise.
pub(crate) fn install(project: &str, name: &str, doc: &str) -> Result<HandoffMemory, String> {
    if !is_valid_name(name) {
        return Err("The handed-over memory session has a name lpm can't use.".into());
    }
    ensure_local_project(project)?;
    let dir = crate::session_memory_scope::memory_dir(project)?;
    let name = install_in(&dir, name, doc)?;
    Ok(HandoffMemory::in_dir(&dir, name))
}

fn install_in(dir: &Path, name: &str, doc: &str) -> Result<String, String> {
    let held = std::fs::read_to_string(dir.join(format!("{name}.md"))).ok();
    match held {
        None => write_session_at(dir, name, doc, Some("")).map(|()| name.to_string()),
        Some(held) if held == doc => Ok(name.to_string()),
        Some(held) if carries_on(&held, doc) => {
            write_session_at(dir, name, doc, Some(&held)).map(|()| name.to_string())
        }
        Some(_) => create_in(dir, name, doc),
    }
}

/// Whether `doc` is `held` carried further: the same session, with every
/// timeline entry `held` has.
fn carries_on(held: &str, doc: &str) -> bool {
    let title = |d: &str| {
        d.lines()
            .next()
            .map(str::trim)
            .unwrap_or_default()
            .to_string()
    };
    let entries = |d: &str| -> std::collections::HashSet<String> {
        d.lines()
            .filter(|l| l.starts_with("### "))
            .map(|l| l.trim_end().to_string())
            .collect()
    };
    let theirs = entries(doc);
    title(held) == title(doc) && entries(held).iter().all(|e| theirs.contains(e))
}

/// OpenCode's path names a session inside its database, not a file to open.
fn opencode_session(path: &Path) -> String {
    let (db, id) = (path.parent(), path.file_name());
    format!(
        "{}, session {}",
        db.unwrap_or(path).to_string_lossy(),
        id.unwrap_or_default().to_string_lossy()
    )
}

fn agent_name(cli: &str) -> Option<&'static str> {
    AgentKind::from_id(cli).map(AgentKind::name)
}

/// Adds the entry to a session an agent may be writing at the same moment: a
/// write that lost the race reads the file again and tries once more.
fn append_to(dir: &Path, name: String, entry: &str) -> Result<String, String> {
    for _ in 0..2 {
        let path = dir.join(format!("{name}.md"));
        let doc = std::fs::read_to_string(&path)
            .map_err(|e| format!("cannot read {}: {e}", path.display()))?;
        match write_session_at(dir, &name, &append_entry(&doc, entry), Some(&doc)) {
            Ok(()) => return Ok(name),
            Err(e) if e == "modified" => continue,
            Err(e) => return Err(e),
        }
    }
    Err("The memory session kept changing while lpm wrote to it. Try again.".into())
}

/// Writes a new session under `base`, or `base-2` and on when that is taken.
fn create_in(dir: &Path, base: &str, doc: &str) -> Result<String, String> {
    for n in 1..=MAX_SUFFIX {
        let name = if n == 1 {
            base.to_string()
        } else {
            format!("{base}-{n}")
        };
        if dir.join(format!("{name}.md")).exists() {
            continue;
        }
        match write_session_at(dir, &name, doc, Some("")) {
            Ok(()) => return Ok(name),
            // Taken meanwhile, or a name Windows reserves ("con"), which a suffix frees.
            Err(e) if e == "modified" || n == 1 => continue,
            Err(e) => return Err(e),
        }
    }
    Err(format!(
        "Every session name from {base} to {base}-{MAX_SUFFIX} is taken."
    ))
}

fn git_facts(root: &str) -> Option<GitFacts> {
    let branch = git_out(root, &["rev-parse", "--abbrev-ref", "HEAD"]).ok()?;
    let (insertions, deletions) = parse_shortstat(
        &git_out(
            root,
            &["--no-optional-locks", "diff", "--shortstat", "HEAD"],
        )
        .unwrap_or_default(),
    );
    Some(GitFacts {
        branch,
        changed: changed_files(root, None) as usize,
        insertions: insertions as usize,
        deletions: deletions as usize,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_taken_name_gets_the_next_suffix() {
        let tmp = tempfile::tempdir().unwrap();
        std::fs::write(tmp.path().join("retry.md"), "# Theirs").unwrap();
        assert_eq!(
            create_in(tmp.path(), "retry", "# Mine\n").unwrap(),
            "retry-2"
        );
        assert_eq!(
            std::fs::read_to_string(tmp.path().join("retry.md")).unwrap(),
            "# Theirs"
        );
        assert_eq!(
            std::fs::read_to_string(tmp.path().join("retry-2.md")).unwrap(),
            "# Mine\n"
        );
    }

    #[test]
    fn an_entry_is_added_to_the_tabs_own_session() {
        let tmp = tempfile::tempdir().unwrap();
        let path = tmp.path().join("auth.md");
        std::fs::write(&path, "# Auth\n\n## Timeline\n\n### old\n").unwrap();
        assert_eq!(
            append_to(tmp.path(), "auth".into(), "### new\n").unwrap(),
            "auth"
        );
        assert_eq!(
            std::fs::read_to_string(&path).unwrap(),
            "# Auth\n\n## Timeline\n\n### old\n\n### new\n"
        );
    }

    #[test]
    fn a_handed_over_session_lands_under_its_own_name() {
        let tmp = tempfile::tempdir().unwrap();
        let doc = "# Auth\n\n## Timeline\n\n### one\n";
        assert_eq!(install_in(tmp.path(), "auth", doc).unwrap(), "auth");
        assert_eq!(install_in(tmp.path(), "auth", doc).unwrap(), "auth");
        assert_eq!(std::fs::read_dir(tmp.path()).unwrap().count(), 1);
    }

    #[test]
    fn a_session_carried_further_replaces_its_earlier_copy() {
        let tmp = tempfile::tempdir().unwrap();
        std::fs::write(tmp.path().join("auth.md"), "# Auth\n\n### one\n").unwrap();
        let further = "# Auth\n\n### one\n\n### two\n";
        assert_eq!(install_in(tmp.path(), "auth", further).unwrap(), "auth");
        assert_eq!(
            std::fs::read_to_string(tmp.path().join("auth.md")).unwrap(),
            further
        );
    }

    #[test]
    fn another_session_by_the_same_name_is_kept() {
        let tmp = tempfile::tempdir().unwrap();
        std::fs::write(tmp.path().join("auth.md"), "# Auth\n\n### theirs\n").unwrap();
        assert_eq!(
            install_in(tmp.path(), "auth", "# Auth\n\n### mine\n").unwrap(),
            "auth-2"
        );
        std::fs::write(tmp.path().join("docs.md"), "# Docs\n").unwrap();
        assert_eq!(
            install_in(tmp.path(), "docs", "# Billing\n").unwrap(),
            "docs-2"
        );
        assert_eq!(
            std::fs::read_to_string(tmp.path().join("auth.md")).unwrap(),
            "# Auth\n\n### theirs\n"
        );
    }

    #[test]
    fn only_agents_are_named() {
        assert_eq!(agent_name("opencode"), Some("OpenCode"));
        assert_eq!(agent_name("bash"), None);
    }
}
