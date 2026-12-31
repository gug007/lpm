// Templates + AI-instruction files — port of desktop/templates.go and the
// instruction R/W in desktop/aigen.go. DEFERRED: save_template's
// ValidateTemplateRefs (needs the unported extends/template-resolution graph)
// — we validate YAML syntax only.
use crate::config;
use crate::config::template_use::{self, TemplateUse};
use crate::rt::AppHandle;
use serde::Serialize;
use std::io::ErrorKind;
use tauri::Emitter;

#[derive(Serialize)]
pub struct TemplateInfo {
    pub name: String,
    pub path: String,
}

fn template_file(name: &str) -> Option<std::path::PathBuf> {
    for ext in ["yml", "yaml"] {
        let p = config::templates_dir().join(format!("{name}.{ext}"));
        if p.exists() {
            return Some(p);
        }
    }
    None
}

#[tauri::command]
pub fn list_templates() -> Result<Vec<TemplateInfo>, String> {
    let dir = config::templates_dir();
    let entries = match std::fs::read_dir(&dir) {
        Ok(e) => e,
        Err(_) => return Ok(vec![]),
    };
    let mut out: Vec<TemplateInfo> = entries
        .flatten()
        .filter_map(|e| {
            let p = e.path();
            let ext = p.extension().and_then(|s| s.to_str());
            if ext != Some("yml") && ext != Some("yaml") {
                return None;
            }
            let name = p.file_stem()?.to_str()?.to_string();
            if name.is_empty() {
                return None;
            }
            Some(TemplateInfo {
                name,
                path: p.to_string_lossy().into_owned(),
            })
        })
        .collect();
    out.sort_by(|a, b| a.name.cmp(&b.name));
    Ok(out)
}

#[tauri::command]
pub fn read_template(name: String) -> Result<String, String> {
    match template_file(&name) {
        Some(p) => std::fs::read_to_string(&p).map_err(|e| e.to_string()),
        None => Ok(String::new()), // blank canvas
    }
}

#[tauri::command]
pub fn save_template(app: AppHandle, name: String, content: String) -> Result<(), String> {
    serde_norway::from_str::<serde_norway::Value>(&content)
        .map_err(|e| format!("invalid YAML: {e}"))?;
    config::ensure_dirs()?;
    let path = config::templates_dir().join(format!("{name}.yml"));
    config::write_config_file(&path, &content)?;
    let _ = app.emit("templates-changed", ());
    Ok(())
}

#[tauri::command]
pub fn create_template(app: AppHandle, name: String) -> Result<(), String> {
    if template_file(&name).is_some() {
        return Err(format!("template {name:?} already exists"));
    }
    config::ensure_dirs()?;
    let path = config::templates_dir().join(format!("{name}.yml"));
    crate::fsatomic::write(&path, b"", crate::fsatomic::Mode::Preserve(0o644))
        .map_err(|e| e.to_string())?;
    let _ = app.emit("templates-changed", ());
    Ok(())
}

/// Which projects use a template, and what each would lose without it.
#[tauri::command(async)]
pub fn template_use(name: String) -> TemplateUse {
    template_use::usage(&name)
}

#[tauri::command(async)]
pub fn set_template_use(
    app: AppHandle,
    name: String,
    project: String,
    on: bool,
) -> Result<(), String> {
    config::validate_name(&project)?;
    if on && template_file(&name).is_none() {
        return Err(format!("template {name:?} not found"));
    }
    if template_use::set(&project, &name, on)? {
        let _ = app.emit("projects-changed", ());
    }
    Ok(())
}

/// Deletes a template and takes it out of the configs that name it. When one of
/// them can't be changed, everything stays.
#[tauri::command(async)]
pub fn delete_template(app: AppHandle, name: String) -> Result<(), String> {
    let detached = template_use::detach_everywhere(&name)?;
    let changed = detached.any();
    if let Err(e) = remove_template_files(&name) {
        detached.undo();
        return Err(e);
    }
    let _ = app.emit("templates-changed", ());
    if changed {
        let _ = app.emit("projects-changed", ());
    }
    Ok(())
}

fn remove_template_files(name: &str) -> Result<(), String> {
    for ext in ["yml", "yaml"] {
        let p = config::templates_dir().join(format!("{name}.{ext}"));
        match std::fs::remove_file(&p) {
            Ok(_) => {}
            Err(e) if e.kind() == ErrorKind::NotFound => {}
            Err(e) => return Err(e.to_string()),
        }
    }
    Ok(())
}

