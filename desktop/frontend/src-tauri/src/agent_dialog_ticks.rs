//! Answers to a pick-many question that come one right after another.

use super::{fingerprint, AgentDialog};

/// Each box doubles the reads to try, and a question has only a few.
const MAX_BOXES: usize = 8;

/// Whether an answer given to the dialog `shown` names still goes to `dialog`, where
/// boxes other than `option`'s may have been ticked since: ticks made one after
/// another land before a phone has read the one before.
pub fn still_answers(dialog: &AgentDialog, shown: &str, option: Option<&str>) -> bool {
    if fingerprint(dialog) == shown {
        return true;
    }
    let others: Vec<usize> = (0..dialog.options.len())
        .filter(|&i| dialog.options[i].checked.is_some())
        .filter(|&i| option != Some(dialog.options[i].key.as_str()))
        .collect();
    if others.is_empty() || others.len() > MAX_BOXES {
        return false;
    }
    (1u32..1 << others.len()).any(|ticks| {
        let mut before = dialog.clone();
        for (bit, &i) in others.iter().enumerate() {
            if ticks & (1 << bit) != 0 {
                before.options[i].checked = before.options[i].checked.map(|on| !on);
            }
        }
        fingerprint(&before) == shown || {
            // A form ticks off the question on screen with its first box.
            for tab in before.tabs.iter_mut().flatten().filter(|tab| tab.current) {
                tab.done = !tab.done;
            }
            fingerprint(&before) == shown
        }
    })
}
