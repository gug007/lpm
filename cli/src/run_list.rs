//! What there is to run in a project, one to a line, for a `lpm run` that names
//! nothing or something there isn't.

use crate::run::RunTarget;
use crate::style::Style;
use serde_json::{json, Value};

pub const ANY_COMMAND: &str = "or any command: lpm run --command \"npm outdated\"";

/// Items of a menu are indented under it, and the labels line up.
pub fn lines(s: &Style, targets: &[RunTarget]) -> String {
    let indent = |target: &RunTarget| 2 + 2 * target.id.matches(':').count();
    let ids = targets
        .iter()
        .map(|t| indent(t) + t.id.chars().count())
        .max();
    let labels = targets.iter().map(|t| t.label.chars().count()).max();
    let (ids, labels) = (ids.unwrap_or(0), labels.unwrap_or(0));
    let mut o = String::new();
    for target in targets {
        let indent = indent(target);
        let label = if target.label == target.id {
            ""
        } else {
            &target.label
        };
        let id = s.bold(&target.id);
        let gap = " ".repeat(ids - indent - target.id.chars().count() + 2);
        let asks = if target.confirm {
            s.dim("asks first")
        } else {
            String::new()
        };
        let line = format!("{}{id}{gap}{label:<labels$}   {asks}", " ".repeat(indent));
        o.push_str(&format!("{}\n", line.trim_end()));
    }
    o
}

pub fn to_json(targets: &[RunTarget]) -> Value {
    targets
        .iter()
        .map(|t| json!({ "name": t.id, "label": t.label, "asksFirst": t.confirm }))
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn targets() -> Vec<RunTarget> {
        [
            ("claude", "Claude Code", false),
            ("deploy", "Deploy", true),
            ("deploy:production", "Production", false),
            ("lint", "lint", false),
        ]
        .map(|(id, label, confirm)| RunTarget {
            id: id.into(),
            label: label.into(),
            confirm,
        })
        .into()
    }

    #[test]
    fn every_action_has_a_line_with_its_label() {
        assert_eq!(
            lines(&Style { on: false }, &targets()),
            "  claude               Claude Code\n  \
               deploy               Deploy        asks first\n    \
                 deploy:production  Production\n  \
               lint\n"
        );
        assert_eq!(lines(&Style { on: false }, &[]), "");
    }

    #[test]
    fn json_lists_the_names_and_labels() {
        assert_eq!(
            to_json(&targets())[1],
            json!({"name": "deploy", "label": "Deploy", "asksFirst": true})
        );
    }
}
