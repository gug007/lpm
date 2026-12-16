// Adding, changing, removing and switching servers across the agents' files.
// Each change first checks every definition it touches is still as the form
// loaded it, so an edit made elsewhere meanwhile is never overwritten: it
// fails with "modified" and the form reads it again.
use super::def::{is_server_name, Agent, Group, Scope};
use super::form::{build, ServerInput};
use super::found::{Found, Scan};
use super::list::{main_def, parse_key, sources_of, switch_targets};
use super::places::Places;
use super::{claude, codex};
use std::collections::BTreeMap;

pub fn scan(places: &Places) -> Scan {
    let mut out = Scan::default();
    claude::scan(places, &mut out);
    codex::scan(places, &mut out);
    out
}

/// Refuses unless every definition is as loaded, and nothing was added.
fn check_base(sources: &[&Found], base: &BTreeMap<String, String>) -> Result<(), String> {
    for f in sources {
        if base.get(&f.id()) != Some(&f.fingerprint()) {
            return Err("modified".into());
        }
    }
    if base.keys().any(|id| !sources.iter().any(|f| &f.id() == id)) {
        return Err("modified".into());
    }
    Ok(())
}

fn scope_for(agent: Agent, group: Group, private: bool) -> Result<Scope, String> {
    match (agent, group, private) {
        (_, Group::Global, _) => Ok(Scope::User),
        (Agent::Claude, Group::Project, true) => Ok(Scope::Local),
        (Agent::Codex, Group::Project, true) => {
            Err("Codex has no servers kept just for you in one project; turn Codex off, or share it with the project.".into())
        }
        (_, Group::Project, false) => Ok(Scope::Project),
    }
}

pub fn save(places: &Places, input: &ServerInput) -> Result<(), String> {
    let name = input.name.trim();
    let scan = scan(places);
    let previous: Vec<&Found> = match &input.previous {
        Some(key) => sources_of(&scan, key)?,
        None => Vec::new(),
    };
    let old_name = previous.first().map(|f| f.name.as_str());
    let renamed = old_name != Some(name);
    if renamed && !is_server_name(name) {
        return Err("Use letters, digits, - and _ in the name.".into());
    }
    if input.agents.is_empty() {
        return Err("Pick at least one agent.".into());
    }
    if input.group == Group::Project && places.root.is_none() {
        return Err("Open a project to add a server to it.".into());
    }
    if input.private && input.group != Group::Project {
        return Err("Only a server in this project can be kept just for you.".into());
    }
    if input.previous.is_some() {
        if previous.is_empty() {
            return Err("modified".into());
        }
        check_base(&previous, &input.base)?;
    }
    let old = main_def(&previous).and_then(|f| f.def.as_ref().ok());
    let def = build(input, old)?;
    let mut targets: Vec<(Agent, Scope)> = Vec::new();
    for agent in &input.agents {
        let scope = scope_for(*agent, input.group, input.private)?;
        if *agent == Agent::Codex {
            if let Some(why) = codex::unsupported(&def) {
                return Err(why);
            }
        }
        if !targets.contains(&(*agent, scope)) {
            targets.push((*agent, scope));
        }
    }
    let taken = |agent: Agent, scope: Scope| {
        scan.found.iter().any(|f| {
            f.agent == agent
                && f.scope == scope
                && f.name == name
                && !previous.iter().any(|p| std::ptr::eq(*p, f))
        })
    };
    if let Some((agent, _)) = targets.iter().find(|(a, s)| taken(*a, *s)) {
        return Err(format!(
            "{} already has a server named {name} there.",
            agent.label()
        ));
    }
    let base = if renamed {
        BTreeMap::new()
    } else {
        input.base.clone()
    };
    for (agent, scope) in &targets {
        match agent {
            Agent::Claude => claude::upsert(places, *scope, name, &def, &base)?,
            Agent::Codex => codex::upsert(places, *scope, name, &def, &base)?,
        }
    }
    for f in &previous {
        if renamed || !targets.contains(&(f.agent, f.scope)) {
            remove_one(places, f, input.base.get(&f.id()))?;
        }
    }
    let had_project = previous
        .iter()
        .any(|f| f.agent == Agent::Claude && f.scope == Scope::Project && !f.pending);
    if targets.contains(&(Agent::Claude, Scope::Project)) && (renamed || !had_project) {
        claude::approve(places, name)?;
    }
    Ok(())
}

fn remove_one(places: &Places, f: &Found, expected: Option<&String>) -> Result<(), String> {
    match f.agent {
        Agent::Claude => claude::remove(places, f, expected),
        Agent::Codex => codex::remove(f, expected),
    }
}

pub fn remove(places: &Places, key: &str, base: &BTreeMap<String, String>) -> Result<(), String> {
    let scan = scan(places);
    let sources = sources_of(&scan, key)?;
    if sources.is_empty() {
        return Ok(());
    }
    check_base(&sources, base)?;
    for f in &sources {
        remove_one(places, f, base.get(&f.id()))?;
    }
    Ok(())
}

pub fn set_enabled(
    places: &Places,
    key: &str,
    on: bool,
    agent: Option<Agent>,
) -> Result<(), String> {
    let (_, name) = parse_key(key)?;
    let scan = scan(places);
    let sources = sources_of(&scan, key)?;
    let targets = switch_targets(&sources, agent);
    if targets.is_empty() {
        return Err(if places.root.is_none() {
            "Open a project to switch it off there.".into()
        } else {
            "That server isn't there any more.".into()
        });
    }
    let claude: Vec<&&Found> = targets
        .iter()
        .filter(|f| f.agent == Agent::Claude)
        .collect();
    if !claude.is_empty() {
        claude::set_disabled(places, name, !on)?;
        if on && claude.iter().any(|f| f.pending) {
            claude::approve(places, name)?;
        }
    }
    for f in targets.iter().filter(|f| f.agent == Agent::Codex) {
        codex::set_enabled(f, on)?;
    }
    Ok(())
}
