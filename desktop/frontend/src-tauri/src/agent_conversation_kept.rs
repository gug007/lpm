//! What a reader still holds from before the list its feed sent it: entries it
//! paged back to, or had when it last looked. Every entry goes out with a mark
//! of what it says, and the reader names the ones it holds by theirs, so the
//! feed sends it only those that changed since and keeps them current from then
//! on (agent_conversation_feed.rs).
use crate::agent_conversation::{Body, Item};
use serde::Deserialize;
use serde_json::{json, Value};
use std::collections::HashMap;

/// A mark is this much of the entry's id, then as much of what it says.
const HALF: usize = 6;

#[derive(Debug, Deserialize)]
pub(crate) struct Kept {
    /// The first entry the reader holds.
    pub(crate) from: String,
    /// The one its feed's list starts at.
    pub(crate) before: String,
    /// The marks of the entries from `from` up to `before`, as they came.
    #[serde(default)]
    pub(crate) marks: Vec<String>,
}

impl Kept {
    /// `items` as the reader has them: one that changed since only by its name.
    /// One it doesn't name is of a kind it can't show, so it's left as it is.
    pub(crate) fn held(&self, items: &[Item]) -> Vec<Item> {
        let marks: HashMap<&str, &str> = self
            .marks
            .iter()
            .filter_map(|mark| mark.split_at_checked(HALF))
            .collect();
        items
            .iter()
            .map(|item| {
                let now = mark(item);
                let (id, says) = now.split_at(HALF);
                match marks.get(id) {
                    Some(said) if *said != says => outdated(item),
                    _ => item.clone(),
                }
            })
            .collect()
    }
}

fn outdated(item: &Item) -> Item {
    Item {
        id: item.id.clone(),
        at: None,
        body: Body::Text {
            text: String::new(),
            media: Vec::new(),
        },
    }
}

/// `items` as they go out, each with its mark as `v`.
pub(crate) fn marked(items: &[Item]) -> Value {
    items
        .iter()
        .map(|item| {
            let mut out = json!(item);
            out["v"] = json!(mark(item));
            out
        })
        .collect()
}

fn mark(item: &Item) -> String {
    let says = serde_json::to_vec(item).unwrap_or_default();
    format!("{:06x}{:06x}", hash(item.id.as_bytes()), hash(&says))
}

/// 24 bits of FNV-1a, the same in every build: a phone can hold marks from
/// before lpm was updated.
fn hash(bytes: &[u8]) -> u64 {
    let whole = bytes.iter().fold(0xcbf2_9ce4_8422_2325, |hash: u64, byte| {
        (hash ^ u64::from(*byte)).wrapping_mul(0x0000_0100_0000_01b3)
    });
    (whole ^ (whole >> 24)) & 0x00ff_ffff
}

#[cfg(test)]
#[path = "agent_conversation_kept_tests.rs"]
mod tests;
