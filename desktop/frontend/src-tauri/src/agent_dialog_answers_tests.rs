// Screens Claude Code 2.1.358 drew, and what each says: the cases of
// src/agentAnswers.test.ts, which reads the same ones off xterm.
use super::*;
use serde::Deserialize;

const ROWS: u16 = 45;

#[derive(Deserialize)]
struct Capture {
    name: String,
    cols: u16,
    screen: Vec<String>,
    question: Option<String>,
    #[serde(default)]
    options: Vec<Said>,
    #[serde(default)]
    fields: Vec<Filled>,
}

#[derive(Debug, PartialEq, Deserialize)]
struct Said {
    label: String,
    #[serde(default)]
    description: String,
    #[serde(default)]
    text: String,
    #[serde(default)]
    chosen: bool,
}

#[derive(Debug, PartialEq, Deserialize)]
struct Filled {
    label: String,
    value: String,
    #[serde(default)]
    description: String,
}

fn captures() -> Vec<Capture> {
    serde_json::from_str(include_str!("../../src/agentAnswers.captures.json")).unwrap()
}

fn read(capture: &Capture) -> AgentDialog {
    let screen = capture.screen.join("\r\n");
    read_screen(&screen, capture.cols, ROWS)
        .unwrap_or_else(|| panic!("nothing asked: {}", capture.name))
}

#[test]
fn what_the_answers_on_claudes_screens_say() {
    let mut read_wrong = Vec::new();
    for capture in captures()
        .iter()
        .filter(|capture| capture.question.is_some())
    {
        let dialog = read(capture);
        let said: Vec<Said> = dialog
            .options
            .iter()
            .map(|o| Said {
                label: o.label.clone(),
                description: o.description.clone(),
                text: o.text.clone().unwrap_or_default(),
                chosen: o.chosen,
            })
            .collect();
        if Some(&dialog.question) != capture.question.as_ref() || said != capture.options {
            read_wrong.push(format!("{}: {:?} {said:#?}", capture.name, dialog.question));
        }
    }
    assert!(read_wrong.is_empty(), "{}", read_wrong.join("\n"));
}

#[test]
fn what_the_fields_of_claudes_forms_hold() {
    let mut read_wrong = Vec::new();
    for capture in captures()
        .iter()
        .filter(|capture| capture.question.is_none())
    {
        let form = read(capture).mcp_form.expect("an MCP form");
        let filled: Vec<Filled> = form
            .fields
            .into_iter()
            .map(|field| Filled {
                label: field.label,
                value: field.value,
                description: field.description.unwrap_or_default(),
            })
            .filter(|field| !field.value.is_empty() || !field.description.is_empty())
            .collect();
        if filled != capture.fields {
            read_wrong.push(format!("{}: {filled:#?}", capture.name));
        }
    }
    assert!(read_wrong.is_empty(), "{}", read_wrong.join("\n"));
}
