//! The context meter beside a conversation's composer: how full the session's
//! context window is after its newest reply, and what the session has cost
//! where Claude says.
use crate::agent_conversation::Reader;
use crate::agent_conversation_turn::Context;
use crate::agent_session_titles::AgentProvider;
use crate::claude_live_model::LiveUsage;
use crate::remote_answers::AgentSession;
use serde::Serialize;

/// Claude's window when its status line hasn't said: a model id ending in
/// `[1m]` runs the long one.
const CLAUDE_WINDOW: u64 = 200_000;
const CLAUDE_LONG_WINDOW: u64 = 1_000_000;

#[derive(Debug, Clone, PartialEq, Serialize)]
pub(crate) struct Usage {
    pub(crate) used: u64,
    pub(crate) window: u64,
    /// Percent of the window left.
    pub(crate) left: u8,
    /// Dollars the session has cost, as Claude Code counts them.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(crate) cost: Option<f64>,
}

/// How full a conversation's context window is: a status line can say so after
/// the transcript stopped growing.
pub(crate) fn of(reader: &Reader, session: &AgentSession) -> Option<Usage> {
    let context = reader.context()?;
    usage(&reader.transcript().provider, &session.session_id, context)
}

fn usage(provider: &AgentProvider, session_id: &str, context: Context) -> Option<Usage> {
    match provider {
        AgentProvider::Claude => {
            let live = crate::claude_live_model::reading(session_id).unwrap_or_default();
            Some(claude(context, live.usage, &live.model))
        }
        AgentProvider::Codex => {
            let window = context.window.filter(|w| *w > 0)?;
            Some(Usage {
                used: context.used,
                window,
                left: codex_left_of(context.used, window),
                cost: None,
            })
        }
    }
}

fn claude(context: Context, live: LiveUsage, model: &str) -> Usage {
    let guessed = if model.ends_with("[1m]") {
        CLAUDE_LONG_WINDOW
    } else {
        CLAUDE_WINDOW
    };
    let window = live.window.filter(|w| *w > 0).unwrap_or(guessed);
    let left = match live.left {
        Some(left) => left.round().clamp(0.0, 100.0) as u8,
        None => left_of(context.used, window),
    };
    Usage {
        used: context.used,
        window,
        left,
        cost: live.cost,
    }
}

/// How much of a context window is left, in whole percent: what a Claude status
/// line says it is.
fn left_of(used: u64, window: u64) -> u8 {
    if window == 0 {
        return 0;
    }
    let left = 100.0 - used as f64 * 100.0 / window as f64;
    left.clamp(0.0, 100.0).round() as u8
}

/// Codex keeps back what its own instructions take before counting, the way
/// its status line reads "Context 96% left".
const CODEX_BASELINE: u64 = 12_000;

fn codex_left_of(used: u64, window: u64) -> u8 {
    if window <= CODEX_BASELINE {
        return 0;
    }
    let room = window - CODEX_BASELINE;
    left_of(used.saturating_sub(CODEX_BASELINE).min(room), room)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn context(used: u64) -> Context {
        Context { used, window: None }
    }

    #[test]
    fn claude_counts_against_its_usual_window_until_the_status_line_says() {
        let usage = claude(context(60_000), LiveUsage::default(), "claude-fable-5-2");
        assert_eq!((usage.window, usage.left, usage.cost), (200_000, 70, None));
        let usage = claude(context(60_000), LiveUsage::default(), "claude-opus-5[1m]");
        assert_eq!((usage.window, usage.left), (1_000_000, 94));
    }

    #[test]
    fn claude_takes_the_status_line_word_for_it() {
        let live = LiveUsage {
            left: Some(41.6),
            window: Some(400_000),
            cost: Some(2.5),
            at: 1,
        };
        let usage = claude(context(60_000), live, "");
        assert_eq!(
            (usage.window, usage.left, usage.cost),
            (400_000, 42, Some(2.5))
        );
    }

    #[test]
    fn codex_needs_its_window() {
        assert_eq!(usage(&AgentProvider::Codex, "s", context(24_318)), None);
        let full = Context {
            used: 24_318,
            window: Some(258_400),
        };
        let usage = usage(&AgentProvider::Codex, "s", full).unwrap();
        assert_eq!((usage.window, usage.left), (258_400, 95));
    }

    #[test]
    fn context_left_reads_as_the_clis_do() {
        assert_eq!(left_of(60_000, 200_000), 70);
        assert_eq!(left_of(300_000, 200_000), 0);
        assert_eq!(codex_left_of(24_318, 258_400), 95);
        assert_eq!(codex_left_of(5_000, 258_400), 100);
    }
}
