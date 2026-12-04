// An action's popup for lpm Link, and its app: the same page and data the
// desktop shows, made here and rendered by the phone. Its commands may take a
// while, so it answers through the out-queue from a worker thread. A page read
// from a file here loads its own files from beside it, as on the desktop: the
// phone gets a token for the page's folder and asks for them with `fileChunk`.
use crate::config::popup::View;
use crate::htmlproto::PreviewRoots;
use serde_json::{json, Value};
use std::path::{Path, PathBuf};
use std::sync::mpsc::SyncSender;
use std::sync::OnceLock;

/// The phone may send `actionPopup`, and offers a popup for actions that have one.
pub const FEATURE: &str = "actionPopup";
/// The phone may send `actionApp`, and opens the app of an action that has one.
pub const APP_FEATURE: &str = "actionApp";

pub fn handle(out: &SyncSender<String>, v: &Value, view: View) {
    let out = out.clone();
    let v = v.clone();
    std::thread::spawn(move || {
        let project = v["project"].as_str().unwrap_or_default().to_string();
        let action = v["action"].as_str().unwrap_or_default().to_string();
        let fresh = v["fresh"].as_bool().unwrap_or(false);
        let _ = out.try_send(reply(&project, &action, fresh, view).to_string());
    });
}

fn reply(project: &str, action: &str, fresh: bool, view: View) -> Value {
    let (t, field) = match view {
        View::Popup => ("actionPopup", "popup"),
        View::App => ("actionApp", "app"),
    };
    let mut reply = match crate::popup_content::content(project, action, fresh, view) {
        Ok(mut page) => {
            page.files = page.file.take().and_then(|file| lend(Path::new(&file)));
            json!({ "ok": true, field: page })
        }
        Err(error) => json!({ "ok": false, "error": error }),
    };
    reply["t"] = json!(t);
    reply["project"] = json!(project);
    reply["action"] = json!(action);
    reply
}

/// The folders of pages sent to phones, apart from the desktop's own previews.
fn lent() -> &'static PreviewRoots {
    static LENT: OnceLock<PreviewRoots> = OnceLock::new();
    LENT.get_or_init(PreviewRoots::default)
}

/// The token the folder of `file`, a resolved path, is lent under.
pub(crate) fn lend(file: &Path) -> Option<String> {
    Some(lent().token_for(file.parent()?.to_path_buf()))
}

/// The folder a page sent to a phone was read from, by its token.
pub fn page_folder(token: &str) -> Option<PathBuf> {
    lent().root(token)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_page_lends_its_own_folder() {
        let tmp = tempfile::tempdir().unwrap();
        let page = tmp.path().join("app.html");
        let token = lend(&page).unwrap();
        assert_eq!(page_folder(&token).as_deref(), Some(tmp.path()));
        assert_eq!(lend(&page), Some(token));
        assert_eq!(page_folder("no-such-token"), None);
    }

    #[test]
    fn an_unknown_project_answers_with_an_error_not_a_page() {
        let v = reply(
            "no-such-project-for-popup-test",
            "no-such-action-for-popup-test",
            false,
            View::Popup,
        );
        assert_eq!(v["t"], "actionPopup");
        assert_eq!(v["ok"], false);
        assert!(v.get("popup").is_none());
    }

    #[test]
    fn an_app_answers_under_its_own_name() {
        let v = reply(
            "no-such-project-for-popup-test",
            "no-such-action-for-popup-test",
            false,
            View::App,
        );
        assert_eq!(v["t"], "actionApp");
        assert_eq!(v["ok"], false);
        assert!(v.get("app").is_none());
    }
}
