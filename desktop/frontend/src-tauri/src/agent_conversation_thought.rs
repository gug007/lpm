//! What the agent thought before it acted: Claude's thinking and Codex's
//! reasoning, as a quiet step reading "Thought for 31s" that holds the words
//! when the transcript keeps them. Thoughts back to back are one.
use crate::agent_conversation::{capped, Body, Item, ToolCall, What, TEXT_CHARS};

/// A thought that kept no words and took less than this is the pause between
/// two steps: a line for it would only crowd them.
const QUIET_MS: u64 = 5_000;

/// Whether it's in `items`, on a line of its own or the one before it.
pub(crate) fn push(
    items: &mut Vec<Item>,
    id: String,
    at: Option<i64>,
    took_ms: u64,
    text: &str,
) -> bool {
    let text = text.trim();
    if let Some(Item {
        body: Body::Tool(call),
        ..
    }) = items.last_mut()
    {
        if call.what == What::Think {
            call.took_ms += took_ms;
            call.verb = verb(call.took_ms);
            if !text.is_empty() {
                let joined = if call.thinking.is_empty() {
                    text.to_string()
                } else {
                    format!("{}\n\n{text}", call.thinking)
                };
                call.thinking = capped(&joined, TEXT_CHARS);
            }
            return true;
        }
    }
    if text.is_empty() && took_ms < QUIET_MS {
        return false;
    }
    let mut call = ToolCall::new(What::Think, &verb(took_ms), "");
    call.took_ms = took_ms;
    call.thinking = capped(text, TEXT_CHARS);
    items.push(Item {
        id,
        at,
        body: Body::Tool(call),
    });
    true
}

/// From the end of one record to the end of the next, in ms; none when either
/// doesn't say.
pub(crate) fn between(from: Option<i64>, to: Option<i64>) -> u64 {
    match (from, to) {
        (Some(from), Some(to)) if to > from => (to - from) as u64,
        _ => 0,
    }
}

/// `ms` to the nearest second.
pub(crate) fn secs(ms: u64) -> u64 {
    (ms + 500) / 1000
}

fn verb(ms: u64) -> String {
    let secs = secs(ms);
    if secs == 0 {
        return "Thought".into();
    }
    format!("Thought for {}", duration(secs))
}

/// "45s", "4m 5s", "2h 5m": the app's formatDuration.
fn duration(secs: u64) -> String {
    if secs < 60 {
        return format!("{secs}s");
    }
    let mins = secs / 60;
    if mins < 60 {
        return match secs % 60 {
            0 => format!("{mins}m"),
            rest => format!("{mins}m {rest}s"),
        };
    }
    match mins % 60 {
        0 => format!("{}h", mins / 60),
        rest => format!("{}h {rest}m", mins / 60),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn thought(items: &[Item], at: usize) -> &ToolCall {
        match &items[at].body {
            Body::Tool(call) if call.what == What::Think => call,
            _ => panic!("not a thought"),
        }
    }

    #[test]
    fn a_thought_reads_how_long_it_took_and_keeps_its_words() {
        let mut items = Vec::new();
        push(
            &mut items,
            "a".into(),
            Some(0),
            31_200,
            "  Check the retries first.  ",
        );
        assert_eq!(thought(&items, 0).verb, "Thought for 31s");
        assert_eq!(thought(&items, 0).thinking, "Check the retries first.");
        push(&mut items, "b".into(), Some(0), 95_000, "Then the queue.");
        assert_eq!(items.len(), 1);
        assert_eq!(thought(&items, 0).verb, "Thought for 2m 6s");
        assert_eq!(
            thought(&items, 0).thinking,
            "Check the retries first.\n\nThen the queue."
        );
    }

    #[test]
    fn a_short_thought_with_no_words_is_left_out() {
        let mut items = Vec::new();
        assert!(!push(&mut items, "a".into(), None, 2_000, ""));
        assert!(items.is_empty());
        push(&mut items, "b".into(), None, 12_000, "");
        assert_eq!(thought(&items, 0).verb, "Thought for 12s");
        assert!(thought(&items, 0).thinking.is_empty());
        assert_eq!(duration(7_500), "2h 5m");
        assert_eq!(between(Some(10), Some(4)), 0);
    }
}
