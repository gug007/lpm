//! When lpm last emptied each download cache. One that is used every day never
//! looks unused, so this is what an automatic cleanup goes by instead
//! (auto/wanted.rs).
use super::auto;
use super::saved::Saved;
use std::collections::BTreeMap;

/// Unix seconds, by item.
static EMPTIED: Saved<BTreeMap<String, u64>> =
    Saved::new("disk-emptied.json", "when lpm emptied each cache");

/// None for one lpm never emptied. When that can't be read it may have been just
/// now.
pub(super) fn at(id: &str) -> Option<u64> {
    EMPTIED
        .load()
        .map_or_else(|_| Some(auto::now()), |all| all.get(id).copied())
}

pub(super) fn note(id: &str) {
    let _ = EMPTIED.change(|all| {
        let mut all = all.unwrap_or_default();
        all.insert(id.into(), auto::now());
        Ok(all)
    });
}
