//! Undoes an agent's turn, or every turn a rewind of its chat goes back over
//! (agent_checkpoint_restore.rs). The files are saved as they were before and
//! after it, so that the undo's own Undo brings back what it changed and no more.
use crate::agent_checkpoint::{keep, with_worktree};
use crate::agent_checkpoint_back::{put, stopped, without, Reach, Stretch};
use crate::agent_checkpoint_git::{self as cgit, Repo, Snap};
use crate::agent_checkpoint_held::with_held;
use crate::agent_checkpoint_restore::{end_of, turn, Undone, ALREADY, CHANGED_SINCE, GONE};
use crate::agent_checkpoint_store::{self as store, Record, TakenBack};
use crate::gitscratch::ScratchIndex;
use crate::status::now_millis;

const BACK_CHANGED: &str =
    "Files this undo changed were changed again since, so they can't be brought back.";

/// What an undo took back, for its own Undo.
#[derive(Default, Debug, PartialEq)]
pub(crate) struct Undid {
    /// Turns with nothing left to undo.
    pub(crate) turns: Vec<String>,
    /// Each file, after the turn it was of.
    pub(crate) files: Vec<(String, String)>,
}

impl Undid {
    fn add(&mut self, turn: String, files: Vec<String>) {
        self.files
            .extend(files.into_iter().map(|file| (turn.clone(), file)));
        self.turns.push(turn);
    }
}

pub(crate) fn refuse_undone(turn: &Record, since: bool) -> Result<(), String> {
    if turn.safety {
        return Err(GONE.into());
    }
    if turn.undone && !since {
        return Err(ALREADY.into());
    }
    Ok(())
}

pub(crate) struct Alone {
    /// The files as they are.
    pub(crate) now: String,
    /// The files without the changes; None when those won't come off alone.
    pub(crate) after: Option<String>,
    pub(crate) undid: Undid,
}

/// Takes what `turn` changed off the files `scratch` holds as `now` or, for a
/// rewind, which gives the files the chat says it `edited`, what any of its turns
/// from there on did.
pub(crate) fn alone(
    turn: &Record,
    repo: &Repo,
    scratch: &ScratchIndex,
    now: String,
    edited: Option<&[String]>,
) -> Result<Alone, String> {
    let dir = turn.dir.as_str();
    let reach = Reach::of(turn, &now, edited.is_some())?;
    let files = reach.stretches.iter().flat_map(|stretch| &stretch.files);
    let now = with_held(scratch, repo, now, &files.cloned().collect::<Vec<_>>())?;
    let mut after = without(dir, repo, scratch, &reach.stretches)?;
    if let (Some(tree), Some(edited)) = (&after, edited) {
        if reach.missed(turn, edited, tree)? {
            after = None;
        }
    }
    let mut undid = Undid::default();
    for (id, stretch) in reach.turns.into_iter().zip(reach.stretches) {
        undid.add(id, stretch.files);
    }
    Ok(Alone { now, after, undid })
}

pub(crate) fn undo(terminal: &str, checkpoint: &str, whole: bool) -> Result<Undone, String> {
    let (target, repo) = turn(checkpoint)?;
    if target.safety {
        return bring_back(&target, &repo);
    }
    refuse_undone(&target, false)?;
    match take_back(terminal, &target, &repo, whole, None)? {
        Some(copy) => Ok(Undone { undo: Some(copy) }),
        None => Err(ALREADY.into()),
    }
}

pub(crate) fn rewind(
    terminal: &str,
    checkpoint: &str,
    whole: bool,
    edited: &[String],
) -> Result<Undone, String> {
    let (target, repo) = turn(checkpoint)?;
    refuse_undone(&target, true)?;
    let undo = take_back(terminal, &target, &repo, whole, Some(edited))?;
    Ok(Undone { undo })
}

/// `now` as `scratch` holds it, for every file to go back to before `target`.
pub(crate) fn everything(
    target: &Record,
    repo: &Repo,
    scratch: &ScratchIndex,
    now: String,
) -> Result<String, String> {
    let files = cgit::changed_files(&target.dir, &target.start.tree, &now)?;
    with_held(scratch, repo, now, &files)
}

