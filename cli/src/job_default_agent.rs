//! What an automation that names no agent runs with: the app's default agent
//! (`aiCli` in settings.json), whichever that is when it runs.
use crate::config::Ctx;
use serde_norway::{Mapping, Value};

/// OpenCode has no read-only mode, so the app won't start a read-only run with
/// it. Which agent the default is can change, so this warns and still saves.
pub fn read_only_warning(ctx: &Ctx, body: &Mapping) -> Option<String> {
    let run = body.get("run")?.as_mapping()?;
    let text = |key: &str| {
        run.get(key)
            .and_then(Value::as_str)
            .unwrap_or_default()
            .trim()
    };
    let left_out =
        !text("prompt").is_empty() && text("action").is_empty() && text("agent").is_empty();
    if !left_out || !text("access").eq_ignore_ascii_case("read") || default_agent(ctx) != "opencode"
    {
        return None;
    }
    Some("the default agent here is opencode, which always runs with full access, so this read-only automation won't run; pass --agent to pick another".into())
}

fn default_agent(ctx: &Ctx) -> String {
    let settings = ctx.settings();
    settings["aiCli"].as_str().unwrap_or_default().to_string()
}

#[cfg(test)]
#[path = "job_default_agent_tests.rs"]
mod tests;
