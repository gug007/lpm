//! lpm's Find and zoom shortcuts, pressed while a browser tab's page has the
//! keyboard, and Find while a mini app's has it. A script of lpm's own (browser_keys.js) says which one it was, with
//! a secret the page never sees, so the page can't press one itself.
use crate::page_messages::{self, From};
use crate::rt::Webview;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::{Mutex, OnceLock};
use tauri::{Emitter, Manager};

const SCRIPT: &str = include_str!("browser_keys.js");
const CHANNEL: &str = "lpmPageKeys";
const PRESSED: &str = "browser-key";
const MAX_MESSAGE: usize = 200;

#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
enum Act {
    Find,
    ZoomIn,
    ZoomOut,
    ZoomReset,
}

#[derive(Deserialize)]
struct Message {
    #[serde(rename = "lpmPageKeys")]
    pressed: Pressed,
}

#[derive(Deserialize)]
struct Pressed {
    secret: String,
    act: Act,
}

#[derive(Clone, Serialize)]
struct Told {
    id: String,
    act: Act,
}

fn secrets() -> &'static Mutex<HashMap<String, String>> {
    static SECRETS: OnceLock<Mutex<HashMap<String, String>>> = OnceLock::new();
    SECRETS.get_or_init(Default::default)
}

/// The script for a new tab's pages. Only a browser tab's `zooms`.
pub(crate) fn script(id: &str, zooms: bool) -> String {
    let secret = uuid::Uuid::new_v4().simple().to_string();
    let script = SCRIPT
        .replace("__LPM_KEYS_SECRET__", &format!("{secret:?}"))
        .replace("__LPM_KEYS_CHANNEL__", &format!("{CHANNEL:?}"))
        .replace("__LPM_KEYS_MAC__", &cfg!(target_os = "macos").to_string())
        .replace("__LPM_KEYS_ZOOMS__", &zooms.to_string())
        .replace("__LPM_KEYS_FRAMED__", "false");
    secrets().lock().unwrap().insert(id.to_string(), secret);
    script
}

fn read(secret: &str, size: usize, body: impl FnOnce() -> String) -> Option<Act> {
    if size > MAX_MESSAGE {
        return None;
    }
    let message: Message = serde_json::from_str(&body()).ok()?;
    (message.pressed.secret == secret).then_some(message.pressed.act)
}

/// Starts taking the shortcuts of a tab that just opened.
pub(crate) fn listen(page: &Webview) {
    let (app, id) = (page.app_handle().clone(), page.label().to_string());
    page_messages::listen(page, CHANNEL, From::AnyFrame, move |size, body| {
        let Some(secret) = secrets().lock().unwrap().get(&id).cloned() else {
            return;
        };
        let Some(act) = read(&secret, size, body) else {
            return;
        };
        if act == Act::Find {
            // What's typed next goes in lpm's own Find bar.
            if let Some(main) = app.get_webview("main") {
                let _ = main.set_focus();
            }
        }
        let _ = app.emit_to(
            "main",
            PRESSED,
            Told {
                id: id.clone(),
                act,
            },
        );
    });
}

pub(crate) fn forget(id: &str) {
    secrets().lock().unwrap().remove(id);
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_a_message_with_the_secret_is_a_shortcut() {
        let said = |body: &str| read("s3cret", body.len(), || body.to_string());
        assert_eq!(
            said(r#"{"lpmPageKeys":{"secret":"s3cret","act":"zoomIn"}}"#),
            Some(Act::ZoomIn)
        );
        assert_eq!(
            said(r#"{"lpmPageKeys":{"secret":"guess","act":"find"}}"#),
            None
        );
        assert_eq!(
            said(r#"{"lpmPageKeys":{"secret":"s3cret","act":"quit"}}"#),
            None
        );
        assert_eq!(read("s3cret", 5000, || unreachable!()), None);
    }

    #[test]
    fn the_script_is_filled_in() {
        let script = script("browser-keys-test", true);
        assert!(!script.contains("__LPM_KEYS"));
        forget("browser-keys-test");
    }
}
