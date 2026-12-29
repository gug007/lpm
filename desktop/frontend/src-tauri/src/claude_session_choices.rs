//! What a person set in a Claude session with /model and /effort, from the lines
//! Claude writes to its transcript as it takes each one. `claude --resume` keeps
//! none of it, so lpm puts it back when it brings the session's tab back. A
//! session nobody changed answers nothing: its model and level can be read off
//! its replies (claude_session_state.rs), but not whether anyone asked for them.
//! A reply since that ran on something else says the session was started again
//! another way, and what was set before that no longer counts.
use crate::claude_session_state::session_record;
use serde::Serialize;
use serde_json::Value;
use std::io::{self, BufRead, BufReader};
use std::path::Path;

const COMMAND: &str = "<command-name>";
const ARGS: &str = "<command-args>";
const PRINTED: &str = "<local-command-stdout>";
// The models Claude's own picker lists by a name `--model` takes.
const FAMILIES: [&str; 4] = ["fable", "opus", "sonnet", "haiku"];

/// The last of each, none where it was never set.
#[derive(Debug, Clone, Default, PartialEq, Serialize)]
pub struct ClaudeSessionChoices {
    /// As `claude --model` takes it, "default" included.
    pub(crate) model: Option<String>,
    /// A level, or "auto".
    pub(crate) effort: Option<String>,
    pub(crate) ultracode: Option<bool>,
}

#[tauri::command(async)]
pub fn claude_session_choices(
    project_name: String,
    session_id: String,
) -> Result<ClaudeSessionChoices, String> {
    if !crate::socketsrv::valid_session_id(&session_id) {
        return Err("invalid agent session id".into());
    }
    crate::agent_session_titles::validate_project_name(&project_name)?;
    let project = crate::config::spawn_info(&project_name)?;
    if project.is_remote {
        return Err("an SSH project keeps its transcripts on its server".into());
    }
    let transcript = crate::claude_dirs::transcript_for(&project, &session_id);
    choices_in(&transcript).map_err(|e| e.to_string())
}

fn choices_in(transcript: &Path) -> io::Result<ClaudeSessionChoices> {
    let mut choices = ClaudeSessionChoices::default();
    let file = match std::fs::File::open(transcript) {
        Ok(file) => file,
        Err(e) if e.kind() == io::ErrorKind::NotFound => return Ok(choices),
        Err(e) => return Err(e),
    };
    // What the command before the line it printed was given: "" for one picked
    // from Claude's own menu.
    let mut asked = String::new();
    // What the last reply since each was set ran on. A line Claude writes itself, such
    // as an API error, names no model or level, and leaves the one before it standing.
    let (mut ran_model, mut ran_effort) = (String::new(), String::new());
    for line in BufReader::new(file).split(b'\n') {
        let line = line?;
        let line = String::from_utf8_lossy(&line);
        if line.contains("\"type\":\"assistant\"") && !line.contains("\"isSidechain\":true") {
            if choices.model.is_none() && choices.effort.is_none() {
                continue;
            }
            let ran = session_record(&line).unwrap_or_default();
            if !ran.model.is_empty() {
                ran_model = ran.model;
            }
            if !ran.effort.is_empty() {
                ran_effort = ran.effort;
            }
            continue;
        }
        if !line.contains(COMMAND) && !line.contains(PRINTED) {
            continue;
        }
        let Some(said) = said_by_command(&line) else {
            continue;
        };
        if said.starts_with(COMMAND) {
            asked = model_asked(&said);
        } else if let Some(printed) = said.strip_prefix(PRINTED) {
            let before = (choices.model.take(), choices.effort.take());
            note(&mut choices, printed, &std::mem::take(&mut asked));
            let set_model =
                printed.starts_with("Set model to ") || printed.starts_with("Model set to ");
            if set_model {
                ran_model.clear();
            } else {
                choices.model = before.0;
            }
            if choices.effort.is_some() {
                ran_effort.clear();
            } else {
                choices.effort = before.1;
            }
        }
    }
    choices.model = choices
        .model
        .filter(|model| !ran_on_another(model, &ran_model));
    choices.effort = choices
        .effort
        .filter(|level| level == "auto" || ran_effort.is_empty() || *level == ran_effort);
    Ok(choices)
}

/// Told only for the names that say which models answer. Haiku plans on Sonnet, and
/// `opusplan` leaves the rest of the work to it; a gateway's own name says nothing.
fn ran_on_another(chosen: &str, ran: &str) -> bool {
    let chosen = chosen.strip_suffix("[1m]").unwrap_or(chosen);
    let named = |family: &&str| {
        chosen == *family || chosen.starts_with("claude-") && chosen.contains(*family)
    };
    let answers = match FAMILIES.into_iter().find(named) {
        Some("haiku") => ["haiku", "sonnet"],
        Some(family) => [family, family],
        None if chosen == "opusplan" => ["opus", "sonnet"],
        None => return false,
    };
    ran.starts_with("claude-") && !answers.iter().any(|family| ran.contains(family))
}

fn said_by_command(line: &str) -> Option<String> {
    let record: Value = serde_json::from_str(line).ok()?;
    let own = record.get("type").and_then(Value::as_str) == Some("user")
        && record.get("isSidechain") != Some(&Value::Bool(true));
    let said = record.pointer("/message/content").and_then(Value::as_str)?;
    own.then(|| said.to_string())
}

fn model_asked(command: &str) -> String {
    let args = command
        .strip_prefix("<command-name>/model</command-name>")
        .and_then(|rest| rest.split_once(ARGS))
        .and_then(|(_, args)| args.split('<').next())
        .unwrap_or_default()
        .trim();
    let named = |c: char| c.is_ascii_alphanumeric() || "._:@/[]-".contains(c);
    if args.chars().all(named) {
        args.to_string()
    } else {
        String::new()
    }
}

fn note(choices: &mut ClaudeSessionChoices, printed: &str, asked: &str) {
    let after = |leads: &[&str]| leads.iter().find_map(|lead| printed.strip_prefix(lead));
    if let Some(name) = after(&["Set model to ", "Model set to "]) {
        choices.model = model_named(name, asked);
        // Its menu sets a level along with the model: "… with low effort".
        if let Some(level) = name
            .split_once(" effort")
            .and_then(|(before, _)| before.split(' ').next_back())
        {
            choices.effort = Some(level.to_string());
        }
    } else if let Some(level) = after(&[
        "Set effort level to ",
        "Effort level set to ",
        "Effort set to ",
    ]) {
        let level: String = level.chars().take_while(char::is_ascii_lowercase).collect();
        // An older Claude names Ultracode here.
        if level == "ultracode" {
            choices.ultracode = Some(true);
        } else if !level.is_empty() {
            choices.effort = Some(level);
        }
    } else if printed.starts_with("Ultracode on") {
        choices.ultracode = Some(true);
    } else if printed.starts_with("Ultracode off") {
        choices.ultracode = Some(false);
    }
}

/// The model to ask for again: the name it was typed by, else the one its menu's
/// row goes by. None for a name that is only a label.
fn model_named(name: &str, asked: &str) -> Option<String> {
    if !asked.is_empty() {
        return Some(asked.to_string());
    }
    let name = name.trim_start_matches('`');
    if name.starts_with("Opus in plan mode") {
        return Some("opusplan".into());
    }
    if name.split('`').next()?.contains("(default)") {
        return Some("default".into());
    }
    let family = name.split([' ', '`']).next()?.to_ascii_lowercase();
    FAMILIES.contains(&family.as_str()).then_some(family)
}

#[cfg(test)]
#[path = "claude_session_choices_tests.rs"]
mod tests;
