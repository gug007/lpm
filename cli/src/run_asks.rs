//! An action that asks first (its `confirm` or its `inputs`) opens its dialog in
//! the lpm window and runs nothing until someone answers.

use crate::style::Style;
use serde_json::Value;

#[derive(Debug, PartialEq)]
pub enum Asks {
    Confirm { label: String, command: String },
    Inputs { label: String, first: String },
}

impl Asks {
    /// From the app's reply, which has none for an action that just runs.
    pub fn of(reply: &str) -> Option<Self> {
        let reply: Value = serde_json::from_str(reply).ok()?;
        let asks = reply.get("asks")?;
        let text = |key: &str| asks[key].as_str().unwrap_or_default().to_string();
        match asks["kind"].as_str()? {
            "confirm" => Some(Asks::Confirm {
                label: text("label"),
                command: text("command"),
            }),
            "inputs" => Some(Asks::Inputs {
                label: text("label"),
                first: text("input"),
            }),
            _ => None,
        }
    }

    /// The word `--json` has for it.
    pub fn kind(&self) -> &'static str {
        match self {
            Asks::Confirm { .. } => "confirm",
            Asks::Inputs { .. } => "inputs",
        }
    }

    pub fn first_input(&self) -> Option<&str> {
        match self {
            Asks::Inputs { first, .. } => Some(first),
            Asks::Confirm { .. } => None,
        }
    }

    pub fn text(&self, s: &Style) -> String {
        let waiting = format!("{} in the lpm window:", s.yellow("waiting for you"));
        match self {
            Asks::Confirm { label, command } => {
                let command: String = command.lines().map(|line| format!("  {line}\n")).collect();
                format!(
                    "{waiting} Run {label}?\n{command}\
                     nothing has started yet. Press Run there to start it, or Cancel to drop it\n"
                )
            }
            Asks::Inputs { label, first } => format!(
                "{waiting} {label} needs {first}\n\
                 nothing has started yet. Fill it in there to start it, or Cancel to drop it\n"
            ),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const PLAIN: Style = Style { on: false };

    #[test]
    fn a_confirm_says_what_it_would_run_and_where_to_answer() {
        let asks = Asks::of(
            r#"{"ok":true,"tab":null,"asks":{"kind":"confirm","label":"Deploy","command":"./deploy.sh"}}"#,
        )
        .unwrap();
        assert_eq!(asks.kind(), "confirm");
        assert_eq!(
            asks.text(&PLAIN),
            "waiting for you in the lpm window: Run Deploy?\n  ./deploy.sh\n\
             nothing has started yet. Press Run there to start it, or Cancel to drop it\n"
        );
    }

    #[test]
    fn one_that_needs_values_names_the_first() {
        let asks = Asks::of(
            r#"{"ok":true,"asks":{"kind":"inputs","label":"Migrate","input":"Migration name"}}"#,
        )
        .unwrap();
        assert_eq!(
            (asks.kind(), asks.first_input()),
            ("inputs", Some("Migration name"))
        );
        assert!(asks
            .text(&PLAIN)
            .starts_with("waiting for you in the lpm window: Migrate needs Migration name\n"));
    }

    #[test]
    fn an_action_that_just_runs_asks_nothing() {
        assert_eq!(
            Asks::of(r#"{"ok":true,"tab":"api-1","reused":false}"#),
            None
        );
        assert_eq!(Asks::of("OK"), None);
    }
}
