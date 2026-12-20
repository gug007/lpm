// The transfer itself: ask the other Mac to pack its working state, stream the
// pack in, install it, and check it out into the local folder. Runs on its
// caller's thread and reports every step through `sync-progress`; the caller owns
// the outcome.
use crate::gitbring::{check_cancelled, local_root, Done, Progress, Request};
use crate::gitbringapply as ga;
use crate::peerclient::PeerClientHub;
use crate::rt::AppHandle;
use crate::sys::MACHINE;
use base64::engine::general_purpose::STANDARD as B64;
use base64::Engine;
use serde_json::{json, Value};
use std::io::Write;
use std::path::PathBuf;
use std::time::Duration;
use tauri::Emitter;

const PREPARE_TIMEOUT: Duration = Duration::from_secs(180); // packing a large repo is slow
const CHUNK_TIMEOUT: Duration = Duration::from_secs(60);
const DONE_TIMEOUT: Duration = Duration::from_secs(15);

pub(crate) fn progress(app: &AppHandle, id: &str, phase: &str, received: u64, total: u64) {
    let _ = app.emit(
        "sync-progress",
        Progress {
            id,
            phase,
            received,
            total,
            message: None,
        },
    );
}

/// Drive one transfer end to end, returning the outcome the caller emits.
pub(crate) fn run(
    app: &AppHandle,
    hub: &PeerClientHub,
    req: &Request,
    id: &str,
    project_root: &str,
) -> Result<Done, String> {
    progress(app, id, "preparing", 0, 0);
    let prepared = hub.peer_request(
        &req.source_slug,
        PREPARE_TIMEOUT,
        json!({
            "t": "gitBringPrepare",
            "cwd": req.source_root,
            "have": ga::have_list(project_root),
        }),
    )?;
    let transfer_id = string_of(&prepared, "transferId");
    let outcome = receive_and_land(app, hub, req, id, project_root, &prepared);
    // The sender holds a temp pack until we say we are finished — release it even
    // when the transfer failed or the user cancelled.
    if !transfer_id.is_empty() {
        let _ = hub.peer_request(
            &req.source_slug,
            DONE_TIMEOUT,
            json!({ "t": "gitBringDone", "transferId": transfer_id }),
        );
    }
    outcome
}

fn receive_and_land(
    app: &AppHandle,
    hub: &PeerClientHub,
    req: &Request,
    id: &str,
    project_root: &str,
    prepared: &Value,
) -> Result<Done, String> {
    // These reach git as revision arguments, so they are validated as object ids
    // before use: a reply of "--force" would otherwise be a flag, not a commit.
    let head = string_of(prepared, "head");
    if !ga::is_object_id(&head) {
        return Err(format!(
            "the other {MACHINE} did not report a commit to bring"
        ));
    }
    let snapshot = match prepared.get("snapshot").and_then(Value::as_str) {
        Some(s) if ga::is_object_id(s) => Some(s.to_string()),
        Some(_) => return Err(format!("the other {MACHINE} sent an unusable change id")),
        None => None,
    };
    let branch = ga::bring_branch(
        prepared.get("branch").and_then(Value::as_str),
        &hub.peer_alias(&req.source_slug),
    );
    let target_sha = snapshot.clone().unwrap_or_else(|| head.clone());
    let changed = prepared.get("changed").and_then(Value::as_u64).unwrap_or(0);

    check_cancelled(id)?;
    if !ga::has_object(project_root, &target_sha) {
        let pack = download(app, hub, req, id, prepared)?;
        progress(app, id, "indexing", 0, 0);
        let indexed = ga::index_pack(project_root, &pack);
        let _ = std::fs::remove_file(&pack);
        indexed?;
    }

    check_cancelled(id)?;
    let (project, root, replaced) = land(req, &target_sha)?;
    progress(app, id, "applying", 0, 0);
    let landing = ga::Landing::new(&root, &branch, &target_sha, &head, snapshot.is_some());
    ga::apply_state(&match &req.follow {
        Some(follow) => landing.replacing(follow.previous_head.as_deref()),
        None => landing,
    })?;
    let _ = app.emit("projects-changed", ());
    Ok(Done {
        id: id.to_string(),
        ok: true,
        project: Some(project),
        branch: Some(branch),
        head: Some(head),
        changed: Some(changed),
        replaced,
        ..Default::default()
    })
}

