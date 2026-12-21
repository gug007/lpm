// How the terminals that are gone ended. A program that can't start, or an ssh with
// no way to its host, is over within milliseconds: before the pane of its new tab
// listens for its output and its exit. The pane asks for both here instead.
use serde::Serialize;
use std::collections::VecDeque;
use std::sync::{LazyLock, Mutex};

/// How many ended terminals are remembered.
const KEPT: usize = 64;
/// How much of one's output is. One that wrote more ran long enough to be heard.
const OUTPUT_CAP: usize = 4096;

#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct Ended {
    code: i32,
    /// All it wrote, or nothing when that was too much to keep.
    output: String,
    #[serde(skip)]
    remote: bool,
}

/// What a terminal wrote first, kept for as long as that is all it wrote.
#[derive(Default)]
pub(crate) struct Early {
    bytes: Vec<u8>,
    more: bool,
}

impl Early {
    pub(crate) fn add(&mut self, chunk: &[u8]) {
        if self.more {
            return;
        }
        if self.bytes.len() + chunk.len() > OUTPUT_CAP {
            self.more = true;
            self.bytes = Vec::new();
        } else {
            self.bytes.extend_from_slice(chunk);
        }
    }
}

#[derive(Default)]
struct Endings(VecDeque<(String, Ended)>);

impl Endings {
    fn add(&mut self, id: &str, ended: Ended) {
        if self.0.len() == KEPT {
            self.0.pop_front();
        }
        self.0.push_back((id.to_string(), ended));
    }

    fn get(&self, id: &str) -> Option<&Ended> {
        self.0.iter().rev().find(|(i, _)| i == id).map(|(_, e)| e)
    }
}

static ENDINGS: LazyLock<Mutex<Endings>> = LazyLock::new(Default::default);

/// Remember how terminal `id` ended. Called before its exit is announced, so that
/// a pane which missed the announcement finds it here.
pub(crate) fn note(id: &str, code: i32, remote: bool, early: &Early) {
    let output = String::from_utf8_lossy(&early.bytes).into_owned();
    let ended = Ended {
        code,
        output,
        remote,
    };
    ENDINGS.lock().unwrap().add(id, ended);
}

/// Whether terminal `id`, which is gone, ran over SSH.
pub(crate) fn was_remote(id: &str) -> bool {
    ENDINGS.lock().unwrap().get(id).is_some_and(|e| e.remote)
}

/// How terminal `id` ended, or null while it runs.
#[tauri::command]
pub fn terminal_ending(id: String) -> Option<Ended> {
    ENDINGS.lock().unwrap().get(&id).cloned()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn ended(code: i32) -> Ended {
        Ended {
            code,
            output: String::new(),
            remote: true,
        }
    }

    #[test]
    fn output_is_kept_whole_or_not_at_all() {
        let mut early = Early::default();
        early.add(b"ssh: Could not resolve ");
        early.add(b"hostname box\r\n");
        assert_eq!(early.bytes, b"ssh: Could not resolve hostname box\r\n");
        early.add(&[b'x'; OUTPUT_CAP]);
        assert!(early.bytes.is_empty());
        early.add(b"later");
        assert!(
            early.bytes.is_empty(),
            "the start is gone, so the rest is no use"
        );
    }

    #[test]
    fn the_latest_endings_are_remembered() {
        let mut endings = Endings::default();
        for n in 0..=KEPT {
            endings.add(&format!("web-{n}"), ended(n as i32));
        }
        assert_eq!(endings.0.len(), KEPT);
        assert_eq!(endings.get("web-0"), None);
        assert_eq!(endings.get("web-1"), Some(&ended(1)));
        assert_eq!(endings.get("web-64"), Some(&ended(64)));
    }
}
