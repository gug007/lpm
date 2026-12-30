//! `--agents-can-use` and `--only-by-name` of `lpm skills add` and `edit`: whether
//! agents may use a skill on their own.

use clap::Args;

#[derive(Args)]
pub struct AgentUse {
    #[arg(
        long,
        help = "Agents may use it on their own when a task fits its description"
    )]
    agents_can_use: bool,
    #[arg(
        long,
        conflicts_with = "agents_can_use",
        help = "It runs only when someone types its name, as new skills do"
    )]
    only_by_name: bool,
}

impl AgentUse {
    pub fn choice(&self) -> Option<bool> {
        match (self.agents_can_use, self.only_by_name) {
            (true, _) => Some(true),
            (_, true) => Some(false),
            _ => None,
        }
    }
}
