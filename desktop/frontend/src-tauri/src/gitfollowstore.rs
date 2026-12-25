// Which local projects follow which Mac, and what the last run of each landed.
//
// Held in ~/.lpm/follow.json — per-machine and off the config-sync surface: a
// follow is a statement about *this* Mac pulling from another, so syncing it to
// the other Mac would tell it to follow itself.
//
// The record is what makes the next run correct. `last_head` is the branch tip the
// previous run left, and `last_tree` its working state, so the engine can both spot
// that nothing changed on the other Mac and tell whether anything in the local
// folder needs setting aside before it writes.
use serde::{Deserialize, Serialize};
use std::path::PathBuf;

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Follow {
    /// The local project the work lands in. One follow per project, so this is
    /// the record's identity.
    pub project: String,
    pub slug: String,
    /// The machine behind the slug, which is new each time that machine is paired.
    /// Empty until it has been seen paired, and for one too old to send it.
    #[serde(default, skip_serializing_if = "String::is_empty")]
    pub host_id: String,
    /// The project's folder on the other Mac, host-native.
    pub source_root: String,
    /// Why syncing stopped, when it has. Set means paused: either the user asked
    /// for it, or a run refused for a reason retrying will not fix. Shown as
    /// written, so the text is what says which.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub paused: Option<String>,
    /// The last fault that is expected to clear on its own — an unreachable Mac,
    /// an expired pack. Retried on a backoff, and shown so a follow that has gone
    /// quiet can say why.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub last_error: Option<String>,
    /// The remote HEAD and working state the last run landed.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub last_head: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub last_tree: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub last_branch: Option<String>,
    #[serde(default)]
    pub last_synced_at: i64,
    #[serde(default)]
    pub files: u64,
}

impl Follow {
    pub fn new(project: String, slug: String, source_root: String) -> Self {
        Follow {
            project,
            slug,
            host_id: String::new(),
            source_root,
            paused: None,
            last_error: None,
            last_head: None,
            last_tree: None,
            last_branch: None,
            last_synced_at: 0,
            files: 0,
        }
    }

    /// Its first sync isn't through, so the folder is not a whole project yet.
    pub fn never_synced(&self) -> bool {
        self.last_synced_at == 0
    }

    pub fn is_paused(&self) -> bool {
        self.paused.is_some()
    }

    /// Record a stop that needs the user before syncing can go on. The reason is
    /// shown as written, so it says whether they asked for it.
    pub fn pause(&mut self, reason: String) {
        self.paused = Some(reason);
    }

    pub fn clear_pause(&mut self) {
        self.paused = None;
    }
}

#[derive(Serialize, Deserialize, Default)]
struct Stored {
    #[serde(default)]
    follows: Vec<Follow>,
}

pub fn path() -> PathBuf {
    crate::config::lpm_dir().join("follow.json")
}

/// Every follow on this Mac. A file that cannot be read or parsed reads as no
/// follows: syncing nothing is the safe failure, and the next write repairs it.
pub fn load() -> Vec<Follow> {
    let Ok(bytes) = std::fs::read(path()) else {
        return Vec::new();
    };
    serde_json::from_slice::<Stored>(&bytes)
        .map(|s| s.follows)
        .unwrap_or_default()
}

pub fn save(follows: &[Follow]) -> Result<(), String> {
    let data = serde_json::to_vec_pretty(&Stored {
        follows: follows.to_vec(),
    })
    .map_err(|e| e.to_string())?;
    crate::fsatomic::write(&path(), &data, crate::fsatomic::Mode::Preserve(0o600))
        .map_err(|e| e.to_string())
}

/// Add or replace the follow for a project, keeping the file's order stable so
/// the sidebar does not reshuffle on every write.
pub fn put(follow: Follow) -> Result<(), String> {
    let mut all = load();
    match all.iter_mut().find(|f| f.project == follow.project) {
        Some(existing) => *existing = follow,
        None => all.push(follow),
    }
    save(&all)
}

pub fn remove(project: &str) -> Result<(), String> {
    let mut all = load();
    let before = all.len();
    all.retain(|f| f.project != project);
    if all.len() == before {
        return Ok(());
    }
    save(&all)
}

