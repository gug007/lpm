//! `lpm config validate [PROJECT|FILE]`: one file, or every file a project reads.

use super::places::{self, listing, Place, Source};
use super::{
    absolute_path, config_kind, lasting, local_root, source_report, validate_effective_project,
    ConfigKind, Report,
};
use crate::config::{self, Ctx};
use crate::error::{self, RunError};
use crate::style::Style;
use crate::term;
use crate::util::{print_json, shorten_home};
use serde_json::json;
use serde_norway::Value;
use std::io::IsTerminal;
use std::path::{Path, PathBuf};

pub(super) fn run(ctx: &Ctx, target: Option<&Path>, as_json: bool) -> Result<(), RunError> {
    let named = match target {
        Some(target) if target.is_file() || is_path(target) => {
            return one_file(ctx, target, as_json);
        }
        Some(target) => Some(target.to_string_lossy()),
        None => None,
    };
    let project = error::resolve_run_target(ctx, named.as_deref())?;
    whole_project(ctx, &project, as_json)
}

/// Whether it can only be meant as a file, there or not.
fn is_path(target: &Path) -> bool {
    let yaml = target
        .extension()
        .is_some_and(|ext| ext == "yml" || ext == "yaml");
    yaml || target.components().count() > 1 || target.is_absolute()
}

pub(super) fn file_report(ctx: &Ctx, path: &Path, source: &str) -> Report {
    let kind = config_kind(ctx, path);
    let mut report = source_report(ctx, path, kind, source);
    if kind == ConfigKind::Project && report.errors.is_empty() {
        validate_effective_project(ctx, path, &mut report);
    }
    report
}

/// The files a project reads besides its own, as far as they are there: its
/// original's, the repo's, the global one and the templates any of them extends.
fn files_beside(ctx: &Ctx, own: &Path) -> Vec<(&'static str, PathBuf)> {
    let doc = std::fs::read_to_string(own)
        .ok()
        .and_then(|text| serde_norway::from_str::<Value>(&text).ok())
        .unwrap_or_default();
    let mut files = Vec::new();
    if let Some(parent) = doc.get("parent_name").and_then(Value::as_str) {
        files.push(("original", ctx.project_path(parent)));
    }
    let root = doc
        .as_mapping()
        .and_then(|map| local_root(own, ConfigKind::Project, map));
    files.extend(root.map(|root| ("repo", root.join(".lpm.yml"))));
    files.push(("global", ctx.global_path()));
    let mut extended = config::extends_of(own);
    extended.extend(files.iter().flat_map(|(_, file)| config::extends_of(file)));
    for name in extended {
        let file = ctx.template_file(&name);
        if let Some(file) = file.filter(|file| files.iter().all(|(_, other)| other != file)) {
            files.push(("template", file));
        }
    }
    files.retain(|(_, file)| file.is_file());
    files
}

pub(super) fn print_errors(report: &Report, places: &[Place]) {
    print!("{}", listing(&term::stdout_style(), &report.errors, places));
    if !report.warnings.is_empty() {
        println!();
    }
    for warning in &report.warnings {
        println!("warning: {warning}");
    }
}

/// The error to end with, a blank line below the listing in a terminal.
pub(super) fn failed(message: &str, as_json: bool) -> RunError {
    if !as_json && std::io::stdout().is_terminal() {
        println!();
    }
    RunError::Internal(message.into())
}

fn verdict(valid: bool, as_json: bool) -> Result<(), RunError> {
    match valid {
        true => Ok(()),
        false => Err(failed("config validation failed", as_json)),
    }
}

pub(super) fn report_json(path: &Path, report: &Report, places: &[Place]) -> serde_json::Value {
    json!({
        "path": path,
        "valid": report.errors.is_empty(),
        "errors": report.errors,
        "places": places,
        "warnings": report.warnings,
    })
}

