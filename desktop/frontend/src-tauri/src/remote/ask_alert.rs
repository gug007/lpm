// An automation's question as its notification carries it (PROTOCOL.md,
// "Answering an automation's question from a notification"): one question that
// a press or a few words answer — yes or no, one pick from a short list, or
// words. A form of several questions, or a list to pick several from, is
// answered in the app.

use crate::action_exec::clip;
use crate::jobs::askform::{self, Ask, CHOICE, CONFIRM, TEXT};
use serde_json::{json, Value};

/// Most options a notification offers as buttons.
const MAX_OPTIONS: usize = 6;
/// An option is sent back by its label, so a longer one can't be cut to fit.
const MAX_LABEL_CHARS: usize = 80;

pub(super) fn for_alert(ask: &Ask) -> Option<Value> {
    let [q] = ask.questions.as_slice() else {
        return None;
    };
    if !ask.is_open() {
        return None;
    }
    let mut out = json!({
        "id": ask.id,
        "question": q.id,
        "type": q.kind,
        "text": clip(&q.text, 300),
    });
    match q.kind.as_str() {
        CONFIRM => {
            out["yes"] = json!(clip(&askform::yes_label(q), 40));
            out["no"] = json!(clip(&askform::no_label(q), 40));
        }
        CHOICE => {
            let fits = !q.multiple
                && !q.options.is_empty()
                && q.options.len() <= MAX_OPTIONS
                && q.options
                    .iter()
                    .all(|o| o.label.chars().count() <= MAX_LABEL_CHARS);
            if !fits {
                return None;
            }
            out["options"] = json!(q.options.iter().map(|o| &o.label).collect::<Vec<_>>());
            if q.other {
                out["other"] = json!(true);
            }
        }
        TEXT => {}
        _ => return None,
    }
    Some(out)
}

#[cfg(test)]
#[path = "ask_alert_tests.rs"]
mod tests;
