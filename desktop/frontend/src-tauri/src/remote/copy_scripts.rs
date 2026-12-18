//! The scripts a project's copies run, read and changed from a phone as the
//! desktop's Duplicate dialog does (copy_scripts.rs).
use crate::copy_scripts as scripts;
use crate::rt::AppHandle;
use serde_json::{json, Value};

pub(super) fn reply(app: &AppHandle, t: &str, v: &Value) -> Value {
    let field = |k: &str| v[k].as_str().unwrap_or_default().to_string();
    let project = field("project");
    let outcome = match t {
        "setCopyScripts" => {
            scripts::set_copy_scripts(project.clone(), field("setup"), field("cleanup"))
        }
        "allowCopyScripts" => scripts::allow_copy_scripts(
            app.clone(),
            project.clone(),
            field("setup"),
            field("cleanup"),
        ),
        _ => scripts::copy_scripts(project.clone()),
    };
    match outcome {
        Ok(scripts) => json!({ "t": t, "project": project, "ok": true, "scripts": scripts }),
        Err(error) => json!({ "t": t, "project": project, "ok": false, "error": error }),
    }
}
