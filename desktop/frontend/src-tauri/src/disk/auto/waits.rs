//! What an automatic cleanup came across and left to its owner.
use crate::disk::Item;
use std::collections::BTreeMap;

#[derive(Debug, Default)]
pub(super) struct Waits(BTreeMap<String, (u64, Option<String>)>);

impl Waits {
    pub fn add(&mut self, items: &[Item]) {
        let free = items.iter().filter(|item| item.busy.is_none());
        let row = |item: &Item| (item.id.clone(), (item.bytes, item.within.clone()));
        self.0.extend(free.map(row));
    }

    pub fn cleaned(&mut self, id: &str, freed: u64) {
        if let Some((bytes, _)) = self.0.get_mut(id) {
            *bytes = bytes.saturating_sub(freed);
        }
    }

    /// One that goes with another counts once.
    pub fn bytes(&self) -> u64 {
        let is_apart = |within: &Option<String>| {
            within
                .as_ref()
                .is_none_or(|holder| !self.0.contains_key(holder))
        };
        let own = self.0.values().filter(|(_, within)| is_apart(within));
        own.map(|(bytes, _)| bytes).sum()
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::disk::Group;

    #[test]
    fn adds_up_what_the_owner_could_still_clean() {
        let item = |id: &str, bytes| Item::new(id.into(), Group::Build, id, bytes);
        let mut waits = Waits::default();
        waits.add(&[item("web", 9), item("api", 5)]);
        waits.add(&[
            Item {
                busy: Some("Open now".into()),
                ..item("open", 70)
            },
            item("simulator", 20),
            Item {
                within: Some("simulator".into()),
                ..item("pictures", 4)
            },
        ]);
        waits.cleaned("web", 7);
        // Someone came back, so its place was looked in once more.
        waits.add(&[item("api", 5)]);
        assert_eq!(waits.bytes(), 2 + 5 + 20);
    }
}