/// Puts the files back; the copy that undoes it, or None when they already are.
fn take_back(
    terminal: &str,
    target: &Record,
    repo: &Repo,
    whole: bool,
    edited: Option<&[String]>,
) -> Result<Option<String>, String> {
    let dir = target.dir.as_str();
    let done = with_worktree(&repo.top, |last| -> Result<_, String> {
        let (scratch, now) = cgit::working_tree(dir, repo)?;
        if whole {
            let now = everything(target, repo, &scratch, now)?;
            if now == target.start.tree {
                return Ok(None);
            }
            let undid = everything_since(target, &now)?;
            let before = cgit::save(dir, now.clone(), last.as_ref())?;
            *last = Some(before.clone());
            cgit::rewind(&scratch, &now, &target.start.tree)
                .map_err(|e| stopped(dir, repo, &before.commit, &target.start.tree, e))?;
            return Ok(Some((before, target.start.clone(), undid)));
        }
        let Alone { now, after, undid } = alone(target, repo, &scratch, now, edited)?;
        let after = after.ok_or(CHANGED_SINCE)?;
        if after == now {
            return Ok(None);
        }
        let (before, after) = swap(dir, repo, last, now, after)?;
        Ok(Some((before, after, undid)))
    })?;
    let Some((before, after, undid)) = done else {
        return Ok(None);
    };
    store::change(|records| {
        for r in records.iter_mut() {
            r.undone |= undid.turns.contains(&r.id);
            let files = undid.files.iter().filter(|(id, _)| *id == r.id);
            r.taken_back.extend(files.map(|(_, file)| TakenBack {
                file: file.clone(),
                path: String::new(),
            }));
        }
    });
    Ok(Some(keep_copy(target, terminal, before, after, undid)))
}

/// What every file going back to before `target` undoes: the turns of any agent
/// from there on, but for the files of one still at work, which may change more.
fn everything_since(target: &Record, now: &str) -> Result<Undid, String> {
    let turns: Vec<Record> = store::read(|records| {
        records
            .iter()
            .filter(|r| !r.safety && !r.undone && r.top == target.top)
            .filter(|r| r.id == target.id || r.at > target.at)
            .cloned()
            .collect()
    });
    let mut undid = Undid::default();
    for turn in turns {
        let over = turn.id == target.id || end_of(&turn).is_some();
        let files = if over && turn.files != Some(0) {
            Stretch::of(&turn, now)?.files
        } else {
            Vec::new()
        };
        undid.add(turn.id, files);
    }
    Ok(undid)
}

/// Turns the files from `now` into `after`, saving both.
pub(crate) fn swap(
    dir: &str,
    repo: &Repo,
    last: &mut Option<Snap>,
    now: String,
    after: String,
) -> Result<(Snap, Snap), String> {
    let before = cgit::save(dir, now, last.as_ref())?;
    *last = Some(before.clone());
    let after = cgit::save(dir, after, None)?;
    put(dir, repo, &before.commit, &after.commit)?;
    *last = Some(after.clone());
    Ok((before, after))
}

/// Undoes an undo: what it changed comes back, over what the files are now.
fn bring_back(copy: &Record, repo: &Repo) -> Result<Undone, String> {
    let dir = copy.dir.as_str();
    let end = copy.end.as_ref().ok_or(GONE)?;
    with_worktree(&repo.top, |last| -> Result<_, String> {
        let (scratch, now) = cgit::working_tree(dir, repo)?;
        let undone = [Stretch::between(dir, &copy.start.commit, &end.commit)?];
        let now = with_held(&scratch, repo, now, &undone[0].files)?;
        let after = without(dir, repo, &scratch, &undone)?.ok_or(BACK_CHANGED)?;
        if after != now {
            swap(dir, repo, last, now, after)?;
        }
        Ok(())
    })?;
    store::change(|records| {
        for r in records.iter_mut() {
            let files = copy.undid_files.iter().filter(|(id, _)| *id == r.id);
            if copy.undid.contains(&r.id) || files.clone().next().is_some() {
                r.undone = false;
            }
            r.taken_back
                .retain(|taken| !files.clone().any(|(_, file)| *file == taken.file));
        }
    });
    Ok(Undone { undo: None })
}

/// Notes the files from `before` and `after` an undo of `target`: what its Undo takes.
pub(crate) fn keep_copy(
    target: &Record,
    terminal: &str,
    before: Snap,
    after: Snap,
    undid: Undid,
) -> String {
    let now = now_millis();
    let id = store::next_id(now);
    keep(Record {
        id: id.clone(),
        session: target.session.clone(),
        key: target.key.clone(),
        pane: terminal.to_string(),
        project: target.project.clone(),
        dir: target.dir.clone(),
        top: target.top.clone(),
        at: now,
        taken: now,
        start: before,
        end: Some(after),
        ended: None,
        files: None,
        theirs: Vec::new(),
        taken_back: Vec::new(),
        stopped: false,
        queued: false,
        undone: false,
        safety: true,
        undid: undid.turns,
        undid_files: undid.files,
    });
    id
}

#[cfg(test)]
#[path = "agent_checkpoint_undo_tests.rs"]
mod tests;