fn download(
    app: &AppHandle,
    hub: &PeerClientHub,
    req: &Request,
    id: &str,
    prepared: &Value,
) -> Result<PathBuf, String> {
    let transfer_id = string_of(prepared, "transferId");
    let total = prepared.get("bytes").and_then(Value::as_u64).unwrap_or(0);
    let chunk = prepared
        .get("chunk")
        .and_then(Value::as_u64)
        .unwrap_or(ga::DEFAULT_CHUNK);
    let path = std::env::temp_dir().join(format!("lpm-bring-{id}.pack"));
    let mut file = std::fs::File::create(&path).map_err(|e| e.to_string())?;

    let mut received = 0u64;
    progress(app, id, "transferring", 0, total);
    while let Some((offset, len)) = ga::next_chunk(received, total, chunk) {
        if let Err(e) = check_cancelled(id) {
            let _ = std::fs::remove_file(&path);
            return Err(e);
        }
        let reply = hub
            .peer_request(
                &req.source_slug,
                CHUNK_TIMEOUT,
                json!({ "t": "gitBringChunk", "transferId": transfer_id, "offset": offset, "len": len }),
            )
            .and_then(|r| {
                B64.decode(string_of(&r, "b64"))
                    .map_err(|e| format!("damaged transfer: {e}"))
            });
        let bytes = match reply {
            Ok(b) => b,
            Err(e) => {
                let _ = std::fs::remove_file(&path);
                return Err(e);
            }
        };
        if bytes.is_empty() {
            let _ = std::fs::remove_file(&path);
            return Err(format!("the other {MACHINE} stopped sending the changes"));
        }
        if let Err(e) = file.write_all(&bytes) {
            let _ = std::fs::remove_file(&path);
            return Err(e.to_string());
        }
        received += bytes.len() as u64;
        progress(app, id, "transferring", received, total);
    }
    file.flush().map_err(|e| e.to_string())?;
    Ok(path)
}

/// The folder that receives the state, and the recovery ref if anything already
/// there had to be set aside to make room.
fn land(req: &Request, target_sha: &str) -> Result<(String, String, Option<String>), String> {
    let name = req.project.clone();
    let root = local_root(&name)?;
    let replaced = make_room(&root, req, &name, target_sha)?;
    Ok((name, root, replaced))
}

/// The bring ref is the record of what the last run landed, which is how
/// `clear_the_way` tells that state from the user's own work. So it moves to the
/// incoming state only once that question is answered: moved first, the mirrored
/// edits still in the folder read as local changes, and every sync sets them
/// aside over the one recovery ref.
fn make_room(
    root: &str,
    req: &Request,
    name: &str,
    target_sha: &str,
) -> Result<Option<String>, String> {
    let replaced = clear_the_way(root, req, name)?;
    ga::update_bring_ref(root, &req.source_slug, target_sha)?;
    Ok(replaced)
}

/// Make room for the incoming state. Done here rather than only when the run
/// started: packing and streaming can take minutes, and what is in the folder can
/// change in between.
///
/// A synced folder is a mirror — the work happens on the other Mac, and this copy
/// exists to be built and tested. So anything here that is not what the last run
/// landed is a local side effect (a test rewriting a committed snapshot, an
/// accidental edit) and the incoming state wins. It is never simply destroyed: it
/// is committed to a recovery ref first, which is what the returned name is.
fn clear_the_way(root: &str, req: &Request, name: &str) -> Result<Option<String>, String> {
    if req.follow.is_none() {
        if ga::is_dirty(root) {
            return Err(format!("{name} has uncommitted changes"));
        }
        return Ok(None);
    }
    if crate::gitworkstate::holds_only_state(root, &ga::bring_ref(&req.source_slug)) {
        return Ok(None);
    }
    let anchor = crate::gitworkstate::preserve_state(root, &req.source_slug)
        .map_err(|e| format!("could not set {name}'s current contents aside first: {e}"))?;
    Ok(Some(anchor))
}