/// Apply a change to one follow, if it is still there. A run can finish after the
/// user stopped following, and that must not resurrect the record.
pub fn update(project: &str, change: impl FnOnce(&mut Follow)) -> Result<(), String> {
    let mut all = load();
    let Some(entry) = all.iter_mut().find(|f| f.project == project) else {
        return Ok(());
    };
    change(entry);
    save(&all)
}

/// A Mac paired again from another address comes back under a new slug, and its
/// old record goes. Its follows move to the new one, and so do the refs each copy
/// keeps under the old: without the record of what the last run landed, the next
/// run would take that state for the user's own work and set it aside.
pub fn carry_over(old: &str, new: &str) {
    let mut all = load();
    let moved = repoint(&mut all, old, new);
    if moved.is_empty() || save(&all).is_err() {
        return;
    }
    for project in moved {
        if let Ok(root) = crate::gitbring::local_root(&project) {
            move_refs(&root, old, new);
        }
    }
}

/// Match the follows to the machines paired now, given as `(host_id, slug)`: note
/// which machine each is from while its pairing stands, and hand those of a machine
/// that was disconnected and paired afresh over to its new slug. True when a follow
/// moved.
pub fn rejoin(paired: &[(String, String)]) -> bool {
    let mut all = load();
    if note_hosts(&mut all, paired) && save(&all).is_err() {
        return false;
    }
    let moves = moved_hosts(&all, paired);
    for (old, new) in &moves {
        carry_over(old, new);
    }
    !moves.is_empty()
}

fn note_hosts(follows: &mut [Follow], paired: &[(String, String)]) -> bool {
    let mut noted = false;
    for follow in follows {
        if let Some((host_id, _)) = paired.iter().find(|(_, slug)| *slug == follow.slug) {
            if follow.host_id != *host_id {
                follow.host_id = host_id.clone();
                noted = true;
            }
        }
    }
    noted
}

/// `(old slug, new slug)` of each machine that follows still name by a pairing it
/// no longer has.
fn moved_hosts(follows: &[Follow], paired: &[(String, String)]) -> Vec<(String, String)> {
    let mut moves: Vec<(String, String)> = Vec::new();
    for follow in follows {
        if follow.host_id.is_empty() || paired.iter().any(|(_, slug)| *slug == follow.slug) {
            continue;
        }
        let Some((_, slug)) = paired.iter().find(|(id, _)| *id == follow.host_id) else {
            continue;
        };
        let to = (follow.slug.clone(), slug.clone());
        if !moves.contains(&to) {
            moves.push(to);
        }
    }
    moves
}

fn repoint(follows: &mut [Follow], old: &str, new: &str) -> Vec<String> {
    follows
        .iter_mut()
        .filter(|f| f.slug == old)
        .map(|f| {
            f.slug = new.to_string();
            f.last_error = None;
            f.project.clone()
        })
        .collect()
}

fn move_refs(root: &str, old: &str, new: &str) {
    use crate::git::git_out;
    crate::gitkept::rename(root, old, new);
    let (from, to) = (
        crate::gitbringapply::bring_ref(old),
        crate::gitbringapply::bring_ref(new),
    );
    let Ok(sha) = git_out(root, &["rev-parse", "--verify", "--quiet", &from]) else {
        return;
    };
    if git_out(root, &["update-ref", &to, &sha, ""]).is_ok() {
        let _ = git_out(root, &["update-ref", "-d", &from, &sha]);
    }
}

/// Drop follows whose project is gone (removed or renamed behind our back), so a
/// stale record cannot keep a poll alive for a folder that no longer exists.
pub fn prune_missing(existing: &[String]) -> Vec<Follow> {
    let all = load();
    let live: Vec<Follow> = all
        .iter()
        .filter(|f| existing.iter().any(|p| p == &f.project))
        .cloned()
        .collect();
    if live.len() != all.len() {
        let _ = save(&live);
    }
    live
}

#[cfg(test)]
mod tests {
    use super::*;

    fn follow(project: &str) -> Follow {
        Follow::new(
            project.into(),
            "a0af5f07".into(),
            format!("/Users/dev/{project}"),
        )
    }

