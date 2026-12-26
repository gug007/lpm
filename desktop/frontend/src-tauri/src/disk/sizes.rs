//! What each row of the page took on earlier days, so it can say what grew. A
//! check hands over the sizes it worked out anyway; the last one of a day stays.
use super::picks::with_holders;
use super::saved::Saved;
use super::{auto, Item};
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;

/// Days kept: a row that was in use on the last one is compared with another.
const DAYS: usize = 8;
/// Less than this isn't worth a word (diskGrowth.ts).
const WORTH_SAYING: u64 = auto::GB;
/// The latest check comes last.
static CHECKS: Saved<Vec<Check>> = Saved::new("disk-sizes.json", "earlier sizes");

#[derive(Clone, Debug, Default, Deserialize, PartialEq, Serialize)]
struct Check {
    /// "2026-12-26", where this computer is.
    day: String,
    /// Unix seconds.
    at: u64,
    /// Bytes by item.
    sizes: BTreeMap<String, u64>,
}

/// What an item took the last time it was checked before today.
#[derive(Clone, Copy, Debug, PartialEq, Serialize)]
pub struct Before {
    at: u64,
    bytes: u64,
}

fn before(checks: &[Check], day: &str) -> BTreeMap<String, Before> {
    let earlier = checks.iter().filter(|check| check.day != day);
    earlier
        .flat_map(|check| check.sizes.iter().map(|(id, bytes)| (id, check.at, *bytes)))
        .map(|(id, at, bytes)| (id.clone(), Before { at, bytes }))
        .collect()
}

/// `now` takes the place of an earlier one on its day, but for the rows it
/// couldn't look at.
fn noted(mut checks: Vec<Check>, mut now: Check) -> Vec<Check> {
    if let Some(last) = checks.pop_if(|last| last.day == now.day) {
        for (id, bytes) in last.sizes {
            now.sizes.entry(id).or_insert(bytes);
        }
    }
    checks.push(now);
    let many = checks.len().saturating_sub(DAYS);
    checks.split_off(many)
}

/// What this check found, by item, and what the same items took before today.
#[tauri::command(async)]
pub fn disk_checked(sizes: BTreeMap<String, u64>) -> BTreeMap<String, Before> {
    let day = crate::todos_day::today().to_string();
    let mut earlier = BTreeMap::new();
    // Without it, the next check just has less to compare with.
    let _ = CHECKS.change(|checks| {
        let checks = checks.unwrap_or_default();
        earlier = before(&checks, &day);
        let at = auto::now();
        Ok(noted(checks, Check { day, at, sizes }))
    });
    earlier
}

/// What a cleanup lpm did by itself, or a look at what could go, came across.
#[derive(Debug, Default)]
pub(super) struct Seen(BTreeMap<String, (String, u64)>);

/// What grew the most since an earlier day.
#[derive(Debug, PartialEq)]
pub(super) struct Grew {
    pub name: String,
    pub more: u64,
    /// Unix seconds.
    pub since: u64,
}

impl Seen {
    pub fn add(&mut self, items: &[Item]) {
        let row = |item: &Item| (item.id.clone(), (item.title(), item.bytes));
        self.0.extend(items.iter().map(row));
    }

    pub fn cleaned(&mut self, id: &str, freed: u64) {
        for id in with_holders(id) {
            if let Some((_, bytes)) = self.0.get_mut(id) {
                *bytes = bytes.saturating_sub(freed);
            }
        }
    }

    /// Keeps the sizes, as after a check on the page.
    pub fn note(self) -> Option<Grew> {
        if self.0.is_empty() {
            return None;
        }
        let sizes = self.0.iter().map(|(id, (_, bytes))| (id.clone(), *bytes));
        let earlier = disk_checked(sizes.collect());
        self.grew_most(&earlier)
    }

