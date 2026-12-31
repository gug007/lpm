use super::*;
use crate::git::{git_out, git_out_env};
use crate::gitbringhost as packing;
use crate::gitworkstate::LPM_IDENTITY;

fn sender(dir: &Path) -> String {
    let cwd = dir.to_string_lossy().into_owned();
    std::fs::create_dir_all(dir.join("app")).unwrap();
    git_out(&cwd, &["init", "-q", "-b", "main"]).unwrap();
    std::fs::write(dir.join("app/a.txt"), "one\n").unwrap();
    git_out(&cwd, &["add", "-A"]).unwrap();
    git_out_env(&cwd, &["commit", "-q", "-m", "first"], &LPM_IDENTITY).unwrap();
    cwd
}

/// Code from `root` waiting here for the command that claims it as `id`.
fn arrived(root: &str, folder: &Path, device: &str, id: &str) -> Value {
    runfolder::prepare(folder, None, || None).unwrap();
    let head = crate::gitworkstate::head_sha(root).unwrap();
    let pack = packing::pack(root, &head, &[]).unwrap();
    arriving().insert(
        id.to_string(),
        Incoming {
            device: device.into(),
            conn_id: 900,
            repo: "none/here".into(),
            folder: folder.to_path_buf(),
            _in_use: InUse::of(folder),
            pack,
            touched_at: crate::status::now_millis(),
        },
    );
    json!({ "work": { "id": id, "head": head, "snapshot": null, "sub": "app", "keep": true } })
}

#[test]
fn a_run_starts_in_its_folder_and_holds_its_turn_until_its_results_are_copied() {
    let dir = tempfile::tempdir().unwrap();
    let root = sender(&dir.path().join("here"));
    let folder = dir.path().join("runs/k/proj");
    let frame = arrived(&root, &folder, "mac-a", "w1");

    assert!(
        claim("mac-b", 900, &frame).is_err(),
        "another computer's code"
    );
    let work = claim("mac-a", 900, &frame).unwrap().unwrap();
    assert!(claim("mac-a", 900, &frame).is_err(), "claimed once");
    let landed = work.land("npm test", &|| true, |_| {}).unwrap().unwrap();
    assert_eq!(landed.cwd, folder.join("app"));
    std::fs::write(folder.join("app/report.txt"), "ok").unwrap();
    let results = landed.results(false).unwrap();
    assert_eq!(results["changed"], json!(["app/report.txt"]));

    let real = std::fs::canonicalize(&folder).unwrap();
    assert!(
        !readable("mac-a", "c1", &real),
        "not before the run is over"
    );
    landed.hold(901, "c1", "mac-a");
    assert!(readable("mac-a", "c1", &real));
    assert!(!readable("mac-b", "c1", &real));
    assert!(!readable("mac-a", "c0", &real), "the run before it");
    assert!(readable("mac-a", "", &real), "an older lpm names none");

    let second = arrived(&root, &folder, "mac-a", "w2");
    let (tx, rx) = std::sync::mpsc::channel();
    let next = std::thread::spawn(move || {
        let work = claim("mac-a", 900, &second).unwrap().unwrap();
        let landed = work.land("npm run build", &|| true, |what| {
            tx.send(what.to_string()).unwrap();
        });
        assert!(landed.unwrap().is_some());
    });
    let wait = std::time::Duration::from_secs(10);
    assert_eq!(rx.recv_timeout(wait).unwrap(), "npm test");
    assert!(folder.join("app/report.txt").exists());
    drop_conn(901);
    next.join().unwrap();
    assert!(!readable("mac-a", "c1", &real));
    assert!(!folder.join("app/report.txt").exists());
}

#[test]
fn a_run_that_failed_names_the_results_an_earlier_one_left() {
    let dir = tempfile::tempdir().unwrap();
    let root = sender(&dir.path().join("here"));
    let folder = dir.path().join("runs/k/proj");
    let land = |id: &str| {
        let mut frame = arrived(&root, &folder, "mac-a", id);
        frame["work"]["bring"] = json!(["out"]);
        let work = claim("mac-a", 900, &frame).unwrap().unwrap();
        work.land("npm test", &|| true, |_| {}).unwrap().unwrap()
    };
    drop(land("f1"));
    std::fs::write(folder.join(".git/info/exclude"), "out/\n").unwrap();
    std::fs::create_dir(folder.join("out")).unwrap();
    std::fs::write(folder.join("out/old.txt"), "an earlier run's").unwrap();
    let landed = land("f2");
    std::fs::write(folder.join("out/new.txt"), "this one's").unwrap();
    let failed = landed.results(true).unwrap();
    assert_eq!(failed["untouched"], json!(["out/old.txt"]));
    assert!(landed.results(false).unwrap()["untouched"].is_null());
}

#[test]
fn a_folder_is_set_up_once_for_the_same_packages() {
    let dir = tempfile::tempdir().unwrap();
    let root = sender(&dir.path().join("here"));
    let folder = dir.path().join("runs/k/proj");
    let land = |id: &str, key: &str| {
        let mut frame = arrived(&root, &folder, "mac-a", id);
        frame["work"]["setup"] =
            json!({ "command": "npm ci", "key": key, "project": "app", "sub": "" });
        let work = claim("mac-a", 900, &frame).unwrap().unwrap();
        work.land("npm test", &|| true, |_| {}).unwrap().unwrap()
    };
    assert!(land("s1", "k1").setup.is_some());
    let setup = land("s2", "k1").setup.expect("it hasn't worked yet");
    setup.is_done(&folder);
    assert!(land("s3", "k1").setup.is_none());
    assert!(land("s4", "k2").setup.is_some(), "the packages changed");
}

#[test]
fn code_no_command_claimed_goes_with_its_connection() {
    let dir = tempfile::tempdir().unwrap();
    let root = sender(&dir.path().join("here"));
    let folder = dir.path().join("runs/k/proj");
    let frame = arrived(&root, &folder, "mac-a", "left");
    // Dropping the connection the other tests share would take their code too.
    let conn = 902;
    let pack = {
        let mut waiting = arriving();
        let left = waiting.get_mut("left").unwrap();
        left.conn_id = conn;
        left.pack.clone()
    };
    assert!(pack.is_file());
    drop_conn(899);
    assert!(pack.is_file());
    drop_conn(conn);
    assert!(!pack.exists());
    assert!(claim("mac-a", conn, &frame).is_err());
}

#[test]
fn a_command_without_code_claims_nothing_and_a_path_out_is_refused() {
    assert!(claim("mac-a", 900, &json!({ "cwd": "~" }))
        .unwrap()
        .is_none());
    let out = json!({ "work": { "id": "x", "sub": "../elsewhere" } });
    assert!(claim("mac-a", 900, &out).is_err());
}

/// A run of `device`'s on `conn_id` that is over and holds its turn.
pub(crate) fn hold_for_test(conn_id: u64, id: &str, device: &str, folder: &Path) {
    let turn = HEAVY.turn("a finished run", &|| true, |_| {}).unwrap();
    let holding = Held {
        device: device.into(),
        folder: folder.to_path_buf(),
        _in_use: InUse::of(folder),
        _turn: turn,
    };
    held().insert((conn_id, id.into()), holding);
}

/// Stands in the line as `what`, and hears when its turn came.
pub(crate) fn next_for_test(what: &'static str) -> std::sync::mpsc::Receiver<()> {
    let (tx, rx) = std::sync::mpsc::channel();
    std::thread::spawn(move || {
        let _turn = HEAVY.turn(what, &|| true, |_| {});
        let _ = tx.send(());
    });
    rx
}
