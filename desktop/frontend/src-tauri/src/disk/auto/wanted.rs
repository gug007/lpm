//! What a cleanup lpm does by itself takes of what is ticked. src/autoCleanupItems.ts
//! says beforehand what that would be, by the same rule.
use super::plan::{Plan, DAY};
use crate::disk::{at_unix, unused_for, Group, Item, WORTH_LISTING};
use std::time::Duration;

/// About a month, and a little less, so that a weekly or monthly cleanup finds one
/// due again the fourth or the next time.
const CACHES_AGAIN: Duration = Duration::from_secs(27 * DAY);

/// Whether it may go by itself when it's ticked. One without a time of last use
/// stays, and so does what may hold work that is nowhere else.
pub(super) fn is_wanted(item: &Item, plan: &Plan, is_low: &dyn Fn() -> bool) -> bool {
    let may = item.group.comes_back() || plan.for_good;
    may && item.busy.is_none()
        && !item.is_by_hand()
        && match item.group {
            Group::Caches => is_due(item, plan, is_low),
            // Only the part nothing used for so long goes.
            _ if !item.aged.is_empty() => item
                .aged
                .iter()
                .any(|aged| aged.days == plan.unused_days && aged.bytes >= WORTH_LISTING),
            _ => unused_for(item.used_at.and_then(at_unix), plan.unused()),
        }
}

/// A download cache goes though it's used every day, as the tools fill it again:
/// once a month, or, with less free than the owner wants, as often as lpm may take
/// what nobody uses.
fn is_due(cache: &Item, plan: &Plan, is_low: &dyn Fn() -> bool) -> bool {
    let emptied = cache.emptied_at.and_then(at_unix);
    emptied.is_none()
        || unused_for(emptied, CACHES_AGAIN)
        || (unused_for(emptied, plan.unused()) && is_low())
}

#[cfg(test)]
mod tests {
    use super::super::{now, SETTINGS_KEY};
    use super::*;
    use crate::disk::Aged;

    fn cache(emptied_days_ago: Option<u64>) -> Item {
        Item {
            used_at: Some(now()),
            emptied_at: emptied_days_ago.map(|days| now() - days * DAY - 60),
            ..Item::new("cache/npm".into(), Group::Caches, "npm", 1)
        }
    }

    #[test]
    fn a_cache_used_today_goes_once_a_month_and_sooner_on_a_full_disk() {
        let settings = serde_json::json!({ SETTINGS_KEY: { "on": true, "unusedDays": 3 } });
        let plan = Plan::chosen(&settings).unwrap();
        let goes = |days, is_low: bool| is_wanted(&cache(days), &plan, &|| is_low);
        assert!(goes(None, false) && goes(None, true));
        assert!(goes(Some(28), false) && !goes(Some(21), false));
        assert!(goes(Some(3), true) && !goes(Some(2), true));
    }

    #[test]
    fn of_dockers_cache_only_the_part_that_is_old_enough_goes() {
        let settings = serde_json::json!({ SETTINGS_KEY: { "on": true, "unusedDays": 7 } });
        let plan = Plan::chosen(&settings).unwrap();
        let docker = |week: u64| Item {
            used_at: Some(now()),
            aged: [(3, 9), (7, week), (30, 0)]
                .map(|(days, mb)| Aged {
                    days,
                    bytes: mb * WORTH_LISTING,
                })
                .into(),
            ..Item::new("docker".into(), Group::Docker, "Docker", 9 * WORTH_LISTING)
        };
        assert!(is_wanted(&docker(4), &plan, &|| false));
        assert!(!is_wanted(&docker(0), &plan, &|| true));
        let silent = Item::new("docker".into(), Group::Docker, "Docker", u64::MAX);
        assert!(!is_wanted(&silent, &plan, &|| true));
    }

    #[test]
    fn work_that_is_nowhere_else_never_goes() {
        let settings = serde_json::json!({ SETTINGS_KEY: { "on": true, "forGood": true } });
        let plan = Plan::chosen(&settings).unwrap();
        let folder = |only_here| Item {
            used_at: Some(1),
            only_here,
            ..Item::new("folder/1".into(), Group::Folders, "scratch", 9)
        };
        assert!(is_wanted(&folder(false), &plan, &|| true));
        assert!(!is_wanted(&folder(true), &plan, &|| true));
    }

    #[test]
    fn what_is_used_goes_only_from_the_caches() {
        let settings = serde_json::json!({ SETTINGS_KEY: { "on": true } });
        let plan = Plan::chosen(&settings).unwrap();
        let build = Item {
            group: Group::Build,
            ..cache(None)
        };
        assert!(!is_wanted(&build, &plan, &|| true));
        let busy = Item {
            busy: Some("At work".into()),
            ..cache(None)
        };
        assert!(!is_wanted(&busy, &plan, &|| true));
    }
}
