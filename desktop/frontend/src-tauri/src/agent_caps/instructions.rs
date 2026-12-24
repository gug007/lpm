//! The instruction files each CLI reads by itself: CLAUDE.md and its rules for
//! Claude Code, AGENTS.md for Codex, in the folder it runs in and the ones above.

use super::scan::{describe, root_of};
use super::{AgentCapabilities, AgentCapability, KIND_INSTRUCTIONS};
use std::path::Path;

pub(super) fn claude_user(claude_home: &Path, out: &mut AgentCapabilities) {
    main_file("claude", "user", &claude_home.join("CLAUDE.md"), out);
    rules("user", "", claude_home, out);
}

/// Claude Code reads the same files in every folder above the project too.
pub(super) fn claude_project(root: &Path, out: &mut AgentCapabilities) {
    main_file("claude", "project", &root.join("CLAUDE.md"), out);
    for (up, dir) in root.ancestors().enumerate() {
        let above = "../".repeat(up);
        for name in ["CLAUDE.md", ".claude/CLAUDE.md", "CLAUDE.local.md"] {
            file(
                "claude",
                "project",
                &format!("{above}{name}"),
                &dir.join(name),
                out,
            );
        }
        rules(
            "project",
            &format!("{above}.claude/"),
            &dir.join(".claude"),
            out,
        );
    }
}

pub(super) fn codex_user(codex_home: &Path, out: &mut AgentCapabilities) {
    main_file("codex", "user", &codex_home.join("AGENTS.md"), out);
    override_of("user", "", codex_home, out);
}

/// Codex reads from the repository's top folder down to the one it runs in.
pub(super) fn codex_project(root: &Path, out: &mut AgentCapabilities) {
    main_file("codex", "project", &root.join("AGENTS.md"), out);
    let top = root
        .ancestors()
        .position(|dir| dir.join(".git").exists())
        .unwrap_or(0);
    for (up, dir) in root.ancestors().enumerate().take(top + 1) {
        let above = "../".repeat(up);
        file(
            "codex",
            "project",
            &format!("{above}AGENTS.md"),
            &dir.join("AGENTS.md"),
            out,
        );
        override_of("project", &above, dir, out);
    }
}

/// Where a folder has an AGENTS.override.md, Codex reads it and not the
/// AGENTS.md beside it.
fn override_of(scope: &str, above: &str, dir: &Path, out: &mut AgentCapabilities) {
    let path = dir.join("AGENTS.override.md");
    if !std::fs::read_to_string(&path).is_ok_and(|text| !text.trim().is_empty()) {
        return;
    }
    file(
        "codex",
        scope,
        &format!("{above}AGENTS.override.md"),
        &path,
        out,
    );
    let beaten = dir.join("AGENTS.md").to_string_lossy().into_owned();
    for cap in out.items.iter_mut().filter(|cap| cap.path == beaten) {
        cap.shadowed_by = path.to_string_lossy().into_owned();
    }
}

/// `.claude/rules/**/*.md`. One that names `paths` is read only once Claude opens
/// a file they match, so it costs nothing up front.
fn rules(scope: &str, above: &str, claude_dir: &Path, out: &mut AgentCapabilities) {
    let dir = claude_dir.join("rules");
    for path in crate::aigen::glob_md(&dir) {
        let Ok(inside) = path.strip_prefix(&dir) else {
            continue;
        };
        let name = format!(
            "{above}rules/{}",
            inside.to_string_lossy().replace('\\', "/")
        );
        if let Some(cap) = file("claude", scope, &name, &path, out) {
            cap.manual = std::fs::read_to_string(&path).is_ok_and(|text| names_paths(&text));
        }
    }
}

pub(super) fn names_paths(text: &str) -> bool {
    crate::aigen::split_frontmatter(text)
        .0
        .and_then(|head| serde_norway::from_str::<serde_norway::Value>(head).ok())
        .is_some_and(|head| head.get("paths").is_some_and(|paths| !paths.is_null()))
}

