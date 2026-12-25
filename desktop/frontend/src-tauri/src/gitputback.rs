// "Put mine back": have again what a sync replaced in a synced folder
// (gitkept.rs) — files, new and deleted ones included, what was staged, and the
// branch it was all on.
//
// Nothing here is overwritten that isn't kept somewhere. The sync is paused before
// anything else, so it can't replace the same edits again; anything done in the
// folder since stops it, unless the user has that kept too. Put back already, it
// is left as it is.
use crate::git::{git_command, git_out};
use crate::gitbringapply::{bring_ref, ignored_collisions};
use crate::gitfollowstore as store;
use crate::gitkept::{self as kept, Kept, Replaced, State};
use crate::gitscratch::ScratchIndex;
use crate::rt::AppHandle;
use serde::Serialize;
use std::path::Path;
use std::time::Duration;
use tauri::Emitter;

/// How long a sync that is putting its files in place gets to finish.
const LANDING_WAIT: Duration = Duration::from_secs(60);
const PAUSED: &str = "paused so your own changes stay";
const FILES_NAMED: usize = 5;

#[derive(Serialize, Debug, PartialEq)]
#[serde(
    rename_all = "camelCase",
    rename_all_fields = "camelCase",
    tag = "status"
)]
pub enum PutBack {
    Done {
        /// What was here, kept in turn.
        #[serde(skip_serializing_if = "Option::is_none")]
        swapped: Option<Replaced>,
        /// The branch they were on has commits since, so they sit on none.
        #[serde(skip_serializing_if = "Option::is_none")]
        off_branch: Option<String>,
    },
    /// Nothing was touched.
    InTheWay {
        files: Vec<String>,
        count: usize,
        /// Commits made here since.
        commits: bool,
        /// Files Git ignores can't be kept, so only the user can move them.
        ignored: bool,
    },
    /// Too many have been kept since.
    Gone,
}

#[derive(Serialize, Debug)]
pub struct Answer {
    /// A sync was going here, and is paused now.
    paused: bool,
    #[serde(flatten)]
    outcome: PutBack,
}

/// `swap` keeps what is in the way the same way first, then goes on.
#[tauri::command(async)]
pub fn follow_put_back(
    app: AppHandle,
    project: String,
    id: String,
    swap: bool,
) -> Result<Answer, String> {
    let project = crate::gitbring::unmark(project.trim()).to_string();
    let root = crate::gitbring::local_root(&project)?;
    if kept::find(&root, &id).is_none() {
        return Ok(Answer {
            paused: false,
            outcome: PutBack::Gone,
        });
    }
    let paused = store::load().iter().any(|f| f.project == project);
    crate::gitfollow::pause(&app, &project, PAUSED)?;
    let Some(_folder) = crate::gitbring::lock_folder(&project, LANDING_WAIT) else {
        return Err("A sync is still putting files in this folder. Try again in a moment.".into());
    };
    let (outcome, saved) = put_back(&root, &id, swap)?;
    if matches!(outcome, PutBack::Done { .. }) {
        store::update(&project, |f| note_put_back(f, &saved))?;
        let _ = app.emit(
            "follow-put-back",
            serde_json::json!({ "project": project, "id": id }),
        );
        let _ = app.emit("projects-changed", ());
    }
    crate::gitfollow::announce(&app);
    Ok(Answer { paused, outcome })
}

/// The folder no longer holds what the last sync brought, so a resumed one has to
/// bring it again, over a branch that may stand where an earlier one left it.
fn note_put_back(follow: &mut store::Follow, saved: &Kept) {
    follow.last_tree = None;
    if saved.head_landed {
        follow.last_head = Some(saved.state.head.clone());
    }
}

fn put_back(root: &str, id: &str, swap: bool) -> Result<(PutBack, Kept), String> {
    let saved = kept::find(root, id).ok_or("These changes are no longer kept.")?;
    if Path::new(&format!("{}/index.lock", crate::gitscratch::git_dir(root)?)).exists() {
        return Err("Git is busy in this folder. Try again in a moment.".into());
    }
    let now = kept::state(root)?;
    let off_branch = taken_branch(root, &now, &saved.state);
    if is_back(&now, &saved.state, off_branch.is_some()) {
        let done = PutBack::Done {
            swapped: None,
            off_branch,
        };
        return Ok((done, saved));
    }

    let ignored = ignored_collisions(root, &saved.state.tree);
    if !ignored.is_empty() {
        return Ok((in_the_way(ignored, false, true), saved));
    }
    let (files, commits) = not_kept(root, &saved, &now)?;
    let mut swapped = None;
    if commits || !files.is_empty() {
        if !swap {
            return Ok((in_the_way(files, commits, false), saved));
        }
        swapped = Some(kept::keep(root, &saved.slug)?.summary());
    }
    restore(root, &now, &saved, off_branch.is_some())?;
    let done = PutBack::Done {
        swapped,
        off_branch,
    };
    Ok((done, saved))
}

fn in_the_way(files: Vec<String>, commits: bool, ignored: bool) -> PutBack {
    PutBack::InTheWay {
        count: files.len(),
        files: files.into_iter().take(FILES_NAMED).collect(),
        commits,
        ignored,
    }
}

fn is_back(now: &State, saved: &State, off_branch: bool) -> bool {
    let branch = if off_branch { &None } else { &saved.branch };
    now.head == saved.head
        && now.branch == *branch
        && now.tree == saved.tree
        && (now.staged == saved.staged || saved.staged.is_none())
}

/// The saved branch, when it has moved on while another is checked out here: its
/// commits are the user's, so it stays where it is.
fn taken_branch(root: &str, now: &State, saved: &State) -> Option<String> {
    let branch = saved.branch.as_ref()?;
    if now.branch.as_ref() == Some(branch) {
        return None;
    }
    let tip = branch_tip(root, branch)?;
    (tip != saved.head).then(|| branch.clone())
}

