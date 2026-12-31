// Agents this computer doesn't have, and the command their maker gives for
// installing each here. The computer that would run it answers, so a connected
// one gets the command for its own platform.
use crate::{jobs, sys};
use serde::Serialize;
use serde_json::{json, Value};

#[derive(Serialize, Clone, Debug, PartialEq)]
pub struct MissingAgent {
    pub agent: &'static str,
    /// None when it takes npm, which isn't here either.
    pub install: Option<&'static str>,
}

/// The agents a terminal here wouldn't find. Empty until the user's shell has said
/// what its PATH is, since one could be in a folder only that knows.
pub fn missing() -> Vec<MissingAgent> {
    if !sys::login_path_known() {
        return Vec::new();
    }
    jobs::KNOWN_AGENTS
        .into_iter()
        .filter(|agent| !sys::which(agent) && !(*agent == "claude" && has_aliased_claude()))
        .map(|agent| MissingAgent {
            agent,
            install: command(agent, cfg!(windows), sys::which("npm")),
        })
        .collect()
}

/// Says in a phone's `agentOptions` which agents starting could only fail for.
pub fn mark(agents: &mut Value, missing: &[MissingAgent]) {
    for agent in agents.as_array_mut().into_iter().flatten() {
        if let Some(gone) = missing.iter().find(|m| agent["id"] == m.agent) {
            agent["missing"] = json!({ "install": gone.install });
        }
    }
}

/// Claude Code's older installer puts it here and adds an alias, not a PATH entry.
fn has_aliased_claude() -> bool {
    dirs::home_dir().is_some_and(|home| home.join(".claude/local/claude").is_file())
}

fn command(agent: &str, windows: bool, npm: bool) -> Option<&'static str> {
    match (agent, windows) {
        ("claude", false) => Some("curl -fsSL https://claude.ai/install.sh | bash"),
        ("claude", true) => {
            Some("powershell -ExecutionPolicy ByPass -c \"irm https://claude.ai/install.ps1 | iex\"")
        }
        ("codex", false) => Some("curl -fsSL https://chatgpt.com/codex/install.sh | sh"),
        ("codex", true) => Some(
            "powershell -ExecutionPolicy ByPass -c \"irm https://chatgpt.com/codex/install.ps1 | iex\"",
        ),
        ("opencode", false) => Some("curl -fsSL https://opencode.ai/install | bash"),
        ("opencode", true) if npm => Some("npm install -g opencode-ai"),
        ("gemini", _) if npm => Some("npm install -g @google/gemini-cli"),
        _ => None,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn every_agent_can_be_installed_where_npm_is() {
        for agent in jobs::KNOWN_AGENTS {
            for windows in [false, true] {
                assert!(command(agent, windows, true).is_some(), "{agent}");
            }
        }
    }

    #[test]
    fn a_phone_hears_which_agents_are_missing() {
        let mut agents = json!([{ "id": "claude" }, { "id": "codex" }, { "id": "gemini" }]);
        let gone = |agent, install| MissingAgent { agent, install };
        mark(
            &mut agents,
            &[gone("codex", Some("get codex")), gone("gemini", None)],
        );
        assert!(agents[0].get("missing").is_none());
        assert_eq!(agents[1]["missing"], json!({ "install": "get codex" }));
        assert_eq!(agents[2]["missing"], json!({ "install": null }));
    }

    #[test]
    fn only_what_needs_npm_waits_for_it() {
        let without = |windows| {
            jobs::KNOWN_AGENTS
                .into_iter()
                .filter(|agent| command(agent, windows, false).is_none())
                .collect::<Vec<_>>()
        };
        assert_eq!(without(false), ["gemini"]);
        assert_eq!(without(true), ["gemini", "opencode"]);
    }
}
