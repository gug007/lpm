use super::*;
use std::time::Duration;

#[test]
fn clears_profiles_left_behind_and_not_one_in_use() {
    let root = tempfile::tempdir().unwrap();
    let (old, now) = (root.path().join("old"), root.path().join("now"));
    for dir in [&old, &now] {
        std::fs::create_dir_all(dir.join("Default")).unwrap();
    }
    in_use().insert(now.clone());
    clear(root.path());
    in_use().remove(&now);
    assert!(!old.exists());
    assert!(now.exists());
}

/// lpm's tab in the person's own Chrome, which says what was done with it.
struct MyChromeTab(std::sync::mpsc::Sender<String>);

impl Tab for MyChromeTab {
    fn call(&mut self, method: &str, _: serde_json::Value) -> Result<serde_json::Value, String> {
        self.0.send(method.to_string()).unwrap();
        Ok(serde_json::Value::Null)
    }
    fn events(&mut self, _: Duration) -> Vec<serde_json::Value> {
        Vec::new()
    }
    fn close(self: Box<Self>) {
        self.0.send("closed".into()).unwrap();
    }
}

fn in_my_chrome() -> (Signin, std::sync::mpsc::Receiver<String>) {
    let (tx, done) = std::sync::mpsc::channel();
    let signin = Signin {
        tab: Box::new(MyChromeTab(tx)),
        apart: None,
    };
    (signin, done)
}

#[test]
fn my_chrome_keeps_the_sign_in_and_loses_lpms_tab() {
    let (signin, done) = in_my_chrome();
    assert!(signin.finish(false).unwrap().is_none());
    assert_eq!(done.iter().collect::<Vec<_>>(), ["closed"]);
}

#[test]
fn my_chrome_shows_the_person_lpms_tab_when_the_site_wants_them() {
    let (signin, done) = in_my_chrome();
    signin.hand_over().unwrap();
    assert_eq!(done.iter().collect::<Vec<_>>(), ["Page.bringToFront"]);
}
