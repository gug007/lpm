//! A run's folder (runfolder.rs) keeps what every build there made, and Cargo, for
//! one, never deletes what older ones left. One that has grown past the limit
//! loses what newer Rust builds replaced once no run has needed it for an hour, and
//! when that isn't enough, its biggest build folders. Its code and its installed
//! packages stay. After the second the next run there builds from scratch, and says
//! why. The thread that cleans up by itself (auto.rs) looks at them.
use super::auto::GB;
use super::cargo_builds::{is_target, Target};
use super::{history, is_real_dir, runs, unused_for, whole_size, SIZES};
use crate::claude_dirs::modified;
use crate::rebuildable::{self, Kind};
use crate::runfolder::{self, JUST_USED};
use crate::{foldersize, keepawake_hold, releases, runroom};
use std::path::{Path, PathBuf};

const LIMIT: u64 = 20 * GB;

/// Beside a run's folder, from when a run there ended until its size was looked at.
const ENDED: &str = "ended";
/// Beside it, too, from when it was trimmed until a run said so: how big it was.
const TRIMMED: &str = "trimmed";

/// A run in a folder. Once it's over, the folder's size is to be looked at.
pub(crate) struct Run(Option<PathBuf>);

impl Run {
    pub(crate) fn of(folder: &Path) -> Self {
        Run(folder.parent().map(Path::to_path_buf))
    }

    /// Why this run builds from scratch, if lpm is the reason. Said once.
    pub(crate) fn slow_because(&self) -> Option<String> {
        let note = self.0.as_ref()?.join(TRIMMED);
        let was: u64 = std::fs::read_to_string(&note).ok()?.trim().parse().ok()?;
        std::fs::remove_file(&note).ok()?;
        Some(format!(
            "lpm emptied the build folders here since the last run, as this folder had grown to \
             {} GB. This run builds from scratch, so it takes longer.",
            was / GB
        ))
    }
}

impl Drop for Run {
    fn drop(&mut self) {
        if let Some(place) = &self.0 {
            let _ = std::fs::write(place.join(ENDED), "");
        }
    }
}

/// Looks at the folders whose last run is over for long enough. Not on battery:
/// it reads all of a big folder.
pub(super) fn tick() {
    let Ok(base) = runfolder::base() else {
        return;
    };
    for (id, project) in runfolder::all(&base) {
        let place = base.join(&id);
        if !unused_for(modified(&place.join(ENDED)), JUST_USED) {
            continue;
        }
        if !keepawake_hold::on_power() || runs::is_busy(&place) {
            continue;
        }
        let _ = std::fs::remove_file(place.join(ENDED));
        if runs::is_unticked(&id) {
            continue;
        }
        let freed = foldersize::gently(|| trim(&base, &place, &project, LIMIT, &trim_replaced));
        if freed > 0 {
            SIZES.forget(&place);
            history::note_run(&project, freed);
        }
    }
}

/// Returns what that freed. `trim_replaced` does without a build from scratch.
fn trim(
    base: &Path,
    place: &Path,
    project: &str,
    limit: u64,
    trim_replaced: &dyn Fn(&Path, &Path) -> u64,
) -> u64 {
    let was = whole_size(place);
    if was < limit {
        return 0;
    }
    let folder = place.join(project);
    let mut builds = rebuildable::find(&folder, &[]).folders;
    builds.retain(|build| build.kind == Kind::Build);
    let mut freed = 0;
    for build in &mut builds {
        let replaced = trim_replaced(place, &folder.join(&build.path));
        build.bytes = build.bytes.saturating_sub(replaced);
        freed += replaced;
    }
    // Less isn't worth a build from scratch.
    let is_little = builds.iter().map(|build| build.bytes).sum::<u64>() < limit / 4;
    if is_little || was.saturating_sub(freed) < limit {
        return freed;
    }
    builds.sort_by_key(|build| std::cmp::Reverse(build.bytes));
    let mut emptied = false;
    for build in builds {
        // So that the next few builds don't bring it over the limit again.
        if was.saturating_sub(freed) <= limit / 2 {
            break;
        }
        let dir = folder.join(&build.path);
        let kept = releases::kept_in(&dir);
        // Out of the way at once, so a run that starts finds all of it or none.
        let aside = |path: &Path| match is_real_dir(path) {
            true => runfolder::set_aside(base, path),
            false => releases::delete(path),
        };
        let gone = runroom::while_unused(place, || releases::remove_around(&dir, &kept, &aside));
        match gone {
            Some(Ok(())) => {
                freed += build.bytes;
                emptied = true;
            }
            Some(Err(_)) => {}
            None => break,
        }
    }
    if emptied {
        let _ = std::fs::write(place.join(TRIMMED), was.to_string());
    }
    let _ = runfolder::sweep(base);
    freed
}

