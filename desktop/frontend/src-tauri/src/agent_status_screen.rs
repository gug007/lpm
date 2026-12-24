//! Claude Code's `/status`, read off its terminal screen: tabs, a blank row,
//! then "Label:   value" rows in groups, with values too long for the width
//! wrapped under themselves. A short terminal shows part of it, with ↑/↓ at the
//! edge, and the "Esc to close" line only at the end. The twin of
//! src/conversation/statusScreen.ts, which the desktop reads from its own xterm:
//! keep the two in step.
use regex::Regex;
use serde::Serialize;
use std::sync::LazyLock;

#[derive(Debug, Clone, PartialEq, Serialize)]
pub(crate) struct StatusRow {
    /// Empty for a line with no label, such as a warning.
    pub label: String,
    pub value: String,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
pub(crate) struct StatusGroup {
    #[serde(skip_serializing_if = "Option::is_none")]
    pub title: Option<String>,
    pub rows: Vec<StatusRow>,
}

/// What the screen shows of the panel.
#[derive(Debug, PartialEq)]
pub(crate) struct StatusWindow {
    pub body: Vec<String>,
    /// The panel's last line is on screen.
    pub end: bool,
}

static TABS: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r"^\s*(?:Settings\s+)?Status\s{2,}Config\s{2,}Usage\b").unwrap());
static CLOSE: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"(?i)Esc to close\s*$").unwrap());
static SCROLLS: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"\s+[↑↓]\s*$").unwrap());
static LABELED: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r"^ {2}(\S[^:]*?):( {2,})(\S.*)$").unwrap());

pub(crate) fn window(rows: &[String]) -> Option<StatusWindow> {
    let at = rows.iter().rposition(|row| TABS.is_match(row))?;
    let below = rows.get(at + 2..).unwrap_or_default();
    let close = below.iter().position(|row| CLOSE.is_match(row));
    let body = below[..close.unwrap_or(below.len())]
        .iter()
        .map(|row| SCROLLS.replace(row, "").trim_end().to_string())
        .collect();
    Some(StatusWindow {
        body,
        end: close.is_some(),
    })
}

/// Whether the window shows the Status tab's rows yet.
pub(crate) fn shows_status(window: &StatusWindow) -> bool {
    window.body.iter().any(|row| LABELED.is_match(row))
}

/// Whether it shows what Claude found wrong with its own setup.
pub(crate) fn shows_diagnostics(window: &StatusWindow) -> bool {
    window
        .body
        .iter()
        .any(|row| row.trim_start().starts_with("System diagnostics"))
}

/// What `next` shows below `last`, the window before it scrolled.
pub(crate) fn scrolled_in(last: &[String], next: &[String]) -> Vec<String> {
    for k in (1..=last.len().min(next.len())).rev() {
        if last[last.len() - k..] == next[..k] {
            return next[k..].to_vec();
        }
    }
    next.to_vec()
}

/// The panel's rows in groups, wrapped values joined again. `cols` is the
/// terminal's width: a word too long for the room is cut at its edge.
pub(crate) fn groups(rows: &[String], cols: usize) -> Vec<StatusGroup> {
    let edge = cols.saturating_sub(2);
    let mut groups: Vec<StatusGroup> = Vec::new();
    let mut open = false;
    // The row a wrapped value would go on from, and how far in it starts.
    let mut last: Option<(String, usize)> = None;
    for row in rows {
        let piece = row.trim();
        if piece.is_empty() {
            open = false;
            last = None;
            continue;
        }
        let indent = row.len() - row.trim_start().len();
        if let Some((above, start)) = last.as_mut() {
            if indent > *start {
                let into = groups.last_mut().and_then(|g| g.rows.last_mut());
                if let Some(into) = into {
                    if !cut(above, piece, edge, edge.saturating_sub(indent)) {
                        into.value.push(' ');
                    }
                    into.value.push_str(piece);
                }
                *above = row.clone();
                continue;
            }
        }
        if !open {
            groups.push(StatusGroup {
                title: None,
                rows: Vec::new(),
            });
            open = true;
        }
        let into = match LABELED.captures(row) {
            Some(c) => StatusRow {
                label: c[1].to_string(),
                value: c[3].to_string(),
            },
            None => StatusRow {
                label: String::new(),
                value: piece.to_string(),
            },
        };
        if let Some(group) = groups.last_mut() {
            group.rows.push(into);
        }
        last = Some((row.clone(), indent));
    }
    for group in &mut groups {
        if group.rows.len() > 1 && group.rows[0].label.is_empty() {
            group.title = Some(group.rows.remove(0).value);
        }
    }
    groups
}

/// Words that fit go down whole; only one longer than the room is cut, at the edge.
fn cut(above: &str, piece: &str, edge: usize, room: usize) -> bool {
    if above.chars().count() < edge {
        return false;
    }
    let end = above.split_whitespace().last().unwrap_or_default();
    let start = piece.split_whitespace().next().unwrap_or_default();
    end.chars().count() + start.chars().count() > room
}

#[cfg(test)]
#[path = "agent_status_screen_tests.rs"]
mod tests;