fn one_file(ctx: &Ctx, path: &Path, as_json: bool) -> Result<(), RunError> {
    let path = absolute_path(path)?;
    let text = std::fs::read_to_string(&path)
        .map_err(|e| RunError::NotFound(format!("{}: {e}", path.display())))?;
    let report = file_report(ctx, &path, &text);
    let mut sources = vec![Source::new(Some(&path), &text)];
    if config_kind(ctx, &path) == ConfigKind::Project {
        let others = files_beside(ctx, &path);
        sources.extend(others.iter().filter_map(|(_, file)| Source::read(file)));
    }
    let places = places::places(&report.errors, &sources);
    let valid = report.errors.is_empty();
    if as_json {
        print_json(&report_json(&path, &report, &places));
    } else if valid {
        println!("valid {}", path.display());
        for warning in &report.warnings {
            println!("warning: {warning}");
        }
    } else {
        print_errors(&report, &places);
    }
    verdict(valid, as_json)
}

struct Checked {
    layer: &'static str,
    file: PathBuf,
    report: Report,
    places: Vec<Place>,
}

/// Every file `project` reads, its own first. What is wrong only once they are put
/// together goes to the file it's written in.
fn check(ctx: &Ctx, project: &str) -> Result<Vec<Checked>, RunError> {
    let own = ctx.project_path(project);
    let mut files = vec![("project", own.clone())];
    files.extend(files_beside(ctx, &own));
    let mut checked = Vec::new();
    let mut sources = Vec::new();
    for (layer, file) in files {
        let text = std::fs::read_to_string(&file)
            .map_err(|e| RunError::Internal(format!("{}: {e}", file.display())))?;
        checked.push(Checked {
            layer,
            report: source_report(ctx, &file, config_kind(ctx, &file), &text),
            places: Vec::new(),
            file: file.clone(),
        });
        sources.push(Source::new(Some(&file), &text));
    }
    let unreadable = |c: &Checked| c.report.errors.iter().any(|e| e.starts_with("config: "));
    if checked[0].report.errors.is_empty() && !checked.iter().any(unreadable) {
        let mut together = Report::new();
        validate_effective_project(ctx, &own, &mut together);
        let known = |checked: &[Checked], error: &str| {
            let mut errors = checked.iter().flat_map(|c| &c.report.errors);
            errors.any(|e| lasting(e) == lasting(error))
        };
        for error in together.errors {
            if known(&checked, &error) {
                continue;
            }
            let place = places::places(std::slice::from_ref(&error), &sources).remove(0);
            let at = checked
                .iter()
                .position(|c| Some(&c.file) == place.file.as_ref());
            checked[at.unwrap_or(0)].report.errors.push(error);
        }
        checked[0].report.warnings.extend(together.warnings);
    }
    for (checked, source) in checked.iter_mut().zip(&sources) {
        checked.places = places::places(&checked.report.errors, std::slice::from_ref(source));
    }
    Ok(checked)
}

/// Each file with its result, then what is wrong in them.
fn shown(s: &Style, checked: &[Checked]) -> String {
    let width = checked.iter().map(|c| c.layer.len()).max().unwrap_or(0);
    let mut out = String::new();
    for c in checked {
        let mark = match c.report.errors.is_empty() {
            true => s.green("✓"),
            false => s.red("✗"),
        };
        let file = shorten_home(&c.file.to_string_lossy());
        out.push_str(&format!("  {mark} {:width$}   {file}\n", c.layer));
    }
    for c in checked {
        if !c.report.errors.is_empty() {
            out.push_str(&format!("\n{}", listing(s, &c.report.errors, &c.places)));
        }
    }
    for c in checked.iter().filter(|c| !c.report.warnings.is_empty()) {
        out.push_str(&format!(
            "\n{}\n",
            s.cyan(&shorten_home(&c.file.to_string_lossy()))
        ));
        for warning in &c.report.warnings {
            out.push_str(&format!("warning: {warning}\n"));
        }
    }
    out
}

fn whole_project(ctx: &Ctx, project: &str, as_json: bool) -> Result<(), RunError> {
    let checked = check(ctx, project)?;
    let valid = checked.iter().all(|c| c.report.errors.is_empty());
    if as_json {
        let files: Vec<_> = checked
            .iter()
            .map(|c| {
                let mut file = report_json(&c.file, &c.report, &c.places);
                file["layer"] = json!(c.layer);
                file
            })
            .collect();
        print_json(&json!({ "project": project, "valid": valid, "files": files }));
    } else {
        print!("{}", shown(&term::stdout_style(), &checked));
    }
    verdict(valid, as_json)
}

#[cfg(test)]
#[path = "validate_tests.rs"]
mod tests;
