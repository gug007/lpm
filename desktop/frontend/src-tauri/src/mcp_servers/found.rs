// What a scan of the agents' files found: each definition where it is, whether
// it runs in this project, and the files that couldn't be read.
use super::def::{fingerprint, Agent, Def, Scope};
use serde_json::Value;
use std::path::PathBuf;

pub struct Found {
    pub name: String,
    pub agent: Agent,
    pub scope: Scope,
    /// The Claude Code login a user or local definition belongs to, else "".
    pub account: String,
    pub path: PathBuf,
    /// The definition as the file holds it (Codex's converted to JSON).
    pub raw: Value,
    pub def: Result<Def, String>,
    /// Runs in this project; with no project open, runs at all.
    pub on: bool,
    /// Its switch is for this project alone, not every project.
    pub per_project: bool,
    /// A `.mcp.json` server Claude Code hasn't been allowed to start here.
    pub pending: bool,
    /// It was refused there, rather than not answered yet.
    pub rejected: bool,
    /// Codex: this project's own settings say whether it runs here.
    pub override_path: Option<PathBuf>,
    pub problem: Option<String>,
}

impl Found {
    /// Stable across reads, and free of paths, so it travels to a paired
    /// computer and back unchanged.
    pub fn id(&self) -> String {
        source_id(self.agent, self.scope, &self.account)
    }

    pub fn fingerprint(&self) -> String {
        fingerprint(&self.raw)
    }

    /// The switch can change it: in this project, or everywhere for Codex,
    /// which has no switch of its own per project.
    pub fn switchable(&self) -> bool {
        self.per_project || self.agent == Agent::Codex
    }
}

pub fn source_id(agent: Agent, scope: Scope, account: &str) -> String {
    format!("{}:{}:{account}", agent.id(), scope.id())
}

#[derive(Default)]
pub struct Scan {
    pub found: Vec<Found>,
    /// A sentence per file that couldn't be read, naming it.
    pub errors: Vec<String>,
    /// Claude Code has been told to trust the project folder (any account).
    pub claude_trusted: bool,
    /// Codex trusts the project folder, so it reads `.codex/config.toml` there.
    pub codex_trusted: bool,
}

impl Scan {
    pub fn named<'a>(&'a self, name: &'a str) -> impl Iterator<Item = &'a Found> + 'a {
        self.found.iter().filter(move |f| f.name == name)
    }
}
