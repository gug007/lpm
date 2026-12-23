//! The service editor's secrets on the phone: where a variable's reference
//! points and whether it's there, keeping a value in this computer's keychain,
//! and what 1Password has to pick from. A secret only ever travels towards the
//! computer that keeps it; none is sent back.
use crate::envsecret;
use serde_json::{json, Value};
use std::sync::mpsc::SyncSender;

/// The phone may send `envSecrets`, `envSecretSave`, `onePasswordItems` and
/// `onePasswordFields`.
pub const FEATURE: &str = "envSecrets";

pub(super) fn handle(out: &SyncSender<String>, t: &str, v: &Value) {
    let (out, t, v) = (out.clone(), t.to_string(), v.clone());
    std::thread::spawn(move || {
        let _ = out.try_send(reply(&t, &v).to_string());
    });
}

fn reply(t: &str, v: &Value) -> Value {
    let text = |key: &str| v[key].as_str().unwrap_or_default().to_string();
    let project = text("project");
    let answer = match t {
        "envSecrets" => {
            let values = super::review::strings(&v["values"]);
            let ask = v["ask"].as_bool().unwrap_or(false);
            Ok(json!({
                "stores": envsecret::env_secret_stores(project.clone()),
                "states": envsecret::env_secret_states(project.clone(), values, ask),
            }))
        }
        "envSecretSave" => {
            let reference = text("reference");
            envsecret::save_env_secret(project.clone(), reference.clone(), text("secret"))
                .map(|_| json!({ "reference": reference }))
        }
        "onePasswordItems" => {
            envsecret::one_password_items(project.clone()).map(|items| json!({ "items": items }))
        }
        _ => envsecret::one_password_fields(project.clone(), text("item"), text("vault"))
            .map(|fields| json!({ "item": text("item"), "fields": fields })),
    };
    let mut reply = json!({
        "t": t, "project": project, "reqId": v["reqId"], "ok": answer.is_ok(),
    });
    match answer {
        Ok(found) => reply
            .as_object_mut()
            .expect("an object")
            .extend(found.as_object().cloned().unwrap_or_default()),
        Err(e) => reply["error"] = json!(e),
    }
    reply
}

#[cfg(test)]
#[path = "env_secrets_tests.rs"]
mod tests;
