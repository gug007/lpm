//! Which projects take their actions from a template, and putting it into or out
//! of their configs. A copy that has it from the project it was made from isn't
//! counted apart: that project's config is the one that names it.
use super::{
    build_base_layer, check, global_path, load_actions_yaml, peek_parent, project_display_name,
    project_names, project_order, project_path, repo_actions_yaml, template_actions_path,
    write_config_file, ActionsYaml,
};
use serde::Serialize;
use serde_norway::{Mapping, Value};
use std::collections::BTreeSet;
use std::path::PathBuf;

const KEY: &str = "extends";
/// The keys a new `extends` line goes under.
const HEAD: &[&str] = &["name", "label", "root", "ssh", "parent_name"];

#[derive(Serialize, Clone, Copy, PartialEq, Debug)]
#[serde(rename_all = "lowercase")]
pub enum Through {
    /// Its own config names the template.
    Config,
    /// Its folder's `.lpm.yml` does. lpm leaves that file as it is.
    Repo,
}

#[derive(Serialize)]
pub struct TemplateProject {
    pub name: String,
    pub label: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub uses: Option<Through>,
    /// The actions it wouldn't have any more without the template.
    #[serde(skip_serializing_if = "Vec::is_empty")]
    pub loses: Vec<String>,
}

#[derive(Serialize)]
pub struct TemplateUse {
    pub projects: Vec<TemplateProject>,
    /// The global config names it, which gives it to every project.
    pub global: bool,
}

pub fn usage(template: &str) -> TemplateUse {
    let hidden = crate::project_archive::hidden_names();
    let adds = std::fs::read_to_string(template_actions_path(template).unwrap_or_default())
        .map(|text| actions_of(&text))
        .unwrap_or_default();
    let projects = in_sidebar_order(project_names())
        .into_iter()
        .filter_map(|name| {
            let uses = through(&name, template);
            if uses.is_none() && (hidden.contains(&name) || peek_parent(&name).is_some()) {
                return None;
            }
            let loses = match uses {
                Some(_) => lost(&adds, &keys_without(&name, template)),
                None => Vec::new(),
            };
            Some(TemplateProject {
                label: project_display_name(&name),
                name,
                uses,
                loses,
            })
        })
        .collect();
    let global = std::fs::read_to_string(global_path()).is_ok_and(|text| names(&text, template));
    TemplateUse { projects, global }
}

/// Puts the template into a project's own config, or takes it out. False when it
/// was that way already.
pub fn set(project: &str, template: &str, on: bool) -> Result<bool, String> {
    let path = project_path(project);
    let text = std::fs::read_to_string(&path).map_err(|e| e.to_string())?;
    match with_template(&text, template, on)? {
        Some(text) => write_config_file(&path, &text).map(|_| true),
        None => Ok(false),
    }
}

/// Configs changed together: `undo` puts them back as they were.
#[derive(Default, Debug)]
pub struct Detached(Vec<(PathBuf, String)>);

impl Detached {
    pub fn any(&self) -> bool {
        !self.0.is_empty()
    }

    pub fn undo(self) {
        for (path, text) in self.0 {
            let _ = write_config_file(&path, &text);
        }
    }
}

/// Takes the template out of every config that names it, or out of none: the
/// error says whose config held it back.
pub fn detach_everywhere(template: &str) -> Result<Detached, String> {
    let mut files: Vec<(String, PathBuf)> = project_names()
        .into_iter()
        .map(|name| {
            let whose = format!("{}'s config", project_display_name(&name));
            (whose, project_path(&name))
        })
        .collect();
    files.push(("The global config".into(), global_path()));
    detach(&files, template)
}

fn detach(files: &[(String, PathBuf)], template: &str) -> Result<Detached, String> {
    let mut changes = Vec::new();
    for (whose, path) in files {
        let Ok(text) = std::fs::read_to_string(path) else {
            continue;
        };
        if !names(&text, template) {
            continue;
        }
        match with_template(&text, template, false) {
            Ok(Some(without)) => changes.push((whose, path, text, without)),
            Ok(None) => {}
            Err(e) => return Err(held_back(whose, &e)),
        }
    }
    let mut done = Detached::default();
    for (whose, path, text, without) in changes {
        if let Err(e) = write_config_file(path, &without) {
            done.undo();
            return Err(held_back(whose, &e));
        }
        done.0.push((path.clone(), text));
    }
    Ok(done)
}

fn held_back(whose: &str, reason: &str) -> String {
    format!("{whose} couldn't be changed, so the template is still there. {reason}")
}

fn in_sidebar_order(names: Vec<String>) -> Vec<String> {
    let order = project_order();
    let mut names = names;
    names.sort_by_key(|n| order.iter().position(|o| o == n).unwrap_or(usize::MAX));
    names
}

fn through(project: &str, template: &str) -> Option<Through> {
    if std::fs::read_to_string(project_path(project)).is_ok_and(|text| names(&text, template)) {
        return Some(Through::Config);
    }
    let (_, _, repo) = repo_actions_yaml(project)?;
    repo.extends
        .iter()
        .any(|t| t == template)
        .then_some(Through::Repo)
}

/// Whether a config names the template. One that can't be read as YAML counts
/// when its text does, so deleting the template can say what is in the way.
fn names(text: &str, template: &str) -> bool {
    if serde_norway::from_str::<Value>(text).is_err() {
        return text.contains(KEY) && text.contains(template);
    }
    check::extends_of(text).iter().any(|t| t == template)
}

