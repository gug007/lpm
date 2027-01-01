//! Offering what another dev tool's file in the project folder runs (see
//! detect::other_tools) as the project's services, and adding them once the
//! user says yes.
use crate::config::{self, ServiceFull};
use crate::detect::other_tools::{self, ToolService};
use crate::rt::AppHandle;
use serde::Serialize;
use serde_json::{json, Value};
use std::collections::{BTreeMap, HashSet};
use tauri::Emitter;

/// What adopting a folder writes when its files say nothing to run.
const PLACEHOLDER: &str = "echo 'configure me'";

#[derive(Serialize, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct RepoSetup {
    pub file: String,
    pub tool: String,
    /// Only those the project doesn't run yet, named so they don't clash.
    pub services: Vec<SetupService>,
}

#[derive(Serialize, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct SetupService {
    pub name: String,
    pub cmd: String,
    pub cwd: String,
    pub port: Option<u16>,
    pub env: BTreeMap<String, String>,
}

/// The services another tool's file lists that the project doesn't run yet;
/// None when there's no such file, or nothing in it is new.
#[tauri::command(async)]
pub fn repo_setup_offer(name: String) -> Result<Option<RepoSetup>, String> {
    if config::is_global_project(&name) {
        return Ok(None);
    }
    let info = config::spawn_info(&name)?;
    if info.is_remote || info.root.is_empty() {
        return Ok(None);
    }
    let Some(setup) = other_tools::read(std::path::Path::new(&info.root)) else {
        return Ok(None);
    };
    let services = missing(setup.services, &info.services);
    Ok((!services.is_empty()).then(|| RepoSetup {
        file: setup.file.to_string(),
        tool: setup.tool.to_string(),
        services,
    }))
}

/// Adds the services `repo_setup_offer` lists, in place of the placeholder a
/// folder with nothing detected got, and names what it added.
#[tauri::command(async)]
pub fn add_repo_setup(app: AppHandle, name: String) -> Result<Vec<String>, String> {
    let Some(offer) = repo_setup_offer(name.clone())? else {
        return Ok(vec![]);
    };
    for s in &offer.services {
        crate::config_edit::save_service(&name, &s.name, &payload(s), None, None)?;
    }
    let info = config::spawn_info(&name)?;
    for (key, service) in &info.services {
        if service.cmd.trim() == PLACEHOLDER {
            crate::config_edit::delete_service(&name, key)?;
        }
    }
    let _ = app.emit("projects-changed", ());
    Ok(offer.services.into_iter().map(|s| s.name).collect())
}

fn payload(s: &SetupService) -> Value {
    let mut p = json!({ "cmd": s.cmd });
    if !s.cwd.is_empty() {
        p["cwd"] = json!(s.cwd);
    }
    if let Some(port) = s.port {
        p["port"] = json!(port);
    }
    if !s.env.is_empty() {
        p["env"] = json!(s.env);
    }
    p
}

fn same_folder(a: &str, b: &str) -> bool {
    let tidy = |p: &str| {
        p.trim()
            .trim_start_matches("./")
            .trim_end_matches('/')
            .to_string()
    };
    let (a, b) = (tidy(a), tidy(b));
    a == b || (a.is_empty() && b == ".") || (a == "." && b.is_empty())
}

/// The listed services no existing one already runs (same command, same
/// folder), renamed past the project's own names.
fn missing(
    listed: Vec<ToolService>,
    existing: &BTreeMap<String, ServiceFull>,
) -> Vec<SetupService> {
    let mut taken: HashSet<String> = existing.keys().cloned().collect();
    listed
        .into_iter()
        .filter(|s| {
            !existing
                .values()
                .any(|e| e.cmd.trim() == s.cmd.trim() && same_folder(&e.cwd, &s.cwd))
        })
        .map(|s| SetupService {
            name: free_name(s.name, &mut taken),
            cmd: s.cmd,
            cwd: s.cwd,
            port: s.port,
            env: s.env,
        })
        .collect()
}

fn free_name(base: String, taken: &mut HashSet<String>) -> String {
    let name = if taken.contains(&base) {
        (2..)
            .map(|n| format!("{base}-{n}"))
            .find(|candidate| !taken.contains(candidate))
            .expect("an unbounded sequence of candidates always has a free one")
    } else {
        base
    };
    taken.insert(name.clone());
    name
}

#[cfg(test)]
mod tests {
    use super::*;

    fn listed(name: &str, cmd: &str, cwd: &str) -> ToolService {
        ToolService {
            name: name.into(),
            cmd: cmd.into(),
            cwd: cwd.into(),
            port: None,
            env: BTreeMap::new(),
        }
    }

    fn existing(pairs: &[(&str, &str, &str)]) -> BTreeMap<String, ServiceFull> {
        pairs
            .iter()
            .map(|(name, cmd, cwd)| {
                (
                    name.to_string(),
                    ServiceFull {
                        cmd: cmd.to_string(),
                        cwd: cwd.to_string(),
                        ..Default::default()
                    },
                )
            })
            .collect()
    }

    #[test]
    fn leaves_out_what_the_project_already_runs_and_renames_past_its_names() {
        let have = existing(&[("web", "npm run dev", ""), ("api", "go run .", "api")]);
        let offer = missing(
            vec![
                listed("web", "npm run dev", "."),
                listed("api", "bundle exec rails s", "api"),
                listed("worker", "go run .", "./api/"),
                listed("docs", "npm run docs", "docs"),
            ],
            &have,
        );
        let got: Vec<(&str, &str)> = offer
            .iter()
            .map(|s| (s.name.as_str(), s.cmd.as_str()))
            .collect();
        assert_eq!(
            got,
            vec![("api-2", "bundle exec rails s"), ("docs", "npm run docs")]
        );
    }

    #[test]
    fn writes_only_the_fields_it_has() {
        let mut s = SetupService {
            name: "web".into(),
            cmd: "npm run dev".into(),
            cwd: String::new(),
            port: None,
            env: BTreeMap::new(),
        };
        assert_eq!(payload(&s), json!({ "cmd": "npm run dev" }));
        s.cwd = "apps/web".into();
        s.port = Some(3000);
        s.env.insert("DEBUG".into(), "1".into());
        assert_eq!(
            payload(&s),
            json!({ "cmd": "npm run dev", "cwd": "apps/web", "port": 3000, "env": { "DEBUG": "1" } })
        );
    }
}
