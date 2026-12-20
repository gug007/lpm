// How lpm reaches a running Chrome: over a pipe only lpm holds, or on Windows by
// its debugging port. Both answer the same DevTools commands.

use super::lpmtab::Tab;
use super::{byport, Visit};
use serde_json::{json, Value};
#[cfg(unix)]
use std::sync::Arc;
use std::time::Duration;

/// How long a command may take, which can load a page.
pub(super) const ANSWER_WAIT: Duration = Duration::from_secs(20);

#[derive(Clone)]
pub enum Reach {
    Port(u16),
    #[cfg(unix)]
    Pipe(Arc<super::pipe::Link>),
}

impl Reach {
    /// A command to the browser itself.
    pub fn call(&self, method: &str, params: Value, wait: Duration) -> Result<Value, String> {
        match self {
            Reach::Port(port) => byport::call(*port, method, params, wait),
            #[cfg(unix)]
            Reach::Pipe(link) => link.call(method, params, wait),
        }
    }

    /// The open pages' ids.
    pub fn pages(&self) -> Option<Vec<String>> {
        match self {
            Reach::Port(port) => byport::pages(*port),
            #[cfg(unix)]
            Reach::Pipe(link) => Some(
                super::devtools::targets(link)
                    .ok()?
                    .iter()
                    .filter(|info| info["type"] == "page")
                    .filter_map(|info| info["targetId"].as_str().map(str::to_owned))
                    .collect(),
            ),
        }
    }

    /// A new tab at `url`, by its id. `behind` the window's others, so lpm
    /// signing an agent in never brings Chrome in front of what the person is
    /// doing.
    pub fn open(&self, url: &str, behind: bool) -> Result<String, String> {
        self.call(
            "Target.createTarget",
            json!({ "url": url, "background": behind }),
            ANSWER_WAIT,
        )?["targetId"]
            .as_str()
            .map(str::to_owned)
            .ok_or_else(|| "the agent browser didn't open a tab".into())
    }

    /// Drive the tab `id`.
    pub fn tab(&self, id: &str, visit: Option<Visit>) -> Result<Box<dyn Tab>, String> {
        Ok(match self {
            Reach::Port(port) => Box::new(byport::PortTab::connect(*port, id, visit)?),
            #[cfg(unix)]
            Reach::Pipe(link) => {
                Box::new(super::pipetab::PipeTab::connect(link.clone(), id, visit)?)
            }
        })
    }
}