/// The actions a template holds, in its own order: their keys and the names
/// people know them by.
fn actions_of(text: &str) -> Vec<(String, String)> {
    let Ok(Value::Mapping(root)) = serde_norway::from_str::<Value>(text) else {
        return Vec::new();
    };
    ["actions", "terminals"]
        .iter()
        .filter_map(|section| root.get(*section)?.as_mapping())
        .flatten()
        .filter_map(|(key, def)| {
            let key = key.as_str()?.to_string();
            let label = def
                .get("label")
                .and_then(Value::as_str)
                .unwrap_or("")
                .trim();
            let plain = !label.is_empty() && !label.contains("$(") && !label.contains("{{");
            let shown = if plain {
                label.to_string()
            } else {
                key.clone()
            };
            Some((key, shown))
        })
        .collect()
}

fn lost(adds: &[(String, String)], left: &BTreeSet<String>) -> Vec<String> {
    adds.iter()
        .filter(|(key, _)| !left.contains(key))
        .map(|(_, shown)| shown.clone())
        .collect()
}

/// Every action a project still has when nothing gives it `template`.
fn keys_without(project: &str, template: &str) -> BTreeSet<String> {
    let layers = [
        load_actions_yaml(&project_path(project)),
        peek_parent(project).and_then(|p| load_actions_yaml(&project_path(&p))),
        repo_actions_yaml(project).map(|(_, _, y)| y),
        load_actions_yaml(&global_path()),
    ];
    let mut keys = BTreeSet::new();
    for layer in layers.into_iter().flatten() {
        let others = layer.extends.iter().filter(|t| *t != template);
        let from: Vec<ActionsYaml> = others
            .filter_map(|t| load_actions_yaml(&template_actions_path(t)?))
            .collect();
        for y in from.iter().chain([&layer]) {
            keys.extend(build_base_layer(y).into_keys());
        }
    }
    keys
}

/// A config's text with the template in or out of its `extends`, or None when
/// it's that way already. Nothing else in it changes.
fn with_template(text: &str, template: &str, on: bool) -> Result<Option<String>, String> {
    let mut doc: Value = serde_norway::from_str(text).map_err(|e| e.to_string())?;
    let map = doc
        .as_mapping_mut()
        .ok_or_else(|| "The config file isn't valid.".to_string())?;
    let was = check::extends_of(text);
    if was.iter().any(|t| t == template) == on {
        return Ok(None);
    }
    let mut refs: Vec<String> = was.into_iter().filter(|t| t != template).collect();
    if on {
        refs.push(template.to_string());
    }
    if refs.is_empty() {
        map.shift_remove(KEY);
        return crate::yamlsplice::render(text, &doc).map(Some);
    }
    let old = map.clone();
    let list = Value::Sequence(refs.iter().map(|t| Value::String(t.clone())).collect());
    if old.contains_key(KEY) {
        map.insert(KEY.into(), list);
    } else {
        *map = under_head(std::mem::take(map), list);
    }
    let holds = |out: &String| serde_norway::from_str::<Value>(out).is_ok_and(|v| v == doc);
    let out = crate::yamlsplice::render(text, &doc)?;
    let one_line = match line_of(text) {
        Some(rest) if rest.trim().is_empty() || rest.trim().starts_with('#') => None,
        rest => Some(rest.map_or("", trailing_comment)),
    };
    let tidy = match one_line {
        Some(comment) => {
            crate::yamlsplice::edit_entry(&out, doc.as_mapping().unwrap_or(&old), KEY, |body| {
                let eol = if body.ends_with("\r\n") { "\r\n" } else { "\n" };
                Some(format!(
                    "{KEY}: [{}]{}{eol}",
                    refs.join(", "),
                    comment.trim_end()
                ))
            })
        }
        None => crate::yamlsplice::edit_entry(text, &old, KEY, |body| {
            Some(relisted(body, template, on))
        }),
    };
    Ok(Some(tidy.filter(holds).unwrap_or(out)))
}

/// The comment ending a line, with the space in front of it.
fn trailing_comment(line: &str) -> &str {
    line.find(" #")
        .map_or("", |at| &line[line[..at].trim_end().len()..])
}

/// A new `extends` goes under what says which project this is.
fn under_head(map: Mapping, list: Value) -> Mapping {
    let mut entries: Vec<(Value, Value)> = map.into_iter().collect();
    let at = entries
        .iter()
        .rposition(|(k, _)| k.as_str().is_some_and(|k| HEAD.contains(&k)))
        .map_or(0, |i| i + 1);
    entries.insert(at, (KEY.into(), list));
    entries.into_iter().collect()
}

/// What follows `extends:` on its line.
fn line_of(text: &str) -> Option<&str> {
    text.lines()
        .find_map(|line| line.strip_prefix(KEY)?.trim_start().strip_prefix(':'))
}

/// The lines of a list written one name to a line, with the template's added
/// at the end or left out.
fn relisted(body: &str, template: &str, on: bool) -> String {
    let named = |line: &str| {
        let item = line.trim().strip_prefix('-')?.trim();
        let item = item.split(" #").next()?.trim();
        Some(item.trim_matches(['"', '\'']) == template)
    };
    if !on {
        let lines = body.split_inclusive('\n');
        return lines.filter(|line| named(line) != Some(true)).collect();
    }
    let last = body.lines().rfind(|line| named(line).is_some());
    let pad = last.map_or("  ", |line| &line[..line.len() - line.trim_start().len()]);
    let eol = if body.contains("\r\n") { "\r\n" } else { "\n" };
    let end = if body.ends_with('\n') { "" } else { eol };
    format!("{body}{end}{pad}- {template}{eol}")
}

#[cfg(test)]
#[path = "template_use_tests.rs"]
mod tests;
