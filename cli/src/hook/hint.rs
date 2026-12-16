//! What the app has to tell an agent that starts, such as that the project's
//! heavy work is shared between computers. The app decides whether there is
//! anything to say (its `agent_hint`), and this prints it for the agent to read.
use super::transport::{deliver, is_socket};
use super::{codex, str_field, HookEnv};
use crate::statussock::quote_arg;
use serde_json::Value;

/// How the app's word starts: nothing else its socket answers is passed on.
const START: &str = "lpm:";

pub(super) fn at_start(agent: &str, event: &str, payload: &[u8], env: &HookEnv) -> Option<String> {
    let payload = serde_json::from_slice(payload).unwrap_or(Value::Null);
    if !is_wanted(agent, event, &payload, env) {
        return None;
    }
    let socket = env.socket.as_deref().filter(|path| is_socket(path))?;
    let ask = format!("agent_hint {}", quote_arg(&env.project));
    said(&deliver(socket, &[ask]))
}

/// A session that is resumed was told when it started, and a thread under
/// another has its root to say it.
fn is_wanted(agent: &str, event: &str, payload: &Value, env: &HookEnv) -> bool {
    let root = match agent {
        "claude" => !env.under_cursor,
        "codex" => codex::is_root(payload, env),
        _ => false,
    };
    root && event == "SessionStart"
        && str_field(payload, "source") != Some("resume")
        && !env.project.is_empty()
        && !env.pane.is_empty()
}

fn said(reply: &str) -> Option<String> {
    let line = reply.lines().find(|line| line.starts_with(START))?;
    Some(line.to_string())
}

#[cfg(test)]
mod tests {
    use super::super::tests::env;
    use super::*;
    use serde_json::json;

    #[test]
    fn only_the_start_of_a_session_of_its_own_asks() {
        let start = json!({ "source": "startup" });
        assert!(is_wanted("claude", "SessionStart", &start, &env()));
        assert!(is_wanted("codex", "SessionStart", &start, &env()));
        assert!(!is_wanted("claude", "Stop", &start, &env()));
        assert!(!is_wanted("gemini", "SessionStart", &start, &env()));
        let resumed = json!({ "source": "resume" });
        assert!(!is_wanted("claude", "SessionStart", &resumed, &env()));
        let child = json!({ "source": "startup", "agent_id": "a" });
        assert!(!is_wanted("codex", "SessionStart", &child, &env()));
        let cursor = HookEnv {
            under_cursor: true,
            ..env()
        };
        assert!(!is_wanted("claude", "SessionStart", &start, &cursor));
    }

    #[test]
    fn only_lpms_own_word_is_passed_on() {
        assert_eq!(said("lpm: share it\n").as_deref(), Some("lpm: share it"));
        assert!(said("ERROR: unknown command\n").is_none());
        assert!(said("").is_none());
    }
}