pub(crate) fn string_of(v: &Value, key: &str) -> String {
    v.get(key)
        .and_then(Value::as_str)
        .unwrap_or_default()
        .to_string()
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::git::{git_out, git_out_env};
    use crate::gitbring::Follow;
    use crate::gitbringapply::{apply_state, Landing};
    use crate::gitworkstate::{discarded_ref, head_sha, working_state_tree};

    const SLUG: &str = "test";
    const IDENTITY: [(&str, &str); 4] = [
        ("GIT_AUTHOR_NAME", "lpm"),
        ("GIT_AUTHOR_EMAIL", "lpm@localhost"),
        ("GIT_COMMITTER_NAME", "lpm"),
        ("GIT_COMMITTER_EMAIL", "lpm@localhost"),
    ];

    struct Follower {
        _sender_dir: tempfile::TempDir,
        sender: String,
        _receiver_dir: tempfile::TempDir,
        receiver: String,
        landed_head: Option<String>,
    }

    impl Follower {
        fn new() -> Self {
            let sender_dir = tempfile::tempdir().unwrap();
            let sender = sender_dir.path().to_string_lossy().to_string();
            git_out(&sender, &["init", "-q", "-b", "main"]).unwrap();
            std::fs::write(sender_dir.path().join("a.txt"), "one\n").unwrap();
            git_out(&sender, &["add", "-A"]).unwrap();
            git_out_env(&sender, &["commit", "-q", "-m", "first"], &IDENTITY).unwrap();
            let receiver_dir = tempfile::tempdir().unwrap();
            let receiver = receiver_dir
                .path()
                .join("work")
                .to_string_lossy()
                .to_string();
            git_out(
                &receiver_dir.path().to_string_lossy(),
                &[
                    "clone",
                    "-q",
                    "-c",
                    "core.autocrlf=false",
                    &sender,
                    &receiver,
                ],
            )
            .unwrap();
            Follower {
                _sender_dir: sender_dir,
                sender,
                _receiver_dir: receiver_dir,
                receiver,
                landed_head: None,
            }
        }

        fn edit_on_sender(&self, file: &str, text: &str) {
            std::fs::write(std::path::Path::new(&self.sender).join(file), text).unwrap();
        }

        /// One sync run as `receive_and_land` makes it: the objects arrive
        /// unanchored, then room is made, then the state lands.
        fn sync(&mut self) -> Option<String> {
            let head = head_sha(&self.sender).unwrap();
            let tree = working_state_tree(&self.sender, &head).unwrap();
            let target = git_out_env(
                &self.sender,
                &[
                    "commit-tree",
                    &tree,
                    "-p",
                    &head,
                    "-m",
                    "lpm: working state",
                ],
                &IDENTITY,
            )
            .unwrap();
            let incoming = format!("+{target}:refs/test/incoming");
            git_out(
                &self.receiver,
                &["fetch", "--no-tags", &self.sender, &incoming],
            )
            .unwrap();
            let req = Request {
                source_slug: SLUG.into(),
                source_root: String::new(),
                project: "work".into(),
                follow: Some(Follow {
                    previous_head: self.landed_head.clone(),
                }),
            };
            let replaced = make_room(&self.receiver, &req, "work", &target).unwrap();
            let landing = Landing::new(&self.receiver, "lpm/main", &target, &head, true);
            apply_state(&landing.replacing(self.landed_head.as_deref())).unwrap();
            self.landed_head = Some(head);
            replaced
        }

        fn set_aside(&self, file: &str) -> Option<String> {
            let spec = format!("{}:{file}", discarded_ref(SLUG));
            git_out(&self.receiver, &["show", &spec]).ok()
        }
    }

    #[test]
    fn the_other_macs_uncommitted_edits_are_not_taken_for_local_ones() {
        let mut f = Follower::new();
        f.edit_on_sender("a.txt", "v1\n");
        assert_eq!(f.sync(), None);
        f.edit_on_sender("a.txt", "v2\n");
        assert_eq!(f.sync(), None, "what the last run landed is not the user's");
        f.edit_on_sender("b.txt", "new\n");
        assert_eq!(f.sync(), None);
        assert_eq!(f.set_aside("a.txt"), None, "nothing was set aside");
    }

    #[test]
    fn local_work_set_aside_once_survives_the_next_run() {
        let mut f = Follower::new();
        f.edit_on_sender("a.txt", "v1\n");
        f.sync();
        std::fs::write(
            std::path::Path::new(&f.receiver).join("mine.txt"),
            "my work\n",
        )
        .unwrap();
        f.edit_on_sender("a.txt", "v2\n");
        assert_eq!(f.sync(), Some(discarded_ref(SLUG)));
        assert_eq!(f.set_aside("mine.txt").as_deref(), Some("my work"));
        f.edit_on_sender("a.txt", "v3\n");
        assert_eq!(f.sync(), None);
        assert_eq!(
            f.set_aside("mine.txt").as_deref(),
            Some("my work"),
            "the recovery ref still holds the user's work"
        );
    }
}
