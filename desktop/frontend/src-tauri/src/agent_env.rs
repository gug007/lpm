//! The accounts a process lpm starts runs its agents on, whichever agent that
//! turns out to be: a check, an action or a command line can call any of them.
use crate::codex_choice::{self, CodexSpawn};
use crate::config::ClaudeEnv;
use std::process::Command;

pub(crate) struct AgentEnv {
    pub(crate) claude: ClaudeEnv,
    pub(crate) codex: CodexSpawn,
}

/// Leaves both agents to what the process inherits, as for one that runs on an
/// SSH project's host.
impl Default for AgentEnv {
    fn default() -> Self {
        AgentEnv {
            claude: ClaudeEnv::Inherit,
            codex: CodexSpawn::default(),
        }
    }
}

impl AgentEnv {
    /// `project`'s accounts, `claude` being the one already picked for it.
    /// `codex_session` is the Codex conversation the process carries on, if any.
    pub(crate) fn new(claude: ClaudeEnv, project: &str, codex_session: Option<&str>) -> Self {
        AgentEnv {
            claude,
            codex: codex_choice::spawn_for(project, codex_session),
        }
    }

    pub(crate) fn apply(&self, cmd: &mut Command) {
        self.claude.apply(cmd);
        self.codex.apply(cmd);
    }
}
