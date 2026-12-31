//! The agents of a project as `lpm status`, `lpm project` and `lpm wait --agent`
//! list them: who needs an answer first, each by its agent and its tab's name.

use crate::agentkind::AgentKind;
use crate::statussock::StatusEntry;
use crate::style::{status_text, Style};
use crate::util::{relative, short_duration};

/// How a Running turn that waits on background shells reads: it is idle until
/// one ends, the user prompts, or the user marks it finished in the app.
pub const PAUSED: &str = "Paused";

/// Attention order, as the app's (agentStatus.ts), and within one status the
/// order `lpm focus` picks by: the longest waiting, then the longest in error.
pub fn urgency(e: &StatusEntry) -> (u8, i64) {
    match e.value.as_str() {
        "Waiting" => (0, e.timestamp),
        "Error" => (1, e.timestamp),
        "Running" => (2, 0),
        "Done" => (3, 0),
        _ => (4, 0),
    }
}

/// The most urgent first; agents alike stay in the order the app gave them.
pub fn by_urgency(entries: &[StatusEntry]) -> Vec<&StatusEntry> {
    let mut sorted: Vec<&StatusEntry> = entries.iter().collect();
    sorted.sort_by_key(|e| urgency(e));
    sorted
}

/// `1 waiting, 1 error, 3 running, 2 done`. None when no agent has one of those.
pub fn counts<'a>(
    s: &Style,
    entries: impl Iterator<Item = &'a StatusEntry> + Clone,
) -> Option<String> {
    let said: Vec<String> = ["Waiting", "Error", "Running", PAUSED, "Done"]
        .into_iter()
        .filter_map(|value| {
            let count = entries.clone().filter(|e| shown_value(e) == value).count();
            let text = format!("{count} {}", value.to_lowercase());
            (count > 0).then(|| match value {
                "Waiting" => s.yellow(&text),
                "Error" => s.red(&text),
                _ => text,
            })
        })
        .collect();
    (!said.is_empty()).then(|| said.join(", "))
}

fn shown_value(e: &StatusEntry) -> &str {
    if e.paused() {
        PAUSED
    } else {
        &e.value
    }
}

/// How long an agent has worked on its turn or waited, or how long ago it
/// finished and what that took.
pub fn when(e: &StatusEntry, now: i64) -> String {
    let lasting = |since: i64| match since {
        ..=0 => "unknown".to_string(),
        since => format!("for {}", short_duration(now - since)),
    };
    if e.paused() {
        return lasting(e.paused_at);
    }
    match e.value.as_str() {
        "Running" if e.turn_start > 0 => lasting(e.turn_start),
        "Running" | "Waiting" => lasting(e.timestamp),
        "Done" if e.turn_start > 0 && e.ended_at >= e.turn_start => format!(
            "{}, took {}",
            relative(e.timestamp, now),
            short_duration(e.ended_at - e.turn_start)
        ),
        _ => relative(e.timestamp, now),
    }
}

/// The agent and its tab's name. None for a status whose key says it best: one
/// set with `lpm set-status`, or an agent whose tab's name isn't known.
fn named(e: &StatusEntry) -> Option<(AgentKind, &str)> {
    let agent = AgentKind::of_key(&e.key)?;
    Some((agent, e.tab.as_deref().filter(|tab| !tab.is_empty())?))
}

fn width(text: &str) -> usize {
    text.chars().count()
}

fn padded(text: &str, to: usize) -> String {
    format!("{text:<to$}")
}

/// Column widths that fit every row listed together.
#[derive(Default)]
pub struct Columns {
    value: usize,
    agent: usize,
    name: usize,
    pane: usize,
}

impl Columns {
    pub fn of<'a>(entries: impl Iterator<Item = &'a StatusEntry> + Clone) -> Self {
        let widest =
            |cell: &dyn Fn(&StatusEntry) -> usize| entries.clone().map(cell).max().unwrap_or(0);
        let agent = widest(&|e| named(e).map_or(0, |(agent, _)| width(agent.name())));
        Columns {
            value: widest(&|e| width(shown_value(e))),
            agent,
            name: widest(&|e| match named(e) {
                Some((_, tab)) => agent + 2 + width(tab),
                None => width(&e.key),
            }),
            pane: widest(&|e| match e.pane_id.as_str() {
                "" => 0,
                pane => width(pane) + 2,
            }),
        }
    }

    /// One agent's row, and what its turn waits on under it. `color` paints the
    /// status.
    pub fn row(
        &self,
        s: &Style,
        e: &StatusEntry,
        now: i64,
        color: impl Fn(&str, &str) -> String,
    ) -> String {
        let value = shown_value(e);
        let mut row = format!("  {}  ", color(value, &padded(value, self.value)));
        match named(e) {
            Some((agent, tab)) => {
                let tab = padded(tab, self.name - self.agent - 2);
                row.push_str(&format!(
                    "{}  {tab}",
                    s.bold(&padded(agent.name(), self.agent))
                ));
            }
            None => row.push_str(&s.bold(&padded(&e.key, self.name))),
        }
        if self.pane > 0 {
            let pane = match e.pane_id.as_str() {
                "" => String::new(),
                pane => format!("[{pane}]"),
            };
            row.push_str(&format!("  {}", s.dim(&padded(&pane, self.pane))));
        }
        row.push_str(&format!("  {}\n", s.dim(&when(e, now))));
        if let Some(waiting_on) = e.waiting_on() {
            row.push_str(&format!("    {}\n", s.dim(&waiting_on)));
        }
        row
    }
}

/// What `lpm wait --agent` lists once the agents settled: a line per agent, and
/// how to answer the ones that ask.
pub fn settled(s: &Style, entries: &[StatusEntry]) -> (Option<String>, String) {
    let sorted = by_urgency(entries);
    let cells: Vec<(&str, &str, &str, &StatusEntry)> = sorted
        .iter()
        .map(|e| {
            let agent = AgentKind::of_key(&e.key).map_or("", AgentKind::long_name);
            let name = named(e).map_or(e.key.as_str(), |(_, tab)| tab);
            (shown_value(e), name, agent, *e)
        })
        .collect();
    let widest = |cell: &dyn Fn(&(&str, &str, &str, &StatusEntry)) -> usize| {
        cells.iter().map(cell).max().unwrap_or(0)
    };
    let (value_w, name_w, agent_w) = (
        widest(&|c| width(c.0)),
        widest(&|c| width(c.1)),
        widest(&|c| width(c.2)),
    );
    let mut rows = String::new();
    for (value, name, agent, e) in &cells {
        let line = format!(
            "  {}  {}  {}  {}",
            status_text(s, value, &padded(value, value_w)),
            s.bold(&padded(name, name_w)),
            padded(agent, agent_w),
            s.dim(&e.pane_id)
        );
        rows.push_str(&format!("{}\n", line.trim_end()));
    }

    let asking: Vec<&str> = sorted
        .iter()
        .filter(|e| e.value == "Waiting")
        .map(|e| e.pane_id.as_str())
        .collect();
    let asks = match asking.len() {
        0 => return (None, rows),
        1 => "1 asks you something".to_string(),
        n => format!("{n} ask you something"),
    };
    let focus: Vec<String> = asking
        .iter()
        .filter(|pane| !pane.is_empty())
        .map(|pane| format!("lpm focus {pane}"))
        .collect();
    if !focus.is_empty() {
        let them = if asking.len() == 1 { "it" } else { "them" };
        rows.push_str(&format!("Answer {them}: {}\n", focus.join(", then ")));
    }
    (Some(asks), rows)
}

#[cfg(test)]
#[path = "agent_rows_tests.rs"]
mod tests;