/// The file everyone has. Absent ones still register a root so the pane can
/// offer to create one.
fn main_file(cli: &str, scope: &str, path: &Path, out: &mut AgentCapabilities) {
    root_of(cli, "", scope, path, out);
    let name = path.file_name().unwrap_or_default().to_string_lossy();
    file(cli, scope, &name, path, out);
}

/// Lists `path` when it is there and isn't listed yet: the home folder's
/// `.claude` is both the user's own and one above their projects. Compared as
/// paths, since on Windows one file can be written with either separator.
fn file<'a>(
    cli: &str,
    scope: &str,
    name: &str,
    path: &Path,
    out: &'a mut AgentCapabilities,
) -> Option<&'a mut AgentCapability> {
    if !path.is_file()
        || out
            .items
            .iter()
            .any(|cap| cap.cli == cli && Path::new(&cap.path) == path)
    {
        return None;
    }
    let (description, _, bytes) = describe(path);
    let mut cap = AgentCapability::new(cli, KIND_INSTRUCTIONS, scope, name);
    cap.path = path.to_string_lossy().into_owned();
    // The file's own first line, not its size: the row already prints the size
    // in its own column, and `@AGENTS.md` says more about an 11-byte CLAUDE.md
    // than "11 B" does.
    cap.description = description;
    cap.bytes = bytes;
    cap.editable = true;
    out.items.push(cap);
    out.items.last_mut()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn write(path: &Path, text: &str) {
        std::fs::create_dir_all(path.parent().unwrap()).unwrap();
        std::fs::write(path, text).unwrap();
    }

    /// Name, then whether it is read into every session.
    fn listed(out: &AgentCapabilities) -> Vec<(&str, bool)> {
        let mut rows: Vec<_> = out
            .items
            .iter()
            .map(|c| (c.name.as_str(), !c.manual && c.shadowed_by.is_empty()))
            .collect();
        rows.sort();
        rows
    }

    #[test]
    fn claude_reads_local_nested_and_parent_instructions() {
        let tmp = tempfile::tempdir().unwrap();
        let home = tmp.path();
        let root = home.join("code/shop");
        for file in [
            "CLAUDE.md",
            "CLAUDE.local.md",
            ".claude/CLAUDE.md",
            ".claude/rules/style.md",
        ] {
            write(&root.join(file), "Be brief.");
        }
        write(
            &root.join(".claude/rules/api/rest.md"),
            "---\npaths:\n  - src/api/**\n---\nUse REST.",
        );
        write(&home.join("code/CLAUDE.md"), "Shared.");
        write(&home.join(".claude/CLAUDE.md"), "Mine.");
        write(&home.join(".claude/rules/tone.md"), "Kind.");

        let mut out = AgentCapabilities::default();
        claude_user(&home.join(".claude"), &mut out);
        claude_project(&root, &mut out);
        out.items.retain(|c| Path::new(&c.path).starts_with(home));
        assert_eq!(
            listed(&out),
            [
                ("../CLAUDE.md", true),
                (".claude/CLAUDE.md", true),
                (".claude/rules/api/rest.md", false),
                (".claude/rules/style.md", true),
                ("CLAUDE.local.md", true),
                ("CLAUDE.md", true),
                ("CLAUDE.md", true),
                ("rules/tone.md", true),
            ]
        );
        assert_eq!(out.roots.len(), 2);
    }

    #[test]
    fn codex_reads_down_from_the_repository_and_an_override_wins() {
        let tmp = tempfile::tempdir().unwrap();
        let repo = tmp.path().join("repo");
        let root = repo.join("apps/web");
        std::fs::create_dir_all(repo.join(".git")).unwrap();
        write(&tmp.path().join("AGENTS.md"), "Outside the repository.");
        write(&repo.join("AGENTS.md"), "Whole repo.");
        write(&root.join("AGENTS.md"), "Web.");
        write(&root.join("AGENTS.override.md"), "Web, for now.");
        write(&repo.join("AGENTS.override.md"), "  \n");

        let mut out = AgentCapabilities::default();
        codex_project(&root, &mut out);
        assert_eq!(
            listed(&out),
            [
                ("../../AGENTS.md", true),
                ("AGENTS.md", false),
                ("AGENTS.override.md", true)
            ]
        );
    }
}
