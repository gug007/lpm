use super::*;
use std::cell::RefCell;

const HOUR: Duration = Duration::from_secs(60 * 60);

/// Every test's folders have ids of their own: the list of those in use is shared.
struct Runs {
    base: tempfile::TempDir,
    /// What's free, and what each folder that goes gives back.
    free: u64,
    each: u64,
    stays: Vec<String>,
    /// The projects whose folders were said to have gone.
    cleared: RefCell<Vec<String>>,
}

impl Runs {
    fn new(free: u64, each: u64) -> Self {
        let base = tempfile::tempdir().unwrap();
        Runs {
            base,
            free,
            each,
            stays: Vec::new(),
            cleared: RefCell::default(),
        }
    }

    /// The folder of a run that ended `ago`.
    fn add(&self, id: &str, ago: Duration) -> PathBuf {
        let place = self.base.path().join(id);
        std::fs::create_dir_all(place.join("app")).unwrap();
        let used = std::fs::File::create(place.join("used")).unwrap();
        used.set_modified(SystemTime::now() - ago).unwrap();
        place.join("app")
    }

    fn left(&self) -> Vec<String> {
        let all = runfolder::all(self.base.path());
        let mut left: Vec<String> = all.into_iter().map(|(id, _)| id).collect();
        left.sort();
        left
    }

    /// What was made of it, and how often it was said that folders go.
    fn make(&self, folder: &Path, wanted: &dyn Fn() -> bool) -> (Result<(), Short>, usize) {
        let before = self.left().len();
        let disk = Disk {
            base: self.base.path(),
            free: &|| Some(self.free + (before - self.left().len()) as u64 * self.each),
            stays: &|place| self.stays.contains(&id_of(place)),
            settles: Duration::ZERO,
            cleared: &|project, _| self.cleared.borrow_mut().push(project.into()),
        };
        let told = RefCell::new(0);
        let made = disk.make(folder, wanted, &mut || *told.borrow_mut() += 1);
        (made, told.into_inner())
    }
}

#[test]
fn with_room_to_spare_nothing_goes() {
    let runs = Runs::new(26 * GB, GB);
    runs.add("a00000000001", 50 * HOUR);
    let own = runs.base.path().join("a00000000002/app");
    assert_eq!(runs.make(&own, &|| true), (Ok(()), 0));
    assert_eq!(runs.left(), ["a00000000001"]);
}

#[test]
fn the_oldest_go_until_there_is_room() {
    let runs = Runs::new(GB, GB);
    runs.add("b00000000001", 2 * HOUR);
    runs.add("b00000000002", 90 * HOUR);
    runs.add("b00000000003", 50 * HOUR);
    let own = runs.base.path().join("b00000000004/app");
    assert_eq!(runs.make(&own, &|| true), (Ok(()), 1));
    assert_eq!(runs.left(), ["b00000000001"]);
    assert_eq!(runs.cleared.take(), ["app", "app"]);
}

#[test]
fn what_may_still_be_needed_stays_and_the_run_does_not_start() {
    let mut runs = Runs::new(GB, 50 * GB);
    let own = runs.add("c00000000001", 90 * HOUR);
    let used = InUse::of(&runs.add("c00000000002", 80 * HOUR));
    runs.add("c00000000003", HOUR / 2);
    runs.add("c00000000004", 70 * HOUR);
    runs.stays.push("c00000000004".into());
    let short = Short {
        free: GB,
        need: LEAST,
    };
    let (made, _) = runs.make(&own, &|| true);
    assert_eq!(made, Err(short));
    assert_eq!(runs.left().len(), 4);

    drop(used);
    assert_eq!(runs.make(&own, &|| true).0, Ok(()));
    assert_eq!(
        runs.left(),
        ["c00000000001", "c00000000003", "c00000000004"]
    );
}

#[test]
fn nothing_goes_for_a_run_another_computer_took() {
    let runs = Runs::new(GB, 50 * GB);
    runs.add("d00000000001", 90 * HOUR);
    let own = runs.base.path().join("d00000000002/app");
    assert!(runs.make(&own, &|| false).0.is_err());
    assert_eq!(runs.left(), ["d00000000001"]);
}

#[test]
fn a_folder_made_anew_needs_what_the_last_one_took() {
    let runs = Runs::new(26 * GB, GB);
    let own = runs.base.path().join("e00000000001/app");
    remember(runs.base.path(), "e00000000001".into(), 40 * GB);
    remember(runs.base.path(), "e00000000002".into(), GB);
    let short = Short {
        free: 26 * GB,
        need: 40 * GB,
    };
    assert_eq!(runs.make(&own, &|| true).0, Err(short));
    let other = runs.base.path().join("e00000000002/app");
    assert_eq!(runs.make(&other, &|| true).0, Ok(()));

    let cwd = own.to_string_lossy().into_owned();
    runfolder::prepare(&own, None, || None).unwrap();
    assert!(runs.make(&own, &|| true).0.is_err(), "no code landed yet");
    std::fs::write(own.join("a.txt"), "one").unwrap();
    let git = |args: &[&str]| crate::git::git_out(&cwd, args).unwrap();
    git(&["add", "-A"]);
    let author = &crate::gitworkstate::LPM_IDENTITY;
    crate::git::git_out_env(&cwd, &["commit", "-q", "-m", "first"], author).unwrap();
    git(&["update-ref", "refs/lpm/run", "HEAD"]);
    assert_eq!(runs.make(&own, &|| true).0, Ok(()), "it stands");
}

#[test]
fn a_new_folder_is_measured_once() {
    let base = tempfile::tempdir().unwrap();
    let folder = base.path().join("f00000000001/app");
    runfolder::prepare(&folder, None, || None).unwrap();
    std::fs::write(folder.join("out.bin"), vec![7; 200_000]).unwrap();
    let place = folder.parent().unwrap();
    assert!(runfolder::take_unmeasured(place));
    measure(place);
    assert!(sizes(base.path())["f00000000001"] >= 200_000);
    assert!(!runfolder::take_unmeasured(place));
    runfolder::prepare(&folder, None, || None).unwrap();
    assert!(!runfolder::take_unmeasured(place), "it stands");
}

#[test]
fn says_what_each_computer_has() {
    let short = |free: u64, need: u64| Short { free, need };
    let here = short(2 * GB + GB / 2 + 7, 12 * GB + 5).on("this computer");
    assert_eq!(
        here,
        "there isn't enough disk space, so nothing ran: this computer has 2.5 GB free and this \
         needs about 13 GB. To make room, open Disk space in lpm or use `lpm disk` there, then \
         run it again"
    );
    let studio = short(3 * GB - 1, 3 * GB).on("Studio");
    assert!(studio.contains("Studio has 2.9 GB free and this needs about 3 GB."));

    let lost = "the connection was lost".to_string();
    assert_eq!(none_has(std::slice::from_ref(&lost)), None);
    assert_eq!(none_has(&[lost, here.clone()]), Some(here.clone()));
    let both = none_has(&[here, studio]).unwrap();
    assert_eq!(both.matches("To make room").count(), 1);
    assert!(both.contains("about 13 GB; Studio has 2.9 GB free"));
}
