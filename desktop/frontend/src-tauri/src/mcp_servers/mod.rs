//! The MCP servers Claude Code and Codex start, read from and written to their
//! own settings files: listed per project and globally, added, edited,
//! removed, and switched off with each agent's own switch. Values written in
//! those files can be API keys: the list carries only their names, the edit
//! form learns only that a value is there, and no message or log quotes one.
//! Projects on an SSH host aren't covered yet.
mod claude;
mod codex;
mod codex_def;
mod def;
mod form;
mod found;
mod list;
mod places;
mod program;
mod save;

pub use def::Agent;
pub use form::{Form, ServerInput};
pub use list::Row;

use crate::rt::AppHandle;
use serde::Serialize;
use std::collections::BTreeMap;
use std::path::PathBuf;
use tauri::Emitter;

pub const CHANGED_EVENT: &str = "mcp-servers-changed";

#[derive(Serialize, Clone, Debug, Default)]
#[serde(rename_all = "camelCase")]
pub struct McpServers {
    /// A project is open, so the list has its own servers and switches.
    pub has_project: bool,
    /// Why the project's servers can't be managed here, when they can't.
    pub unsupported: Option<String>,
    pub servers: Vec<Row>,
    /// A sentence per settings file that couldn't be read.
    pub errors: Vec<String>,
    pub claude_trusted: bool,
    pub codex_trusted: bool,
}

fn place(project: &str) -> Result<Result<places::Places, String>, String> {
    let Some(p) = crate::lpm_commands::project_place(project)? else {
        return Ok(Ok(places::for_root(None)));
    };
    if p.ssh.is_some() {
        return Ok(Err(
            "This project is on another computer over SSH. Its MCP servers aren't managed here yet.".into(),
        ));
    }
    Ok(Ok(places::for_root(Some(PathBuf::from(p.root)))))
}

fn places_for(project: &str) -> Result<places::Places, String> {
    place(project)?
}

fn listed(places: &places::Places) -> McpServers {
    let scan = save::scan(places);
    McpServers {
        has_project: places.root.is_some(),
        unsupported: None,
        servers: list::rows(&scan, places),
        errors: scan.errors,
        claude_trusted: scan.claude_trusted,
        codex_trusted: scan.codex_trusted,
    }
}

pub fn list(project: &str) -> Result<McpServers, String> {
    match place(project)? {
        Ok(places) => Ok(listed(&places)),
        Err(why) => Ok(McpServers {
            has_project: true,
            unsupported: Some(why),
            ..Default::default()
        }),
    }
}

pub fn get(project: &str, key: &str) -> Result<Form, String> {
    let places = places_for(project)?;
    let scan = save::scan(&places);
    let sources = list::sources_of(&scan, key)?;
    if sources.is_empty() {
        return Err("That server isn't there any more.".into());
    }
    form::form(&sources)
}

fn changed(app: &AppHandle, project: &str, places: &places::Places) -> McpServers {
    let _ = app.emit(CHANGED_EVENT, project);
    listed(places)
}

pub fn save_server(
    app: &AppHandle,
    project: &str,
    server: &ServerInput,
) -> Result<McpServers, String> {
    let places = places_for(project)?;
    save::save(&places, server)?;
    Ok(changed(app, project, &places))
}

pub fn remove_server(
    app: &AppHandle,
    project: &str,
    key: &str,
    base: &BTreeMap<String, String>,
) -> Result<McpServers, String> {
    let places = places_for(project)?;
    save::remove(&places, key, base)?;
    Ok(changed(app, project, &places))
}

pub fn set_server_enabled(
    app: &AppHandle,
    project: &str,
    key: &str,
    on: bool,
    agent: Option<Agent>,
) -> Result<McpServers, String> {
    let places = places_for(project)?;
    save::set_enabled(&places, key, on, agent)?;
    Ok(changed(app, project, &places))
}

#[tauri::command(async)]
pub fn list_mcp_servers(project: String) -> Result<McpServers, String> {
    list(&project)
}

#[tauri::command(async)]
pub fn get_mcp_server(project: String, key: String) -> Result<Form, String> {
    get(&project, &key)
}

#[tauri::command(async)]
pub fn save_mcp_server(
    app: AppHandle,
    project: String,
    server: ServerInput,
) -> Result<McpServers, String> {
    save_server(&app, &project, &server)
}

#[tauri::command(async)]
pub fn remove_mcp_server(
    app: AppHandle,
    project: String,
    key: String,
    base: BTreeMap<String, String>,
) -> Result<McpServers, String> {
    remove_server(&app, &project, &key, &base)
}

#[tauri::command(async)]
pub fn set_mcp_server_enabled(
    app: AppHandle,
    project: String,
    key: String,
    on: bool,
    agent: Option<Agent>,
) -> Result<McpServers, String> {
    set_server_enabled(&app, &project, &key, on, agent)
}

#[cfg(test)]
#[path = "tests.rs"]
mod tests;

#[cfg(test)]
#[path = "tests_accounts.rs"]
mod tests_accounts;

#[cfg(test)]
#[path = "tests_program.rs"]
mod tests_program;

#[cfg(test)]
#[path = "tests_codex.rs"]
mod tests_codex;
