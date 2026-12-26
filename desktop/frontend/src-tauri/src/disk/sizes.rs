//! What each row of the page took on earlier days, so it can say what grew. A
//! check hands over the sizes it worked out anyway; the last one of a day stays.
use super::auto;
use super::saved::Saved;
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;

/// Days kept: a row that was in use on the last one is compared with another.
const DAYS: usize = 8;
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
    let day = chrono::Local::now().date_naive().to_string();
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

/// `id` is smaller by `freed` than when it was last checked: what it takes from
/// there on is what grew.
pub(super) fn cleaned(id: &str, freed: u64) {
    let _ = CHECKS.change(|checks| {
        let mut checks = checks?;
        let mut latest = checks.iter_mut().rev();
        if let Some(bytes) = latest.find_map(|check| check.sizes.get_mut(id)) {
            *bytes = bytes.saturating_sub(freed);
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
    fn a_day_has_one_check_and_keeps_what_the_last_one_could_not_see() {
        let checks = noted(Vec::new(), check("mon", 1, &[("a", 1), ("b", 2)]));
        let checks = noted(checks, check("mon", 2, &[("a", 3)]));
        assert_eq!(checks, [check("mon", 2, &[("a", 3), ("b", 2)])]);
        let many = (0..20).fold(checks, |all, n| noted(all, check(&n.to_string(), n, &[])));
        assert_eq!(many.len(), DAYS);
        assert_eq!(many.last().unwrap().at, 19);
    }
}
