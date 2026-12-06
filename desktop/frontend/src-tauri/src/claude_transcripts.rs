// Where Claude Code keeps session transcripts, and the fork-into-copy copy.
//
// Claude Code keys session transcripts by cwd: `<config>/projects/<slug>/
// <session-id>.jsonl`, where slug is the absolute path with every
// non-alphanumeric byte replaced by '-'. Forking a session into a duplicated
// project therefore needs the source transcript copied under the copy's slug
// before `claude --resume --fork-session` runs there.
use std::path::PathBuf;

fn home() -> PathBuf {
    dirs::home_dir().unwrap_or_default()
}

pub(crate) fn claude_project_slug(root: &str) -> String {
    // Claude names the dir after its own cwd, which never carries Windows'
    // verbatim `\\?\` prefix (`C:\Users\me\app` -> `C--Users-me-app`).
    let root = if cfg!(windows) {
        root.strip_prefix(r"\\?\").unwrap_or(root)
    } else {
        root
    };
    root.chars()
        .map(|c| if c.is_ascii_alphanumeric() { c } else { '-' })
        .collect()
}

/// The config dir a project's `claude` actually reads sessions from, matching
/// the env decision `resolve_spawn` applies at pty spawn (pinned account dir,
/// ambient CLAUDE_CONFIG_DIR, or ~/.claude).
pub(crate) fn claude_sessions_root_of(env: crate::config::ClaudeEnv) -> PathBuf {
    match env {
        crate::config::ClaudeEnv::Dir(dir) => PathBuf::from(dir),
        crate::config::ClaudeEnv::Inherit => std::env::var(crate::config::CLAUDE_CONFIG_DIR_ENV)
            .map(PathBuf::from)
            .unwrap_or_else(|_| home().join(".claude")),
        crate::config::ClaudeEnv::Scrub => home().join(".claude"),
    }
}

/// Where claude keeps a project's transcripts — one `<session id>.jsonl` per
/// conversation.
pub(crate) fn claude_sessions_dir(env: crate::config::ClaudeEnv, project_root: &str) -> PathBuf {
    claude_sessions_root_of(env)
        .join("projects")
        .join(claude_project_slug(project_root))
}

/// Where claude keeps one session's transcript. The single builder for this
/// layout — session titles read the same file the fork copy writes.
pub(crate) fn claude_transcript_path(
    env: crate::config::ClaudeEnv,
    project_root: &str,
    session_id: &str,
) -> PathBuf {
    claude_sessions_dir(env, project_root).join(format!("{session_id}.jsonl"))
}

/// Whether a Claude conversation was never saved on any of the machine's
/// accounts: Claude Code saves one only after its first message, so
/// `claude --resume` can't open it. False when that can't be told from here (an
/// SSH project keeps its transcripts on its server).
#[tauri::command(async)]
pub fn claude_conversation_unsaved(
    project_name: String,
    session_id: String,
) -> Result<bool, String> {
    if !crate::socketsrv::valid_session_id(&session_id) {
        return Err("invalid agent session id".into());
    }
    crate::agent_session_titles::validate_project_name(&project_name)?;
    let project = crate::config::spawn_info(&project_name)?;
    if project.is_remote {
        return Ok(false);
    }
    Ok(crate::claude_dirs::find_transcript(&project.root, &session_id).is_none())
}

/// With `at`, forks from that entry, and says it can with `true`: alone it only
/// checks, with `fork_id` it writes `fork_id`'s transcript, the conversation up
/// to the end of the turn `at` is in. An lpm that can't answers nothing, having
/// copied the whole session.
#[tauri::command(async)]
pub fn copy_claude_session_for_fork(
    source_project: String,
    dest_project: String,
    session_id: String,
    account: Option<String>,
    at: Option<String>,
    fork_id: Option<String>,
) -> Result<bool, String> {
    let valid = crate::socketsrv::valid_session_id;
    if !valid(&session_id)
        || fork_id
            .as_deref()
            .is_some_and(|id| !valid(id) || id == session_id)
    {
        return Err("invalid session id".into());
    }
    let src_root = crate::config::spawn_info(&source_project)?.root;
    let (_, src) = crate::claude_dirs::find_transcript(&src_root, &session_id).ok_or(
        "no saved conversation yet — Claude Code saves one only after its first message. \
         Send this tab a message, then fork it.",
    )?;
    let at = at.filter(|at| !at.is_empty());
    if let (Some(at), None) = (&at, &fork_id) {
        crate::claude_fork_at::check(&src, at)?;
        return Ok(true);
    }
    let dst_root = crate::config::spawn_info(&dest_project)?.root;
    // A fork is a new session, so it runs on the account the destination's
    // new sessions use, or the one its tab was moved to; the transcript has to
    // be there for it to resume.
    let dest_env = match account {
        Some(id) => crate::claude_pool::chosen_spawn_env(&dest_project, &id)?.env,
        None => crate::claude_pool::spawn_env(&dest_project, None, true).env,
    };
    let cut = at.zip(fork_id);
    let id = cut.as_ref().map_or(&session_id, |(_, fork_id)| fork_id);
    let dest = claude_transcript_path(dest_env, &dst_root, id);
    if dest == src {
        return Ok(false);
    }
    if let Some(dir) = dest.parent() {
        std::fs::create_dir_all(dir).map_err(|e| e.to_string())?;
    }
    match cut {
        Some((at, fork_id)) => {
            crate::claude_fork_at::write(&src, &dest, &session_id, &fork_id, &at)?;
            Ok(true)
        }
        None => {
            std::fs::copy(&src, &dest).map_err(|e| e.to_string())?;
            Ok(false)
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn claude_project_slug_dashes_every_non_alphanumeric() {
        assert_eq!(
            claude_project_slug("/Users/me/Projects/lpm"),
            "-Users-me-Projects-lpm"
        );
        assert_eq!(
            claude_project_slug("/Users/me/t_e.st dir"),
            "-Users-me-t-e-st-dir"
        );
    }

    #[test]
    fn claude_project_slug_matches_claudes_windows_project_dirs() {
        assert_eq!(
            claude_project_slug(r"C:\Users\dev\my-app"),
            "C--Users-dev-my-app"
        );
        assert_eq!(
            claude_project_slug("C:/Users/dev/my-app"),
            "C--Users-dev-my-app"
        );
    }
}