    #[test]
    fn a_stored_follow_round_trips_through_json() {
        let mut f = follow("web");
        f.last_head = Some("a".repeat(40));
        f.last_branch = Some("lpm/main".into());
        f.files = 3;
        let json = serde_json::to_string(&f).unwrap();
        assert_eq!(serde_json::from_str::<Follow>(&json).unwrap(), f);
        // An unpaused follow writes no pause key at all.
        assert!(!json.contains("paused"), "{json}");

        f.pause("paused by you".into());
        let paused = serde_json::to_string(&f).unwrap();
        assert_eq!(serde_json::from_str::<Follow>(&paused).unwrap(), f);
        assert!(paused.contains("paused by you"));
    }

    #[test]
    fn a_record_from_an_older_build_keeps_its_defaults() {
        let f: Follow = serde_json::from_str(
            r#"{"project":"web","slug":"a0af5f07","sourceRoot":"/Users/dev/web"}"#,
        )
        .unwrap();
        assert_eq!(f.last_synced_at, 0);
        assert!(!f.is_paused());
        assert!(f.last_head.is_none());
    }

    #[test]
    fn a_mac_paired_again_keeps_only_its_own_follows() {
        let mut all = vec![follow("web"), follow("api")];
        all[1].slug = "11112222".into();
        all[0].last_error = Some("unknown peer".into());
        assert_eq!(repoint(&mut all, "a0af5f07", "be411e43"), vec!["web"]);
        assert_eq!(all[0].slug, "be411e43");
        assert!(all[0].last_error.is_none());
        assert_eq!(all[1].slug, "11112222");
    }

    #[test]
    fn a_machine_paired_afresh_gets_its_follows_back() {
        let paired = |slug: &str| vec![("studio".to_string(), slug.to_string())];
        let mut all = vec![follow("web"), follow("api")];
        all[1].slug = "11112222".into();

        assert!(note_hosts(&mut all, &paired("a0af5f07")));
        assert!(!note_hosts(&mut all, &paired("a0af5f07")));
        assert_eq!(all[0].host_id, "studio");
        assert_eq!(all[1].host_id, "");
        assert!(moved_hosts(&all, &paired("a0af5f07")).is_empty());

        // Disconnected, and then paired again under a slug of its own.
        assert!(moved_hosts(&all, &[]).is_empty());
        assert_eq!(
            moved_hosts(&all, &paired("be411e43")),
            vec![("a0af5f07".to_string(), "be411e43".to_string())]
        );
    }

    #[test]
    fn a_copys_refs_move_to_the_new_slug() {
        use crate::git::git_out;
        let dir = tempfile::tempdir().unwrap();
        let root = dir.path().to_str().unwrap();
        git_out(root, &["init", "-q"]).unwrap();
        let tree = git_out(root, &["write-tree"]).unwrap();
        let sha = crate::git::git_out_env(
            root,
            &["commit-tree", &tree, "-m", "landed"],
            &[
                ("GIT_AUTHOR_NAME", "lpm"),
                ("GIT_AUTHOR_EMAIL", "lpm@localhost"),
                ("GIT_COMMITTER_NAME", "lpm"),
                ("GIT_COMMITTER_EMAIL", "lpm@localhost"),
            ],
        )
        .unwrap();
        let bring = crate::gitbringapply::bring_ref;
        git_out(root, &["update-ref", &bring("old"), &sha]).unwrap();
        let earlier = crate::gitkept::old_ref("old");
        git_out(root, &["update-ref", &earlier, &sha]).unwrap();

        move_refs(root, "old", "new");

        assert_eq!(git_out(root, &["rev-parse", &bring("new")]).unwrap(), sha);
        assert!(git_out(root, &["rev-parse", "--verify", "--quiet", &bring("old")]).is_err());
        assert_eq!(crate::gitkept::all(root, "new").len(), 1);
        assert!(crate::gitkept::all(root, "old").is_empty());
        assert!(git_out(root, &["rev-parse", "--verify", "--quiet", &earlier]).is_err());
    }

    #[test]
    fn unreadable_json_reads_as_no_follows() {
        assert!(serde_json::from_slice::<Stored>(b"not json")
            .map(|s| s.follows)
            .unwrap_or_default()
            .is_empty());
    }
}
