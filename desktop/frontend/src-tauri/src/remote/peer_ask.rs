//! A paired Mac's sidebar answering an agent that runs here: the question read
//! off the terminal's screen the way a phone reads it (dialog.rs), and a choice
//! typed in only while the same report still waits and the screen still shows
//! that question (answer.rs). Answered in Rust, so a headless host answers too.
use super::RemoteHub;
use crate::rt::AppHandle;
use serde_json::{json, Value};
use tauri::Manager;

pub(crate) const READ_CMD: &str = "agent_ask_read";
pub(crate) const PICK_CMD: &str = "agent_ask_pick";
pub(crate) const TAB_CMD: &str = "agent_ask_tab";

pub(crate) fn is_cmd(cmd: &str) -> bool {
    matches!(cmd, READ_CMD | PICK_CMD | TAB_CMD)
}

/// `agent_ask_read`: `{ dialog, key, ts }` for the report waiting on the
/// terminal, `dialog` null when the screen shows no choice for it.
/// `takesText` says this computer takes a written answer, and `takesTabs` that
/// it takes `agent_ask_tab`.
/// `agent_ask_pick`: types the choice in, or `text` in its text box, and answers
/// null, or says in words how the question moved on before the answer reached it.
/// `agent_ask_tab`: goes to question `to` of a form, and answers the same.
pub(crate) fn serve(app: &AppHandle, cmd: &str, args: &Value) -> Result<Value, String> {
    let field = |k: &str| args.get(k).and_then(Value::as_str).unwrap_or_default();
    let (project, terminal) = (field("projectName"), field("terminalId"));
    if project.is_empty() || terminal.is_empty() {
        return Err("That question doesn't name a terminal.".into());
    }
    let hub = app
        .try_state::<RemoteHub>()
        .ok_or("This computer can't read its terminals' screens.")?;
    if cmd == READ_CMD {
        let mut reply = super::dialog::reply(
            &hub,
            app,
            &json!({ "project": project, "terminalId": terminal }),
        );
        if let Some(fields) = reply.as_object_mut() {
            for k in ["t", "project", "terminalId", "screen"] {
                fields.remove(k);
            }
            fields.insert("takesText".into(), json!(true));
            fields.insert("takesTabs".into(), json!(true));
        }
        return Ok(reply);
    }
    let ts = args.get("ts").and_then(Value::as_i64).unwrap_or(0);
    if cmd == TAB_CMD {
        let to = args
            .get("to")
            .and_then(|to| serde_json::from_value(to.clone()).ok())
            .ok_or("That doesn't name a question.")?;
        return super::one_answer::in_turn(terminal, || {
            super::answer::go_to_tab(
                &hub,
                app,
                project,
                terminal,
                (field("key"), ts),
                field("dialog"),
                to,
            )
        })
        .map(|moved_on| json!(moved_on));
    }
    super::one_answer::in_turn(terminal, || {
        super::answer::pick(
            &hub,
            app,
            project,
            terminal,
            (field("key"), ts),
            field("dialog"),
            field("option"),
            args.get("text").and_then(Value::as_str),
        )
    })
    .map(|moved_on| json!(moved_on))
}
