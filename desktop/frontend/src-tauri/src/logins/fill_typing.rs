// Typing into a sign-in form as a person would: the field focused, what's in it
// replaced, then Enter.
use super::{reason, script, wait_for, Failure, Page, ENTER_WAIT};
use crate::agentbrowser::Tab;
use serde_json::{json, Value};
use std::time::Duration;

const RETYPE_WAIT: Duration = Duration::from_millis(300);

pub(super) fn type_into(tab: &mut dyn Tab, kind: &str, text: &str) -> Result<(), Failure> {
    match type_once(tab, kind, text) {
        // In the person's own Chrome, another extension's frame in the page (a
        // password manager's fill menu) cuts lpm off it for a moment.
        Err(Failure::Reason(why)) if cut_off(&why) => {
            std::thread::sleep(RETYPE_WAIT);
            type_once(tab, kind, text)
        }
        typed => typed,
    }
}

fn cut_off(why: &str) -> bool {
    why.contains("Detached while handling command") || why.contains("Debugger is not attached")
}

/// Focusing the field selects what's in it, so typing again replaces it.
fn type_once(tab: &mut dyn Tab, kind: &str, text: &str) -> Result<(), Failure> {
    let focused = script(tab, "focus", kind).map_err(Failure::Reason)?;
    if focused != Value::Bool(true) {
        return Err(reason("the sign-in form changed while lpm was typing"));
    }
    tab.call("Input.insertText", json!({ "text": text }))
        .map(|_| ())
        .map_err(Failure::Reason)
}

/// Enter, as a person would; the form's button when Enter does nothing.
pub(super) fn submit(tab: &mut dyn Tab, kind: &str, before: &Page) {
    press_enter(tab);
    if wait_for(tab, ENTER_WAIT, |now| now.moved_on_from(before))
        .is_some_and(|now| !now.moved_on_from(before))
    {
        let _ = script(tab, "click", kind);
    }
}

pub(super) fn press_enter(tab: &mut dyn Tab) {
    for (kind_of_event, text) in [("keyDown", Some("\r")), ("keyUp", None)] {
        let mut event = json!({
            "type": kind_of_event, "key": "Enter", "code": "Enter",
            "windowsVirtualKeyCode": 13, "nativeVirtualKeyCode": 13,
        });
        if let Some(text) = text {
            event["text"] = json!(text);
        }
        let _ = tab.call("Input.dispatchKeyEvent", event);
    }
}
