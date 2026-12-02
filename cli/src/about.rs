//! `lpm about`: the few lines a project's sidebar row keeps on what it's for,
//! with the links to its ticket or thread. Read straight from the project's
//! file; set through the running app, which tells every window and phone.

use crate::config::Ctx;
use crate::control;
use crate::error::{resolve_run_target, RunError};
use crate::statussock::{checked_arg, text_opt};
use crate::util::{print_json, read_stdin};
use serde_json::json;

#[derive(serde::Deserialize, Default)]
struct AboutOnly {
    #[serde(default)]
    about: Option<serde_norway::Value>,
}

fn stored_about(ctx: &Ctx, project: &str) -> String {
    crate::config::read_yaml::<AboutOnly>(&ctx.project_path(project))
        .and_then(|a| a.about)
        .and_then(|v| v.as_str().map(|s| s.trim().to_string()))
        .unwrap_or_default()
}

/// Every link in the text, in order, without the punctuation a sentence puts
/// after one: what the app finds in it too.
fn links_in(text: &str) -> Vec<String> {
    let mut out = Vec::new();
    for word in text.split(|c: char| c.is_whitespace() || matches!(c, '<' | '>' | '"' | '\'' | '`')) {
        let Some(at) = word.find("http://").or_else(|| word.find("https://")) else {
            continue;
        };
        let link = word[at..].trim_end_matches(['.', ',', ';', ':', ')', ']', '!', '?']);
        if link.len() > "https://".len() && !out.iter().any(|l| l == link) {
            out.push(link.to_string());
        }
    }
    out
}

fn set_line(project: &str, about: &str) -> Result<String, RunError> {
    Ok(format!(
        "set_project_about {}{}",
        checked_arg("project name", project).map_err(RunError::NotFound)?,
        text_opt("about", about)
    ))
}

pub fn run(
    ctx: &Ctx,
    text: Option<&str>,
    clear: bool,
    project: Option<&str>,
    as_json: bool,
) -> Result<(), RunError> {
    let file_name = resolve_run_target(ctx, project)?;
    let wanted = match text {
        Some("-") => Some(read_stdin()?),
        Some(t) => Some(t.to_string()),
        None if clear => Some(String::new()),
        None => None,
    };
    let Some(about) = wanted else {
        let about = stored_about(ctx, &file_name);
        if as_json {
            print_json(&json!({ "project": file_name, "about": about, "links": links_in(&about) }));
        } else if !about.is_empty() {
            println!("{about}");
        }
        return Ok(());
    };
    control::require_app(ctx)?;
    control::send_command(ctx, &set_line(&file_name, &about)?)?;
    let about = about.trim();
    if as_json {
        print_json(&json!({ "ok": true, "project": file_name, "about": about, "links": links_in(about) }));
    } else if about.is_empty() {
        println!("cleared the About on {file_name}");
    } else {
        println!("set the About on {file_name}");
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn finds_links_without_trailing_punctuation() {
        let text = "Dark buttons (https://acme.atlassian.net/browse/AND-1423).\n\
                    Thread: https://acme.slack.com/archives/C1/p2, see https://x.io";
        assert_eq!(
            links_in(text),
            [
                "https://acme.atlassian.net/browse/AND-1423",
                "https://acme.slack.com/archives/C1/p2",
                "https://x.io",
            ]
        );
        assert!(links_in("no links, just https:// and text").is_empty());
    }

    #[test]
    fn a_set_line_carries_newlines_byte_for_byte() {
        let line = set_line("app-x1", "one\ntwo").unwrap();
        assert!(line.starts_with("set_project_about 'app-x1' --about='one two' --about-hex="));
        assert!(!line.contains('\n'));
    }
}
