//! When somebody last used each terminal: typed, clicked or scrolled there, or
//! answered it from a phone. What a terminal sends by itself doesn't count —
//! that it took focus, where the pointer rests, what it answers a program's
//! questions about it — nor does a key lpm presses on its own (`pty::remote_press`).
use std::collections::HashMap;
use std::sync::{LazyLock, Mutex};

static LAST: LazyLock<Mutex<HashMap<String, i64>>> = LazyLock::new(Default::default);

pub fn note(pane: &str, input: &[u8], now: i64) {
    if !by_hand(input) {
        return;
    }
    let mut last = LAST.lock().unwrap();
    match last.get_mut(pane) {
        Some(at) => *at = now,
        None => {
            last.insert(pane.to_string(), now);
        }
    }
}

/// 0 for a terminal nobody has used.
pub fn last(pane: &str) -> i64 {
    LAST.lock().unwrap().get(pane).copied().unwrap_or(0)
}

pub fn forget(pane: &str) {
    LAST.lock().unwrap().remove(pane);
}

fn by_hand(input: &[u8]) -> bool {
    let Some(sent) = input.strip_prefix(b"\x1b") else {
        return !input.is_empty();
    };
    match sent {
        b"[I" | b"[O" => false,
        // The pointer moving with no button down (SGR mouse report).
        _ if sent.starts_with(b"[<35;") => false,
        // Answers to OSC, DCS and private device queries.
        _ if [&b"]"[..], b"P", b"[?", b"[>"]
            .iter()
            .any(|p| sent.starts_with(p)) =>
        {
            false
        }
        // Where the cursor is, and that the terminal is well.
        [b'[', b'0'..=b'9', .., b'R'] | b"[0n" => false,
        _ => true,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_what_a_person_does_counts() {
        for input in [
            &b"h"[..],
            b"\r",
            b"\x0f",
            b"\x1b",
            b"\x1b[A",
            b"\x1b[<0;12;5M",
            b"\x1b[<64;12;5M",
            b"\x1b[200~pasted\x1b[201~",
        ] {
            assert!(by_hand(input), "{input:?}");
        }
        for input in [
            &b""[..],
            b"\x1b[I",
            b"\x1b[O",
            b"\x1b[<35;12;5M",
            b"\x1b]11;rgb:1e1e/1e1e/1e1e\x07",
            b"\x1b[?62;22c",
            b"\x1b[>0;276;0c",
            b"\x1b[24;80R",
            b"\x1b[0n",
        ] {
            assert!(!by_hand(input), "{input:?}");
        }
    }

    #[test]
    fn each_terminal_has_its_own() {
        note("typing-a", b"x", 500);
        note("typing-a", b"\x1b[I", 900);
        assert_eq!(last("typing-a"), 500);
        assert_eq!(last("typing-b"), 0);
    }
}