fn branch_tip(root: &str, branch: &str) -> Option<String> {
    let name = format!("refs/heads/{branch}");
    git_out(root, &["rev-parse", "--verify", "--quiet", &name]).ok()
}

/// What is in the folder and nowhere else: files, by path, and whether there are
/// commits that putting `saved` back would leave on no branch.
fn not_kept(root: &str, saved: &Kept, now: &State) -> Result<(Vec<String>, bool), String> {
    let commit_tree = crate::gitworkstate::tree_of(root, &now.head)?;
    let mut trees = vec![commit_tree];
    trees.extend(crate::gitworkstate::tree_of(root, &bring_ref(&saved.slug)));
    let mut staged = Vec::new();
    for one in kept::all(root, &saved.slug) {
        trees.push(one.state.tree);
        staged.extend(one.state.staged);
    }
    let mut files = kept::only_in(root, &now.tree, &trees)?;
    trees.push(now.tree.clone());
    trees.extend(staged);
    match &now.staged {
        Some(index) => files.extend(kept::only_in(root, index, &trees)?),
        // Half a merge, which is nobody's but the user's.
        None => files.extend(kept::listed(
            root,
            &["diff", "--name-only", "-z", "--diff-filter=U"],
        )?),
    }
    files.sort();
    files.dedup();

    let leaves = match &now.branch {
        None => Some(String::new()),
        Some(branch) => {
            (saved.state.branch.as_ref() == Some(branch)).then(|| format!("refs/heads/{branch}"))
        }
    };
    let commits = leaves.is_some_and(|leaving| {
        kept::refs_with(root, &now.head)
            .iter()
            .all(|name| *name == leaving)
    });
    Ok((files, commits))
}

fn restore(root: &str, now: &State, saved: &Kept, off_branch: bool) -> Result<(), String> {
    write_files(root, now, &saved.state.tree)?;
    if let Some(raw) = &saved.raw {
        write_raw(root, raw)?;
    }
    check_out_head(root, now, &saved.state, off_branch)?;
    let staged = match &saved.state.staged {
        Some(tree) => tree.clone(),
        None => saved.state.head.clone(),
    };
    git_out(root, &["read-tree", &staged])?;
    // Its answer is only whether anything differs from what is staged.
    let _ = git_out(root, &["update-index", "-q", "--refresh"]);

    let tree = crate::gitworkstate::working_state_tree(root, &saved.state.head)?;
    let missing = kept::changes(root, &tree, &saved.state.tree)?;
    match missing.first() {
        None => Ok(()),
        Some(first) => Err(format!(
            "{} didn't come back as it was{}.",
            first.path,
            match missing.len() {
                1 => String::new(),
                n => format!(", nor did {} more", n - 1),
            }
        )),
    }
}

/// Turn the folder from what it holds into `tree`. Git checks every file it is to
/// write against the index first, so one changed this very moment stops it before
/// it writes any.
fn write_files(root: &str, now: &State, tree: &str) -> Result<(), String> {
    let index = ScratchIndex::new(root, "put-back")?;
    index.git(&["read-tree", &now.head])?;
    index.git(&["-c", "core.safecrlf=false", "add", "-A", "--"])?;
    let here = index.git(&["write-tree"])?;
    if here != now.tree {
        return Err("Files here changed meanwhile. Try again in a moment.".into());
    }
    let _ = index.git(&["update-index", "-q", "--refresh"]);
    index
        .git(&["read-tree", "-m", "-u", &here, tree])
        .map(|_| ())
}

/// Give each file the bytes it had where Git wrote others: line endings it
/// converts, say, in a file that didn't have the usual ones.
fn write_raw(root: &str, raw: &str) -> Result<(), String> {
    let wanted: Vec<(String, String)> = kept::hashes_in(root, raw)?
        .into_iter()
        .filter(|(path, _)| {
            std::fs::symlink_metadata(Path::new(root).join(path)).is_ok_and(|m| m.is_file())
        })
        .collect();
    let paths: Vec<&str> = wanted.iter().map(|(path, _)| path.as_str()).collect();
    let here = kept::raw_hashes(root, &paths, false)?;
    for ((path, sha), _) in wanted.iter().zip(here).filter(|((_, sha), now)| sha != now) {
        let out = git_command(root, &["cat-file", "blob", sha], &[])
            .output()
            .map_err(|e| e.to_string())?;
        if !out.status.success() {
            return Err(String::from_utf8_lossy(&out.stderr).trim().to_string());
        }
        std::fs::write(Path::new(root).join(path), &out.stdout)
            .map_err(|e| format!("couldn't write {path}: {e}"))?;
    }
    Ok(())
}

fn check_out_head(root: &str, now: &State, saved: &State, off_branch: bool) -> Result<(), String> {
    const WHY: [&str; 3] = ["update-ref", "-m", "lpm: put local changes back"];
    let run = |args: &[&str]| git_out(root, &[&WHY, args].concat()).map(|_| ());
    let Some(branch) = saved.branch.as_ref().filter(|_| !off_branch) else {
        return run(&["--no-deref", "HEAD", &saved.head]);
    };
    let name = format!("refs/heads/{branch}");
    if now.branch.as_ref() == Some(branch) {
        return run(&[&name, &saved.head, &now.head]);
    }
    if branch_tip(root, branch).is_none() {
        run(&[&name, &saved.head, ""])?;
    }
    git_out(root, &["symbolic-ref", "HEAD", &name]).map(|_| ())
}

#[cfg(test)]
#[path = "gitputback_tests.rs"]
mod tests;
