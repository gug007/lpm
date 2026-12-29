// Phone-side Claude accounts: what the project menu's "Claude Account" submenu
// needs, and setting a project's choice from it.
//
// `claudeAccounts` sends what the desktop's own submenu reads: every account
// with its sign-in, plan and confirmation, the earlier account it shares a
// login with (`sameAs`), where switching stands, and whether to ask before a
// project uses an organization's account (`askOrgAccount`). `readUsage` asks an
// account for a fresh usage reading, as a Usage card's "Read it now" does; the
// reading itself arrives as `limits-changed`.
// `setClaudeAccount` writes the choice through the desktop's command, after
// recording any account the person just confirmed as theirs alone, and any
// organization's one they allowed to take turns. Reading the
// pool opens every project file and each account's login, so both answer
// through the out-queue.
use crate::claude_account_pin::{set_claude_account_choice, AccountChoiceArg};
use crate::claude_pool::{claude_pool_state, set_claude_pool, PoolPatch};
use crate::config;
use crate::rt::AppHandle;
use serde_json::{json, Value};
use std::collections::HashMap;
use std::sync::mpsc::SyncSender;

/// In `features` when this Mac answers `readUsage`.
pub(crate) const READ_USAGE_FEATURE: &str = "readUsage";
/// In `features` when `setClaudeAccount` takes `allow`.
pub(crate) const ALLOW_FEATURE: &str = "allowClaudeAccount";

pub fn handle(app: &AppHandle, out: &SyncSender<String>, t: &str, v: &Value) {
    let app = app.clone();
    let out = out.clone();
    let verb = t.to_string();
    let v = v.clone();
    std::thread::spawn(move || {
        let reply = match verb.as_str() {
            "claudeAccounts" => accounts_reply(),
            "readUsage" => read_reply(app, &v),
            _ => set_reply(app, &v),
        };
        let _ = out.try_send(reply.to_string());
    });
}

/// The names given to this computer's Claude accounts, by id; the main login is
/// among them once it has one.
pub(crate) fn labels() -> HashMap<String, String> {
    labels_with(&crate::claude_pool_store::load().main_label)
}

/// The same for a caller that already read the main login's name.
pub(crate) fn labels_with(main: &str) -> HashMap<String, String> {
    let mut labels = added_labels();
    if !main.is_empty() {
        labels.insert(crate::claude_dirs::MAIN_LOGIN.to_string(), main.to_string());
    }
    labels
}

/// The same without the main login's.
pub(crate) fn added_labels() -> HashMap<String, String> {
    config::load_claude_accounts()
        .get("accounts")
        .and_then(Value::as_array)
        .map(|list| {
            list.iter()
                .filter_map(|a| {
                    let id = a.get("id")?.as_str()?;
                    let label = a.get("label")?.as_str()?;
                    Some((id.to_string(), label.to_string()))
                })
                .collect()
        })
        .unwrap_or_default()
}

fn read_reply(app: AppHandle, v: &Value) -> Value {
    let account = v
        .get("account")
        .and_then(Value::as_str)
        .unwrap_or("default")
        .to_string();
    match crate::claude_usage_read::claude_read_usage(app, account.clone()) {
        Ok(()) => json!({ "t": "readUsage", "ok": true, "account": account }),
        Err(error) => json!({ "t": "readUsage", "ok": false, "account": account, "error": error }),
    }
}

fn accounts_reply() -> Value {
    let state = claude_pool_state();
    let labels = labels();
    let same = crate::agent_limits_login::same_logins();
    let accounts: Vec<Value> = state
        .accounts
        .iter()
        .map(|a| {
            let mut o = serde_json::to_value(a).unwrap_or_else(|_| json!({ "id": a.id }));
            if let Some(label) = labels.get(&a.id) {
                o["label"] = json!(label);
            }
            if let Some(earlier) = same.get(&a.id) {
                o["sameAs"] = json!(earlier);
            }
            o
        })
        .collect();
    let pools: Vec<Value> = state
        .pools
        .iter()
        .map(|p| json!({ "project": p.project, "members": p.members, "current": p.current }))
        .collect();
    json!({
        "t": "claudeAccounts",
        "ok": true,
        "accounts": accounts,
        "askOrgAccount": crate::claude_account_pin::asks_before_org_account(),
        "switching": {
            "enabled": state.enabled,
            "active": state.active,
            "paused": state.paused,
            "allowed": state.allowed,
            "maxMembers": state.max_members,
            "pools": pools,
        },
    })
}

fn ids_of(v: &Value, key: &str) -> Vec<String> {
    v.get(key)
        .and_then(Value::as_array)
        .map(|ids| {
            ids.iter()
                .filter_map(Value::as_str)
                .map(str::to_string)
                .collect()
        })
        .unwrap_or_default()
}

/// What the person answered on the phone before the choice: `confirm` names
/// accounts that are theirs alone, `allow` those of them an organization owns.
/// An account is never allowed without being confirmed, and switching stays
/// as it is.
fn pool_answers(v: &Value, allowed: &[String]) -> Option<PoolPatch> {
    let confirm = ids_of(v, "confirm");
    if confirm.is_empty() {
        return None;
    }
    let added: Vec<String> = ids_of(v, "allow")
        .into_iter()
        .filter(|id| confirm.contains(id) && !allowed.contains(id))
        .collect();
    Some(PoolPatch {
        consent: Some(true),
        allowed: (!added.is_empty()).then(|| allowed.iter().cloned().chain(added).collect()),
        confirm: Some(confirm),
        ..Default::default()
    })
}

fn set_reply(app: AppHandle, v: &Value) -> Value {
    let project = v
        .get("project")
        .and_then(Value::as_str)
        .unwrap_or_default()
        .to_string();
    let answers = pool_answers(v, &crate::claude_pool_store::load().allowed);
    let r =
        serde_json::from_value::<AccountChoiceArg>(v.get("choice").cloned().unwrap_or_default())
            .map_err(|e| e.to_string())
            .and_then(|choice| {
                if let Some(patch) = answers {
                    set_claude_pool(patch)?;
                }
                set_claude_account_choice(app, project.clone(), choice)
            });
    match r {
        Ok(()) => json!({ "t": "setClaudeAccount", "project": project, "ok": true }),
        Err(e) => json!({ "t": "setClaudeAccount", "project": project, "ok": false, "error": e }),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn answers(v: Value) -> Option<(Vec<String>, Option<Vec<String>>)> {
        let patch = pool_answers(&v, &["old".to_string()])?;
        assert!(patch.enabled.is_none() && patch.main.is_none() && patch.consent == Some(true));
        Some((patch.confirm.unwrap(), patch.allowed))
    }

    #[test]
    fn an_older_phone_confirms_without_allowing() {
        assert!(answers(json!({ "choice": { "kind": "main" } })).is_none());
        assert_eq!(
            answers(json!({ "confirm": ["side"] })),
            Some((vec!["side".into()], None))
        );
    }

    #[test]
    fn allows_only_accounts_confirmed_with_it() {
        assert!(answers(json!({ "allow": ["work"] })).is_none());
        assert_eq!(
            answers(json!({ "confirm": ["work"], "allow": ["work", "old", "other"] })),
            Some((vec!["work".into()], Some(vec!["old".into(), "work".into()])))
        );
    }
}
