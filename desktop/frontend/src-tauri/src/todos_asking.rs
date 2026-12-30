//! The running to-dos whose agent stopped to ask something, which every list of
//! to-dos puts first.

use crate::status::{is_agent_key, StatusEntry, StatusStore, STATUS_WAITING};
use crate::todos_model::{Todo, TodoStatus};
use std::collections::{HashMap, HashSet};

/// Their ids, by the states `entries_of` gives for a project's tabs.
fn ids(items: &[Todo], entries_of: impl Fn(&str) -> Vec<StatusEntry>) -> HashSet<String> {
    let mut read: HashMap<&str, Vec<StatusEntry>> = HashMap::new();
    items
        .iter()
        .filter(|t| t.status == TodoStatus::Running)
        .filter(|t| {
            let Some((project, tab)) = t.tab.rsplit_once('|') else {
                return false;
            };
            read.entry(project)
                .or_insert_with(|| entries_of(project))
                .iter()
                .any(|e| e.pane_id == tab && e.value == STATUS_WAITING && is_agent_key(&e.key))
        })
        .map(|t| t.id.clone())
        .collect()
}

pub fn asking(store: &StatusStore, items: &[Todo]) -> HashSet<String> {
    ids(items, |project| store.list(project))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::status::STATUS_RUNNING;
    use crate::todos_model::new_todo;

    fn todo(id: &str, status: TodoStatus, tab: &str) -> Todo {
        Todo {
            status,
            tab: tab.into(),
            ..new_todo(id.into(), "app", "Fix it", 1).unwrap()
        }
    }

    fn entry(pane: &str, value: &str) -> StatusEntry {
        StatusEntry {
            key: format!("claude_code_{pane}"),
            value: value.into(),
            pane_id: pane.into(),
            ..StatusEntry::default()
        }
    }

    #[test]
    fn only_a_running_one_whose_own_tab_waits_asks() {
        let items = [
            todo("asks", TodoStatus::Running, "app|t-1"),
            todo("works", TodoStatus::Running, "app|t-2"),
            todo("elsewhere", TodoStatus::Running, "api|t-1"),
            todo("starting", TodoStatus::Running, ""),
            todo("finished", TodoStatus::Review, "app|t-1"),
        ];
        let got = ids(&items, |project| match project {
            "app" => vec![entry("t-1", STATUS_WAITING), entry("t-2", STATUS_RUNNING)],
            _ => Vec::new(),
        });
        assert_eq!(got, HashSet::from(["asks".to_string()]));
    }
}
