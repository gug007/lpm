//! When something last happened in a copy: an agent, a commit or a checkout, a start,
//! or a file that changed.
use crate::claude_dirs::modified;
use crate::{agent_sessions, config, copy_space, gitscratch, laststart, project_size};
use std::path::Path;
use std::time::{Duration, SystemTime, UNIX_EPOCH};

fn at_unix(secs: u64) -> SystemTime {
    UNIX_EPOCH + Duration::from_secs(secs)
}

/// When the last commit or checkout was, by Git's log of them in `own`, a repository's
/// folder or a worktree's. The file is also written anew each time Git tidies up, so
/// its own date says nothing.
pub(crate) fn last_logged(own: &Path) -> Option<SystemTime> {
    let log = std::fs::read_to_string(own.join("logs/HEAD")).ok()?;
    let (who, _) = log.lines().last()?.split_once('\t')?;
    Some(at_unix(who.rsplit(' ').nth(1)?.parse().ok()?))
}

fn used_by_git(root: &Path) -> Option<SystemTime> {
    let own = gitscratch::git_dir(&root.to_string_lossy()).ok()?;
    let own = root.join(own.trim());
    last_logged(&own).max(modified(&own.join("HEAD")))
}

fn used_by_agent(name: &str) -> Option<SystemTime> {
    let page = agent_sessions::list_agent_sessions(name.into(), 1, String::new()).ok()?;
    let at = page.sessions.first()?.updated_at;
    Some(at_unix(u64::try_from(at).ok()? / 1000))
}

/// Unix seconds; none for what is no copy on this computer. The slower ones to find out
/// are left out once something happened in the last `days`: agents' conversations, and
/// going through all its files.
#[tauri::command(async)]
pub fn copy_used(name: String, days: u64) -> Result<Option<u64>, String> {
    let Some(root) = project_size::local_root(&name)?.filter(|root| root.is_dir()) else {
        return Ok(None);
    };
    if config::peek_parent(&name).is_none() {
        return Ok(None);
    }
    let lately = SystemTime::now() - Duration::from_secs(days * 24 * 60 * 60);
    let ways: [&dyn Fn() -> Option<SystemTime>; 4] = [
        &|| laststart::of(&name).map(at_unix),
        &|| used_by_git(&root),
        &|| used_by_agent(&name),
        &|| copy_space::walk(&root).newest,
    ];
    let used = latest(&ways, lately);
    Ok(used.and_then(|used| Some(used.duration_since(UNIX_EPOCH).ok()?.as_secs())))
}

/// The latest of `ways`, asked in turn until one is after `lately`.
fn latest(ways: &[&dyn Fn() -> Option<SystemTime>], lately: SystemTime) -> Option<SystemTime> {
    let mut used = None;
    for way in ways {
        used = used.max(way());
        if used > Some(lately) {
            break;
        }
    }
    used
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_commit_or_a_checkout_says_when_git_was_used() {
        let dir = tempfile::tempdir().unwrap();
        let logs = dir.path().join("logs");
        std::fs::create_dir_all(&logs).unwrap();
        assert_eq!(last_logged(dir.path()), None);
        std::fs::write(
            logs.join("HEAD"),
            "0 1 A B <a@b.c> 1700000000 +0100\tclone\n1 2 A B <a@b.c> 1700000500 +0100\tcommit: x\n",
        )
        .unwrap();
        assert_eq!(last_logged(dir.path()), Some(at_unix(1_700_000_500)));
    }

    #[test]
    fn the_slow_ways_are_left_out_once_something_happened_lately() {
        let at = |secs: u64| move || Some(at_unix(secs));
        let slow = || -> Option<SystemTime> { panic!("asked for nothing") };
        assert_eq!(latest(&[&at(5), &at(20), &slow], at_unix(10)), Some(at_unix(20)));
        assert_eq!(latest(&[&at(5), &|| None, &at(3)], at_unix(10)), Some(at_unix(5)));
        assert_eq!(latest(&[&|| None], at_unix(10)), None);
    }
}