#[tauri::command]
pub fn rename_template(app: AppHandle, old_name: String, new_name: String) -> Result<(), String> {
    if template_file(&new_name).is_some() {
        return Err(format!("template {new_name:?} already exists"));
    }
    let src = template_file(&old_name).ok_or_else(|| format!("template {old_name:?} not found"))?;
    let ext = src.extension().and_then(|s| s.to_str()).unwrap_or("yml");
    let dst = config::templates_dir().join(format!("{new_name}.{ext}"));
    std::fs::rename(&src, &dst).map_err(|e| e.to_string())?;
    let _ = app.emit("templates-changed", ());
    Ok(())
}

// ---- AI instruction files (~/.lpm/<key>-instructions.txt) -------------------

fn instructions_path(key: &str) -> std::path::PathBuf {
    config::lpm_dir().join(format!("{key}-instructions.txt"))
}

fn read_instructions(key: &str) -> Result<String, String> {
    match std::fs::read_to_string(instructions_path(key)) {
        Ok(s) => Ok(s),
        Err(e) if e.kind() == ErrorKind::NotFound => Ok(String::new()),
        Err(e) => Err(e.to_string()),
    }
}

fn save_instructions(key: &str, content: &str) -> Result<(), String> {
    config::ensure_dirs()?;
    crate::fsatomic::write(
        &instructions_path(key),
        content.as_bytes(),
        crate::fsatomic::Mode::Preserve(0o644),
    )
    .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn read_commit_instructions() -> Result<String, String> {
    read_instructions("commit")
}
#[tauri::command]
pub fn save_commit_instructions(content: String) -> Result<(), String> {
    save_instructions("commit", &content)
}
#[tauri::command]
pub fn read_pr_title_instructions() -> Result<String, String> {
    read_instructions("pr-title")
}
#[tauri::command]
pub fn save_pr_title_instructions(content: String) -> Result<(), String> {
    save_instructions("pr-title", &content)
}
#[tauri::command]
pub fn read_pr_description_instructions() -> Result<String, String> {
    read_instructions("pr-description")
}
#[tauri::command]
pub fn save_pr_description_instructions(content: String) -> Result<(), String> {
    save_instructions("pr-description", &content)
}
#[tauri::command]
pub fn read_branch_name_instructions() -> Result<String, String> {
    read_instructions("branch-name")
}
#[tauri::command]
pub fn save_branch_name_instructions(content: String) -> Result<(), String> {
    save_instructions("branch-name", &content)
}

// ---- Per-project instruction overrides (~/.lpm/instructions/<project>/<key>-instructions.txt) ----
// Which of these, the global ones and the repo's own rules a prompt follows is
// decided in instruction_rules.rs.

pub(crate) const INSTRUCTION_KEYS: &[&str] =
    &["commit", "pr-title", "pr-description", "branch-name"];

pub fn project_instructions_dir(project: &str) -> std::path::PathBuf {
    config::lpm_dir().join("instructions").join(project)
}

fn project_instructions_path(project: &str, key: &str) -> std::path::PathBuf {
    project_instructions_dir(project).join(format!("{key}-instructions.txt"))
}

fn validate_instruction_args(project: &str, key: &str) -> Result<(), String> {
    config::validate_name(project)?;
    if !INSTRUCTION_KEYS.contains(&key) {
        return Err(format!("unknown instruction key: {key:?}"));
    }
    Ok(())
}

fn read_project_instructions_file(project: &str, key: &str) -> Result<String, String> {
    match std::fs::read_to_string(project_instructions_path(project, key)) {
        Ok(s) => Ok(s),
        Err(e) if e.kind() == ErrorKind::NotFound => Ok(String::new()),
        Err(e) => Err(e.to_string()),
    }
}

fn save_project_instructions_file(project: &str, key: &str, content: &str) -> Result<(), String> {
    let path = project_instructions_path(project, key);
    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }
    crate::fsatomic::write(
        &path,
        content.as_bytes(),
        crate::fsatomic::Mode::Preserve(0o644),
    )
    .map_err(|e| e.to_string())
}

/// The project's own instructions for `key`, blank when it has none.
pub(crate) fn project_instructions(project: &str, key: &str) -> String {
    if project.is_empty() {
        return String::new();
    }
    read_project_instructions_file(project, key).unwrap_or_default()
}

/// The machine's instructions for `key`, blank when it has none.
pub(crate) fn global_instructions(key: &str) -> String {
    read_instructions(key).unwrap_or_default()
}

#[tauri::command]
pub fn read_project_instructions(project: String, key: String) -> Result<String, String> {
    validate_instruction_args(&project, &key)?;
    read_project_instructions_file(&project, &key)
}

#[tauri::command]
pub fn save_project_instructions(
    project: String,
    key: String,
    content: String,
) -> Result<(), String> {
    validate_instruction_args(&project, &key)?;
    save_project_instructions_file(&project, &key, &content)
}
