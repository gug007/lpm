// The scan as the MCP servers view shows it: one row per name in each group
// (this project, global), with the agents it works in, whether it's on, what
// its switch changes, and the one problem worth saying.
use super::def::{detail, literal_secret, Agent, Def, Group, Scope, Transport, Val};
use super::found::{Found, Scan};
use super::places::Places;
use serde::Serialize;
use std::collections::BTreeMap;

#[derive(Serialize, Clone, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Problem {
    /// `unreadable`, `missing`, `approval`, `trust`, `differs`, `accounts`,
    /// `secret`, `shadowed` or `twice`.
    pub kind: &'static str,
    pub text: String,
    /// `approval`: refused in Claude Code, rather than not answered yet.
    #[serde(skip_serializing_if = "std::ops::Not::not")]
    pub turned_down: bool,
    /// `missing`: the program that isn't on this computer, as the file names it.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub program: Option<String>,
}

#[derive(Serialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct AgentState {
    pub agent: Agent,
    pub on: bool,
    /// Its switch changes every project, not just this one.
    pub everywhere: bool,
    pub scope: Scope,
}

#[derive(Serialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct Source {
    pub id: String,
    pub agent: Agent,
    pub scope: Scope,
    pub account: String,
    pub path: String,
    pub on: bool,
    pub fingerprint: String,
}

#[derive(Serialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct Row {
    /// `<group>:<name>`.
    pub key: String,
    pub name: String,
    pub group: Group,
    pub transport: Option<Transport>,
    pub detail: String,
    pub env_keys: Vec<String>,
    pub header_keys: Vec<String>,
    pub on: bool,
    pub switchable: bool,
    /// The switch changes every project (Codex only, which has no per-project
    /// switch), not just this one.
    pub everywhere: bool,
    pub agents: Vec<AgentState>,
    pub sources: Vec<Source>,
    pub problem: Option<Problem>,
    /// The form can change it; false for a kind of server lpm doesn't model.
    pub editable: bool,
}

pub fn row_key(group: Group, name: &str) -> String {
    format!("{}:{name}", group.id())
}

pub fn parse_key(key: &str) -> Result<(Group, &str), String> {
    match key.split_once(':') {
        Some(("project", name)) => Ok((Group::Project, name)),
        Some(("global", name)) => Ok((Group::Global, name)),
        _ => Err("That server isn't there any more.".into()),
    }
}

pub fn sources_of<'a>(scan: &'a Scan, key: &'a str) -> Result<Vec<&'a Found>, String> {
    let (group, name) = parse_key(key)?;
    Ok(scan
        .named(name)
        .filter(|f| f.scope.group() == group)
        .collect())
}

/// What a switch changes when flipped: the agent's own sources when one is
/// named; else every source switched per project, or (when none is) the
/// Codex ones, whose switch covers every project.
pub fn switch_targets<'a>(sources: &[&'a Found], agent: Option<Agent>) -> Vec<&'a Found> {
    let mine: Vec<&Found> = sources
        .iter()
        .copied()
        .filter(|f| agent.is_none_or(|a| f.agent == a) && f.switchable())
        .collect();
    if agent.is_some() {
        return mine;
    }
    let here: Vec<&Found> = mine.iter().copied().filter(|f| f.per_project).collect();
    if here.is_empty() {
        mine
    } else {
        here
    }
}

fn sorted(vals: &[(String, Val)]) -> Vec<(String, String)> {
    let mut v: Vec<(String, String)> = vals
        .iter()
        .map(|(k, v)| (k.to_lowercase(), v.text()))
        .collect();
    v.sort();
    v
}

/// The same server, however each agent writes it down.
pub fn same(a: &Def, b: &Def) -> bool {
    a.transport == b.transport
        && a.command == b.command
        && a.args == b.args
        && a.url == b.url
        && sorted(&a.env) == sorted(&b.env)
        && sorted(&a.headers) == sorted(&b.headers)
}

/// The definition the row shows and the form edits: Claude Code's, which can
/// say anything Codex can, else Codex's.
pub fn main_def<'a>(sources: &[&'a Found]) -> Option<&'a Found> {
    sources
        .iter()
        .copied()
        .find(|f| f.agent == Agent::Claude && f.def.is_ok())
        .or_else(|| sources.iter().copied().find(|f| f.def.is_ok()))
}

fn raw_detail(f: &Found) -> String {
    let get = |k: &str| {
        f.raw
            .get(k)
            .and_then(|v| v.as_str())
            .unwrap_or("")
            .to_string()
    };
    let url = get("url");
    if url.is_empty() {
        get("command")
    } else {
        url
    }
}

fn and_list(names: &[String]) -> String {
    match names {
        [] => String::new(),
        [one] => one.clone(),
        [rest @ .., last] => format!("{} and {last}", rest.join(", ")),
    }
}

/// Where a server isn't what the row and the form show: the Claude Code accounts
/// by name, and Codex. A save writes over each of them, so none goes unnamed.
fn differs_in(main: &Def, sources: &[&Found], places: &Places) -> Option<String> {
    let other: Vec<&&Found> = sources
        .iter()
        .filter(|f| f.def.as_ref().is_ok_and(|d| !same(d, main)))
        .collect();
    let mut accounts: Vec<String> = Vec::new();
    for f in other.iter().filter(|f| f.agent == Agent::Claude) {
        let name = places.account_name(&f.account);
        if !name.is_empty() && !accounts.contains(&name) {
            accounts.push(name);
        }
    }
    let mut parts = Vec::new();
    if !accounts.is_empty() {
        let noun = if accounts.len() == 1 {
            "account"
        } else {
            "accounts"
        };
        parts.push(format!("the Claude Code {noun} {}", and_list(&accounts)));
    }
    if other.iter().any(|f| f.agent == Agent::Codex) {
        parts.push(Agent::Codex.label().to_string());
    }
    (!parts.is_empty()).then(|| parts.join(" and in "))
}