    fn grew_most(self, earlier: &BTreeMap<String, Before>) -> Option<Grew> {
        let grew = |(id, (name, bytes)): (String, (String, u64))| {
            let before = earlier.get(&id)?;
            Some(Grew {
                name,
                more: bytes.checked_sub(before.bytes)?,
                since: before.at,
            })
        };
        let all = self.0.into_iter().filter_map(grew);
        all.max_by_key(|one| one.more)
            .filter(|one| one.more >= WORTH_SAYING)
    }
}

/// `id` and what it's a part of are smaller by `freed` than when they were last
/// checked: what they take from there on is what grew.
pub(super) fn cleaned(id: &str, freed: u64) {
    let _ = CHECKS.change(|checks| {
        let mut checks = checks?;
        for id in with_holders(id) {
            let mut latest = checks.iter_mut().rev();
            if let Some(bytes) = latest.find_map(|check| check.sizes.get_mut(id)) {
                *bytes = bytes.saturating_sub(freed);
            }
        }
        Ok(checks)
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    fn check(day: &str, at: u64, sizes: &[(&str, u64)]) -> Check {
        Check {
            day: day.into(),
            at,
            sizes: sizes.iter().map(|(id, n)| (id.to_string(), *n)).collect(),
        }
    }

    #[test]
    fn a_folder_is_smaller_by_what_went_from_it() {
        let sizes = [("build/web/target", 9), ("build/web/target/old-builds", 4)];
        let row = |(id, bytes): (&str, u64)| (id.to_string(), (String::new(), bytes));
        let mut seen = Seen(sizes.map(row).into());
        seen.cleaned("build/web/target/old-builds", 4);
        let left: Vec<u64> = seen.0.into_values().map(|(_, bytes)| bytes).collect();
        assert_eq!(left, [5, 0]);
    }

    #[test]
    fn an_item_is_compared_with_the_last_day_it_was_looked_at() {
        let checks = [
            check("mon", 1, &[("build/web", 5), ("build/api", 2)]),
            check("tue", 2, &[("build/web", 9)]),
            check("wed", 3, &[("build/web", 40)]),
        ];
        let before = before(&checks, "wed");
        assert_eq!(before["build/web"], Before { at: 2, bytes: 9 });
        assert_eq!(before["build/api"], Before { at: 1, bytes: 2 });
    }

    #[test]
    fn names_what_grew_the_most() {
        const GB: u64 = auto::GB;
        let item = |id: &str, bytes: u64| Item {
            folder: Some("target".into()),
            ..Item::new(id.into(), super::super::Group::Build, id, bytes)
        };
        let mut seen = Seen::default();
        seen.add(&[
            item("web", 9 * GB),
            item("api", 5 * GB),
            item("new", 70 * GB),
        ]);
        let before = |bytes| Before { at: 7, bytes };
        let earlier = BTreeMap::from([
            ("web".to_string(), before(8 * GB)),
            ("api".to_string(), before(GB)),
        ]);
        let grew = Grew {
            name: "api · target".into(),
            more: 4 * GB,
            since: 7,
        };
        assert_eq!(seen.grew_most(&earlier), Some(grew));

        let mut seen = Seen::default();
        seen.add(&[item("api", 5 * GB)]);
        seen.cleaned("api", 4 * GB);
        assert_eq!(seen.grew_most(&earlier), None);
    }

    #[test]
    fn a_day_has_one_check_and_keeps_what_the_last_one_could_not_see() {
        let checks = noted(Vec::new(), check("mon", 1, &[("a", 1), ("b", 2)]));
        let checks = noted(checks, check("mon", 2, &[("a", 3)]));
        assert_eq!(checks, [check("mon", 2, &[("a", 3), ("b", 2)])]);
        let many = (0..20).fold(checks, |all, n| noted(all, check(&n.to_string(), n, &[])));
        assert_eq!(many.len(), DAYS);
        assert_eq!(many.last().unwrap().at, 19);
    }
}
