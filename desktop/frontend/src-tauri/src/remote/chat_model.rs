//! The model and level a chat's agent runs on, for the phone's menu: what they are
//! now (`chatModel`), and pointing the agent at others (`setChatModel`). The window
//! that owns the tabs reads and switches them as its own model menu does
//! (src/chatModelRemote.ts).
use crate::rt::AppHandle;
use crate::sys::MACHINE;
use serde_json::{json, Value};
use std::sync::mpsc::SyncSender;
use std::time::Duration;
use tauri::Manager;

pub(super) const FEATURE: &str = "chatModel";

const READ_WAIT: Duration = Duration::from_secs(10);
/// Codex's picker is walked a list at a time, and Claude can ask before it switches.
const SWITCH_WAIT: Duration = Duration::from_secs(45);

pub(super) fn handle(app: &AppHandle, out: &SyncSender<String>, v: &Value) {
    let (app, out, v) = (app.clone(), out.clone(), v.clone());
    std::thread::spawn(move || {
        let answer = if app.get_window("main").is_none() {
            Err(format!(
                "Open the lpm app on your {MACHINE} to switch the model."
            ))
        } else {
            let wait = if picks(&v) { SWITCH_WAIT } else { READ_WAIT };
            crate::tab_requests::ask_within(&app, "chat-model-request", asked(&v), wait)
                .ok_or_else(|| format!("lpm on your {MACHINE} didn't answer. Try again."))
        };
        let _ = out.try_send(reply(&v, answer.map_err(|why| told(&v, why))).to_string());
    });
}

/// A look that got no answer says nothing, so the phone keeps the model it shows.
fn told(v: &Value, why: String) -> String {
    if picks(v) {
        why
    } else {
        String::new()
    }
}

fn picks(v: &Value) -> bool {
    v["t"] == "setChatModel"
}

fn asked(v: &Value) -> Value {
    let mut asked = json!({ "project": v["project"], "terminalId": v["terminalId"] });
    if picks(v) {
        let field = |k: &str| v.get(k).and_then(Value::as_str).unwrap_or_default();
        asked["pick"] = json!({ "model": field("model"), "effort": field("effort") });
    }
    asked
}

fn reply(v: &Value, answer: Result<Value, String>) -> Value {
    let mut reply = match answer {
        Ok(answer) if answer["ok"] == true => json!({ "ok": true, "model": answer["model"] }),
        Ok(answer) => json!({ "ok": false, "error": answer["error"] }),
        Err(error) => json!({ "ok": false, "error": error }),
    };
    reply["t"] = v["t"].clone();
    if let Some(id) = v.get("reqId") {
        reply["reqId"] = id.clone();
    }
    reply
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_pick_goes_to_the_window_and_a_look_asks_for_none() {
        let look = json!({ "t": "chatModel", "project": "api", "terminalId": "t-1", "reqId": "r" });
        assert_eq!(
            asked(&look),
            json!({ "project": "api", "terminalId": "t-1" })
        );
        let pick = json!({ "t": "setChatModel", "project": "api", "terminalId": "t-1", "model": "opus" });
        assert_eq!(asked(&pick)["pick"], json!({ "model": "opus", "effort": "" }));
    }

    #[test]
    fn the_answer_goes_back_under_the_same_name_and_id() {
        let v = json!({ "t": "setChatModel", "reqId": "r-1" });
        let model = json!({ "cli": "claude", "model": "opus" });
        assert_eq!(
            reply(&v, Ok(json!({ "ok": true, "model": model }))),
            json!({ "t": "setChatModel", "ok": true, "model": model, "reqId": "r-1" })
        );
        assert_eq!(
            reply(&v, Ok(json!({ "ok": false, "error": "Claude is busy." })))["error"],
            "Claude is busy."
        );
        assert_eq!(reply(&v, Err("gone".into()))["ok"], false);
        assert_eq!(told(&v, "gone".into()), "gone");
        assert_eq!(told(&json!({ "t": "chatModel" }), "gone".into()), "");
    }
}