/// Deletes what newer builds in `dir` replaced, and stops once a run starts: Cargo
/// goes on from whatever is left. Returns what that freed.
fn trim_replaced(place: &Path, dir: &Path) -> u64 {
    if !is_target(dir) {
        return 0;
    }
    let still_free = |_: &[PathBuf]| {
        runroom::while_unused(place, || true).ok_or_else(|| "A test run started.".to_string())
    };
    Target::at(dir, &[]).trim(JUST_USED, &still_free).0
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::rebuildable::tests::write;

    const FILE: u64 = 16 * 1024;

    fn place(base: &Path, id: &str) -> PathBuf {
        let place = base.join(id);
        for file in [
            "app/Cargo.toml",
            "app/src/main.rs",
            "app/target/debug/a",
            "app/target/debug/b",
            "app/target/debug/c",
            "app/target/release/bundle/dmg/App.dmg",
            "app/web/package.json",
            "app/web/.next/x",
            "app/web/node_modules/a/index.js",
        ] {
            write(&place, file);
        }
        place
    }

    fn there(place: &Path) -> Vec<&'static str> {
        [
            "app/src/main.rs",
            "app/target/debug",
            "app/target/release/bundle/dmg/App.dmg",
            "app/web/.next",
            "app/web/node_modules/a/index.js",
        ]
        .into_iter()
        .filter(|rel| place.join(rel).exists())
        .collect()
    }

    #[test]
    fn a_folder_past_the_limit_loses_its_biggest_builds_and_nothing_else() {
        let base = tempfile::tempdir().unwrap();
        let place = place(base.path(), "e00000000001");
        let freed = trim(base.path(), &place, "app", 8 * FILE, &trim_replaced);
        assert!((3 * FILE..5 * FILE).contains(&freed), "{freed}");
        assert_eq!(
            there(&place),
            [
                "app/src/main.rs",
                "app/target/release/bundle/dmg/App.dmg",
                "app/web/node_modules/a/index.js"
            ]
        );
        let left = std::fs::read_dir(base.path()).unwrap().count();
        assert_eq!(left, 1, "nothing stays set aside");
    }

    #[test]
    fn nothing_is_built_from_scratch_when_old_builds_are_enough() {
        let base = tempfile::tempdir().unwrap();
        let place = place(base.path(), "e00000000004");
        let old = |_: &Path, dir: &Path| match std::fs::remove_file(dir.join("debug/c")) {
            Ok(()) => FILE,
            Err(_) => 0,
        };
        assert_eq!(trim(base.path(), &place, "app", 9 * FILE, &old), FILE);
        assert_eq!(there(&place).len(), 5);
        assert!(!place.join(TRIMMED).exists());
    }

    #[test]
    fn a_small_one_or_one_a_run_uses_stays_as_it_is() {
        let base = tempfile::tempdir().unwrap();
        let place = place(base.path(), "e00000000002");
        assert_eq!(
            trim(base.path(), &place, "app", 900 * FILE, &trim_replaced),
            0
        );
        let used = runroom::InUse::of(&place.join("app"));
        assert_eq!(
            trim(base.path(), &place, "app", 8 * FILE, &trim_replaced),
            0
        );
        assert_eq!(there(&place).len(), 5);
        assert!(!place.join(TRIMMED).exists());
        drop(used);
        assert!(trim(base.path(), &place, "app", 8 * FILE, &trim_replaced) > 0);
    }

    #[test]
    fn the_next_run_says_why_it_is_slow_and_the_one_after_does_not() {
        let base = tempfile::tempdir().unwrap();
        let place = base.path().join("e00000000003");
        let folder = place.join("app");
        std::fs::create_dir_all(&folder).unwrap();
        std::fs::write(place.join(TRIMMED), (44 * GB + 5).to_string()).unwrap();
        let run = Run::of(&folder);
        assert!(!place.join(ENDED).exists());
        let why = run.slow_because().unwrap();
        assert!(
            why.contains("44 GB") && why.contains("from scratch"),
            "{why}"
        );
        assert_eq!(run.slow_because(), None);
        drop(run);
        assert!(place.join(ENDED).exists());
    }
}
