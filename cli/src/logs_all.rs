//! `lpm logs` with no service named: the last lines of each, under its name.

use crate::config::ResolvedProject;
use crate::error::RunError;
use crate::logs::tail_of;
use crate::sessions::{self, Pane};
use crate::style::Style;

const LINES: i64 = 20;

pub fn run(project: &ResolvedProject, panes: &[Pane], lines: Option<i64>) -> Result<(), RunError> {
    let mut said = Vec::new();
    let mut left_out = Vec::new();
    for (at, service) in project.services.iter().enumerate() {
        let labelled = panes.iter().find(|pane| pane.service == service.name);
        // An older daemon labels none: its panes are in the config's order.
        let unlabelled = panes.get(at).filter(|pane| pane.service.is_empty());
        match labelled.or(unlabelled) {
            Some(pane) => said.push((
                service.name.as_str(),
                pane,
                tail_of(pane, lines.unwrap_or(LINES))?,
            )),
            None => left_out.push(service.name.as_str()),
        }
    }
    let style = crate::term::stdout_style();
    println!("{}", render(&style, &said, &left_out));
    Ok(())
}

fn render(s: &Style, said: &[(&str, &Pane, String)], left_out: &[&str]) -> String {
    let mut parts: Vec<String> = said
        .iter()
        .map(|(name, pane, text)| {
            let mut head = s.bold(name);
            match (pane.has_run(), pane.ended, pane.code) {
                (false, ..) => head.push_str(&format!("  {}", s.dim("not started yet"))),
                (_, true, Some(code)) => {
                    head.push_str(&format!("  {}", s.red(&sessions::exit_text(Some(code)))))
                }
                (_, true, None) => head.push_str(&format!("  {}", s.dim("stopped"))),
                _ => {}
            }
            if text.is_empty() {
                head
            } else {
                format!("{head}\n{text}")
            }
        })
        .collect();
    if !left_out.is_empty() {
        parts.push(s.dim(&format!("not started: {}", left_out.join(", "))));
    }
    parts.join("\n\n")
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn pane(value: serde_json::Value) -> Pane {
        serde_json::from_value(value).unwrap()
    }

    #[test]
    fn each_service_has_its_lines_under_its_name() {
        let api = pane(json!({"service": "api"}));
        let worker = pane(json!({"service": "worker", "ended": true, "code": 1}));
        let mail = pane(json!({"service": "mail", "ended": true, "started": 4}));
        let site = pane(json!({"service": "site", "ended": true}));
        let said = [
            (
                "api",
                &api,
                "GET /v1/plans 200\nGET /v1/invoices 200".to_string(),
            ),
            ("worker", &worker, "npm error code 1".into()),
            ("mail", &mail, String::new()),
            ("site", &site, String::new()),
        ];
        assert_eq!(
            render(&Style { on: false }, &said, &["web"]),
            "api\nGET /v1/plans 200\nGET /v1/invoices 200\n\n\
             worker  exited (1)\nnpm error code 1\n\n\
             mail  stopped\n\nsite  not started yet\n\nnot started: web"
        );
        let on = render(&Style { on: true }, &said[1..2], &[]);
        assert!(
            on.starts_with("\u{1b}[1mworker\u{1b}[0m  \u{1b}[31mexited (1)\u{1b}[0m\n"),
            "{on:?}"
        );
    }
}
