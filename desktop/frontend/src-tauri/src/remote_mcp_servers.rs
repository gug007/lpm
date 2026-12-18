// MCP servers from outside the app: lpm Link's `mcpServers`, `mcpServer`,
// `mcpServerSave`, `mcpServerRemove` and `mcpServerEnabled` verbs, and the same
// Tauri commands from a paired computer. They call what the desktop's Skills
// tab calls, so an edit from either writes the agents' files exactly as a
// desktop edit would, and like it never sees a value written in them. Each
// answers from a worker thread, without the host's window, so a headless host
// has them too.
use crate::mcp_servers::{self as mcp, Agent, ServerInput};
use crate::rt::AppHandle;
use serde_json::{json, Value};
use std::collections::BTreeMap;
use std::sync::mpsc::SyncSender;

/// The phone may send the `mcpServer*` verbs and gets `mcpServersChanged`.
pub const FEATURE: &str = "mcpServers";

/// Broadcast when a project's servers (or, with project "", the global ones) changed.
pub const CHANGED_PUSH: &str = "mcpServersChanged";

fn field<T: serde::de::DeserializeOwned>(v: &Value, key: &str) -> Result<T, String> {
    serde_json::from_value(v.get(key).cloned().unwrap_or(Value::Null))
        .map_err(|_| format!("bad {key}"))
}

fn value<T: serde::Serialize>(name: &'static str, t: T) -> Result<(&'static str, Value), String> {
    serde_json::to_value(t)
        .map(|v| (name, v))
        .map_err(|e| e.to_string())
}

/// The answer to a verb, under the field the phone reads it from.
fn answer(app: &AppHandle, verb: &str, v: &Value) -> Result<(&'static str, Value), String> {
    let project = v.get("project").and_then(Value::as_str).unwrap_or_default();
    let key = || field::<String>(v, "key");
    match verb {
        "mcpServers" => value("servers", mcp::list(project)?),
        "mcpServer" => value("form", mcp::get(project, &key()?)?),
        "mcpServerSave" => {
            let server: ServerInput = field(v, "server")?;
            value("servers", mcp::save_server(app, project, &server)?)
        }
        "mcpServerRemove" => {
            let base: BTreeMap<String, String> = field::<Option<_>>(v, "base")?.unwrap_or_default();
            value("servers", mcp::remove_server(app, project, &key()?, &base)?)
        }
        "mcpServerEnabled" => {
            let agent: Option<Agent> = field(v, "agent")?;
            value(
                "servers",
                mcp::set_server_enabled(app, project, &key()?, field(v, "on")?, agent)?,
            )
        }
        _ => Err(format!("unknown MCP request {verb}")),
    }
}

pub fn handle(app: &AppHandle, out: &SyncSender<String>, t: &str, v: &Value) {
    let (app, out, verb, v) = (app.clone(), out.clone(), t.to_string(), v.clone());
    std::thread::spawn(move || {
        let mut reply = match answer(&app, &verb, &v) {
            Ok((name, value)) => json!({ "ok": true, name: value }),
            Err(e) => json!({ "ok": false, "error": e }),
        };
        reply["t"] = json!(verb);
        reply["project"] = json!(v.get("project").and_then(Value::as_str).unwrap_or_default());
        if let Some(req_id) = v.get("reqId").filter(|r| !r.is_null()) {
            reply["reqId"] = req_id.clone();
        }
        let _ = out.try_send(reply.to_string());
    });
}

/// The phone verb a paired computer's Tauri command is, if it's one of these.
pub fn peer_verb(cmd: &str) -> Option<&'static str> {
    Some(match cmd {
        "list_mcp_servers" => "mcpServers",
        "get_mcp_server" => "mcpServer",
        "save_mcp_server" => "mcpServerSave",
        "remove_mcp_server" => "mcpServerRemove",
        "set_mcp_server_enabled" => "mcpServerEnabled",
        _ => return None,
    })
}

/// A paired computer's call, answered as the Tauri command would.
pub fn peer_answer(app: &AppHandle, verb: &str, args: &Value) -> Result<Value, String> {
    answer(app, verb, args).map(|(_, value)| value)
}
