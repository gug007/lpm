// Keep fixing until green armed before anything has failed, for a card shipped
// from the Board: it watches the push's checks at round 0, and the first
// failure opens the picked agent's tab on this computer, as a phone's Fix with …
// would. From there it's the same loop.
use super::runs::Run;
use super::{begin, failing_prompt, on_its_branch, phase, stop, terminal_ids, Step};
use crate::ci_fix_loop_rules::{first_prompt, FixLoop, Phase};
use crate::rt::AppHandle;
use serde_json::{json, Value};

/// Arms the loop on the commit `project` last pushed. `launch` is how the fix
/// tab opens: `{ "action": "<name>" }`, or `{ "agent": { "agent", "model"?,
/// "effort"? } }` for an agent the project has no button for.
#[tauri::command(async)]
pub fn arm_ci_fix_loop(
    app: AppHandle,
    project_name: String,
    agent: String,
    launch: Value,
) -> Result<FixLoop, String> {
    if tab_request(&project_name, &launch, "").is_none() {
        return Err("No agent to fix with.".into());
    }
    begin(&app, &project_name, &agent, Some(launch))
}

/// What the window is asked to open, in the words of a phone's run action.
fn tab_request(project: &str, launch: &Value, prompt: &str) -> Option<Value> {
    if let Some(action) = launch["action"].as_str().filter(|a| !a.is_empty()) {
        return Some(json!({
            "project": project,
            "action": action,
            "inputValues": {},
            "confirmed": true,
            "prompt": prompt,
        }));
    }
    let mut agent = launch["agent"].as_object()?.clone();
    if agent.get("agent")?.as_str()?.is_empty() {
        return None;
    }
    agent.insert("prompt".into(), json!(prompt));
    Some(json!({ "project": project, "action": null, "agent": agent }))
}

/// The first failure: opens the fix tab with it, and waits for that tab.
pub(super) fn open_tab(app: &AppHandle, run: &Run, commit_prompt: Option<String>) -> Step {
    let agent = &run.view.agent;
    if !on_its_branch(run) {
        return stop(format!(
            "A check failed, but this checkout has left {}, so {agent} wasn't started.",
            run.view.branch
        ));
    }
    let prompt = match failing_prompt(run, commit_prompt) {
        Ok(Some(prompt)) => prompt,
        Ok(None) => return Step::Stay(0),
        Err(()) => return Step::End(Phase::Cancelled, None),
    };
    let launch = run.launch.as_ref().unwrap_or(&Value::Null);
    let Some(request) = tab_request(&run.view.project, launch, &first_prompt(&prompt)) else {
        return stop(format!("The {agent} tab didn't open."));
    };
    let mut next = phase(run, Phase::Starting);
    next.view.round = 1;
    next.known = terminal_ids(app, &run.view.project);
    next.failed = run.watched.clone();
    crate::remote::request_run_action(app, request);
    Step::Next(Box::new(next))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_button_runs_as_a_phone_would_run_it_with_the_failure_as_its_prompt() {
        assert_eq!(
            tab_request("api", &json!({ "action": "claude" }), "Fix it"),
            Some(json!({
                "project": "api",
                "action": "claude",
                "inputValues": {},
                "confirmed": true,
                "prompt": "Fix it",
            }))
        );
    }

    #[test]
    fn an_agent_without_a_button_opens_on_its_picked_model() {
        let launch = json!({ "agent": { "agent": "codex", "model": "gpt-6", "effort": "high" } });
        assert_eq!(
            tab_request("api", &launch, "Fix it"),
            Some(json!({
                "project": "api",
                "action": null,
                "agent": { "agent": "codex", "model": "gpt-6", "effort": "high", "prompt": "Fix it" },
            }))
        );
    }

    #[test]
    fn nothing_to_open_is_no_request() {
        for launch in [
            json!(null),
            json!({}),
            json!({ "action": "" }),
            json!({ "agent": { "model": "opus" } }),
        ] {
            assert_eq!(tab_request("api", &launch, "x"), None);
        }
    }
}
