//! What a config sync leaves alone: the items the person unticked in the window
//! that listed them. They stay as they are on both computers, with nothing
//! recorded about them, so the next comparison lists them again.
use crate::peersync::SyncItem;
use serde::Deserialize;

#[derive(Deserialize, Clone, Debug, PartialEq)]
pub struct LeftOut {
    pub kind: String,
    pub name: String,
}

/// The plan without the left-out items. The plan is made anew for the run, so
/// one may no longer be in it, or now go the other way: it stays out all the same.
pub(crate) fn without(mut plan: Vec<SyncItem>, left_out: &[LeftOut]) -> Vec<SyncItem> {
    plan.retain(|i| {
        !left_out
            .iter()
            .any(|l| l.kind == i.kind && l.name == i.name)
    });
    plan
}

#[cfg(test)]
mod tests {
    use super::*;

    fn item(kind: &str, name: &str, direction: &str, deleted: bool) -> SyncItem {
        SyncItem {
            kind: kind.into(),
            name: name.into(),
            direction: direction.into(),
            local_mtime: 1,
            remote_mtime: 2,
            conflict: false,
            deleted,
        }
    }

    #[test]
    fn a_left_out_item_goes_nowhere_whichever_way_it_was_going() {
        let plan = vec![
            item("project", "web", "toLocal", false),
            item("project", "old", "toRemote", true),
            item("skill", "web", "toRemote", false),
        ];
        let left = |kind: &str, name: &str| LeftOut {
            kind: kind.into(),
            name: name.into(),
        };
        let kept = without(
            plan.clone(),
            &[
                left("project", "web"),
                left("project", "old"),
                left("global", "gone"),
            ],
        );
        assert_eq!(kept, vec![item("skill", "web", "toRemote", false)]);
        assert_eq!(without(plan.clone(), &[]), plan);
    }

    #[test]
    fn it_reads_the_items_the_window_lists() {
        let listed = serde_json::to_value(item("project", "web", "toLocal", false)).unwrap();
        let left: LeftOut = serde_json::from_value(listed).unwrap();
        assert_eq!((left.kind.as_str(), left.name.as_str()), ("project", "web"));
    }
}