fn problem(sources: &[&Found], shadowed_by_project: bool, places: &Places) -> Option<Problem> {
    let p = |kind, text: String| {
        Some(Problem {
            kind,
            text,
            turned_down: false,
            program: None,
        })
    };
    if let Some(f) = sources.iter().find(|f| f.def.is_err()) {
        let why = f.def.as_ref().err().cloned().unwrap_or_default();
        return p(
            "unreadable",
            format!("{why}, so it can only be switched or removed here."),
        );
    }
    if let Some(program) = super::program::missing(sources, places) {
        let (state, way_out) = match program.contains(['/', '\\']) {
            true => ("isn't there", "Check the command."),
            false => ("isn't installed", "Install it, or change the command."),
        };
        return Some(Problem {
            kind: "missing",
            text: format!("{program} {state}, so no agent can start this server. {way_out}"),
            turned_down: false,
            program: Some(program),
        });
    }
    let claude_scopes: Vec<Scope> = sources
        .iter()
        .filter(|f| f.agent == Agent::Claude)
        .map(|f| f.scope)
        .fold(Vec::new(), |mut v, s| {
            if !v.contains(&s) {
                v.push(s);
            }
            v
        });
    if claude_scopes.len() > 1 {
        return p(
            "twice",
            "Claude Code has it both in .mcp.json and just for you here; yours is the one it uses."
                .into(),
        );
    }
    if let Some(f) = sources.iter().find(|f| f.problem.is_some()) {
        return Some(Problem {
            kind: if f.pending { "approval" } else { "trust" },
            text: f.problem.clone().unwrap_or_default(),
            turned_down: f.rejected,
            program: None,
        });
    }
    let main = main_def(sources).and_then(|f| f.def.as_ref().ok());
    if let Some(main) = main {
        if let Some(elsewhere) = differs_in(main, sources, places) {
            return p("differs", format!("Set up differently in {elsewhere}."));
        }
    }
    let user_accounts = sources
        .iter()
        .filter(|f| f.agent == Agent::Claude && f.scope != Scope::Project)
        .count();
    if user_accounts > 0 && user_accounts < places.claude_accounts.len() {
        return p(
            "accounts",
            "Only in some of your Claude Code accounts. Save it to add it to all of them.".into(),
        );
    }
    if shadowed_by_project {
        return p(
            "shadowed",
            "This project has its own server with this name, which runs instead.".into(),
        );
    }
    if let Some(key) = main.and_then(literal_secret) {
        return p(
            "secret",
            format!("{key} is written in the file as plain text."),
        );
    }
    None
}

pub fn rows(scan: &Scan, places: &Places) -> Vec<Row> {
    let mut groups: BTreeMap<(u8, String, String), Vec<&Found>> = BTreeMap::new();
    for f in &scan.found {
        let order = if f.scope.group() == Group::Project {
            0
        } else {
            1
        };
        groups
            .entry((order, f.name.to_lowercase(), f.name.clone()))
            .or_default()
            .push(f);
    }
    let in_project: Vec<(Agent, &str)> = scan
        .found
        .iter()
        .filter(|f| f.scope.group() == Group::Project)
        .map(|f| (f.agent, f.name.as_str()))
        .collect();
    groups
        .into_values()
        .map(|sources| {
            let first = sources[0];
            let group = first.scope.group();
            let main = main_def(&sources);
            let def = main.and_then(|f| f.def.as_ref().ok());
            let targets = switch_targets(&sources, None);
            let mut agents: Vec<AgentState> = Vec::new();
            for f in &sources {
                match agents.iter_mut().find(|a| a.agent == f.agent) {
                    Some(a) => a.on &= f.on,
                    None => agents.push(AgentState {
                        agent: f.agent,
                        on: f.on,
                        everywhere: !f.per_project,
                        scope: f.scope,
                    }),
                }
            }
            agents.sort_by_key(|a| a.agent);
            let shadowed = group == Group::Global
                && sources
                    .iter()
                    .any(|f| in_project.contains(&(f.agent, f.name.as_str())));
            Row {
                key: row_key(group, &first.name),
                name: first.name.clone(),
                group,
                transport: def.map(|d| d.transport),
                detail: def.map(detail).unwrap_or_else(|| raw_detail(first)),
                env_keys: def
                    .map(|d| d.env.iter().map(|(k, _)| k.clone()).collect())
                    .unwrap_or_default(),
                header_keys: def
                    .map(|d| d.headers.iter().map(|(k, _)| k.clone()).collect())
                    .unwrap_or_default(),
                on: if targets.is_empty() {
                    sources.iter().all(|f| f.on)
                } else {
                    targets.iter().all(|f| f.on)
                },
                switchable: !targets.is_empty(),
                everywhere: !targets.is_empty() && targets.iter().all(|f| !f.per_project),
                problem: problem(&sources, shadowed, places),
                editable: sources.iter().all(|f| f.def.is_ok()),
                sources: sources
                    .iter()
                    .map(|f| Source {
                        id: f.id(),
                        agent: f.agent,
                        scope: f.scope,
                        account: f.account.clone(),
                        path: f.path.to_string_lossy().into_owned(),
                        on: f.on,
                        fingerprint: f.fingerprint(),
                    })
                    .collect(),
                agents,
            }
        })
        .collect()
}
