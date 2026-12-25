// A read-only run on the app's default agent. An automation that names OpenCode
// is refused as it's read; one left on the default is only known to be OpenCode
// when it runs, and must not get the full access OpenCode always runs with.
use super::*;

/// Whether the agent has no read-only mode to run in.
pub(super) fn always_full_access(agent: &str) -> bool {
    agent == "opencode"
}

pub(super) fn check_default(run: &RunTarget) -> Result<(), String> {
    check(run, default_ai_cli)
}

fn check(run: &RunTarget, default: impl FnOnce() -> String) -> Result<(), String> {
    let RunTarget::Prompt {
        agent,
        full_access: false,
        ..
    } = run
    else {
        return Ok(());
    };
    if agent.is_empty() && always_full_access(&default()) {
        return Err("The default agent is OpenCode, which always runs with full access, so this read-only automation can't run. Pick another agent for it, or give it full access.".into());
    }
    Ok(())
}

#[cfg(test)]
#[path = "access_tests.rs"]
mod tests;
