//! The phone's Talk button. `talkPlan` sorts one sentence into a plan on a
//! worker, since the AI CLI takes seconds; `talkRun` hands an approved plan to
//! the main window, which runs it as its own Approve does. A phone's `can`
//! names the kinds of plan it shows besides an agent started now.
use super::RemoteHub;
use crate::rt::AppHandle;
use crate::sys::MACHINE;
use crate::talkplan::{TalkCan, TalkContext, TalkFocus, TalkPlan};
use serde::Deserialize;
use serde_json::{json, Value};
use std::sync::mpsc::SyncSender;
use tauri::Manager;

/// The phone may send `talkPlan` and `talkRun`.
pub const FEATURE: &str = "talk";
/// `talkPlan` may carry `current`: the plan on screen, which `text` changes.
pub const CHANGE_FEATURE: &str = "talkChange";

fn stamped(verb: &str, mut reply: Value, v: &Value) -> Value {
    reply["t"] = json!(verb);
    if let Some(req) = v.get("reqId").filter(|r| !r.is_null()) {
        reply["reqId"] = req.clone();
    }
    reply
}

/// What the phone can show besides an agent started now: an lpm Link that
/// predates `can` sends none.
fn can_of(v: &Value) -> TalkCan {
    let names: Vec<String> = v["can"]
        .as_array()
        .into_iter()
        .flatten()
        .filter_map(|n| n.as_str().map(str::to_string))
        .collect();
    TalkCan::named(&names)
}

pub(super) fn context(app: &AppHandle, can: TalkCan) -> TalkContext {
    let projects = crate::talkplan::local_projects(app);
    let agents = crate::talkplan::offered_agents();
    let tabs = crate::talkplan::open_tabs(app, &projects);
    let todos = crate::talkplan::saved_todos(app, can);
    TalkContext {
        projects,
        agents,
        tabs,
        todos,
        can,
        ..TalkContext::default()
    }
}

/// What the phone had open when it asked, and the plan it is changing.
fn asked(v: &Value, ctx: &mut TalkContext) {
    ctx.focus = TalkFocus::deserialize(&v["focus"]).unwrap_or_default();
    ctx.current = TalkPlan::deserialize(&v["current"]).ok();
}

pub(super) fn plan(out: &SyncSender<String>, app: &AppHandle, v: &Value) {
    let (out, app, v) = (out.clone(), app.clone(), v.clone());
    std::thread::spawn(move || {
        let mut ctx = context(&app, can_of(&v));
        asked(&v, &mut ctx);
        let text = v["text"].as_str().unwrap_or_default();
        let reply = crate::talkplan::plan(&app, text, &ctx, "");
        let _ = out.try_send(stamped("talkPlan", reply, &v).to_string());
    });
}

pub(super) fn run(hub: &RemoteHub, app: &AppHandle, v: &Value) -> Value {
    let reply = if app.get_window("main").is_none() {
        json!({ "ok": false, "error": format!("Open the lpm app on your {MACHINE} to run a plan.") })
    } else {
        let ctx = context(app, TalkCan::ALL);
        match crate::talkplan::checked(&v["plan"], &ctx, chrono::Utc::now().timestamp_millis()) {
            Ok(plan) => {
                super::queue_run_action(hub, app, json!({ "talk": plan }));
                json!({ "ok": true })
            }
            Err(error) => json!({ "ok": false, "error": error }),
        }
    };
    stamped("talkRun", reply, v)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn an_older_phone_can_only_start_agents_now() {
        assert_eq!(can_of(&json!({ "text": "x" })), TalkCan::default());
        let all = can_of(&json!({
            "can": ["send", "steps", "when", "todo", "parts", "answer", "model", "day", "later"]
        }));
        assert_eq!(all, TalkCan::ALL);
    }

    #[test]
    fn a_reply_names_the_request_it_answers() {
        let r = stamped("talkRun", json!({ "ok": true }), &json!({ "reqId": "r1" }));
        assert_eq!(r, json!({ "t": "talkRun", "ok": true, "reqId": "r1" }));
        assert!(stamped("talkPlan", json!({}), &json!({}))
            .get("reqId")
            .is_none());
    }

    #[test]
    fn a_phone_says_what_it_has_open_and_what_it_changes() {
        let mut ctx = TalkContext::default();
        asked(
            &json!({ "focus": { "project": "saas-app", "tab": "k1" }, "current": { "kind": "todo", "label": "x" } }),
            &mut ctx,
        );
        assert_eq!(ctx.focus.project, "saas-app");
        assert_eq!(ctx.focus.tab, "k1");
        assert_eq!(ctx.current.map(|p| p.label), Some("x".to_string()));
        let mut bare = TalkContext::default();
        asked(&json!({ "text": "x" }), &mut bare);
        assert!(bare.current.is_none());
    }
}
