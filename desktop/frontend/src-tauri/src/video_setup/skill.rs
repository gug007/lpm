//! The explaincast skill: where the agents keep it, and lpm's own copy of it.
use super::{download, VideoSetupPart};
use crate::explaincast_update::{is_untouched, update};
use crate::lpm_commands::{agents_skills_dir, claude_skills_dir};
use std::path::{Path, PathBuf};

pub(crate) const SKILL: &str = "explaincast";
const TARBALL: &str = "https://codeload.github.com/gug007/explaincast/tar.gz/HEAD";
/// What a copy new enough for Linux and Windows has.
const SETUP_SCRIPT: &str = "scripts/setup.js";

/// The copy lpm downloads, which Codex reads.
pub(crate) fn own_copy() -> PathBuf {
    agents_skills_dir().join(SKILL)
}

fn claude_copy() -> PathBuf {
    claude_skills_dir().join(SKILL)
}

fn has_skill(dir: &Path) -> bool {
    dir.join("SKILL.md").is_file()
}

// Codex also reads the skills under its own home.
fn codex_home_copy() -> Option<PathBuf> {
    crate::agentdirs::codex_home()
        .map(|home| home.join("skills").join(SKILL))
        .filter(|dir| has_skill(dir))
}

fn codex_has_skill() -> bool {
    has_skill(&own_copy()) || codex_home_copy().is_some()
}

/// The skill's folder, as either agent has it.
fn folder() -> Result<PathBuf, String> {
    let skill = [own_copy(), claude_copy()]
        .into_iter()
        .find(|dir| has_skill(dir))
        .ok_or("Needs the explaincast skill first")?;
    dunce::canonicalize(&skill).map_err(|e| e.to_string())
}

/// The skill's scripts/lib, where its voices are.
pub(crate) fn skill_lib() -> Result<PathBuf, String> {
    folder().map(|skill| skill.join("scripts").join("lib"))
}

/// The script that checks and installs the skill's own tools.
#[cfg(any(not(target_os = "macos"), test))]
#[cfg_attr(target_os = "macos", allow(dead_code))]
pub(super) fn setup_script() -> Result<PathBuf, String> {
    let script = folder()?.join(SETUP_SCRIPT);
    script
        .is_file()
        .then_some(script)
        .ok_or("Needs a newer explaincast skill first".into())
}

/// Whether the skill here is new enough to be asked for a quality.
pub(crate) fn takes_quality() -> bool {
    skill_lib().is_ok_and(|lib| lib.join("quality.js").is_file())
}

fn works_here(skill: &Path) -> bool {
    cfg!(target_os = "macos") || skill.join(SETUP_SCRIPT).is_file()
}

/// The agents' copies from before explaincast worked here.
fn outdated() -> impl Iterator<Item = PathBuf> {
    [Some(own_copy()), Some(claude_copy()), codex_home_copy()]
        .into_iter()
        .flatten()
        .filter(|dir| has_skill(dir) && !works_here(dir))
}

pub(super) fn part() -> VideoSetupPart {
    let codex = codex_has_skill();
    let claude = has_skill(&claude_copy());
    VideoSetupPart {
        share_with: match (codex, claude) {
            (false, true) => Some("Codex"),
            (true, false) => Some("Claude Code"),
            _ => None,
        },
        no_quality: (codex || claude) && !takes_quality(),
        ..VideoSetupPart::new("skill", codex && claude && outdated().next().is_none())
    }
}

// Codex reads ~/.agents/skills and Claude Code its own skills folder. A copy
// Claude already has is shared with Codex by a link, so a skill someone keeps
// in their own clone stays theirs.
pub(super) fn install() -> Result<(), String> {
    replace_outdated()?;
    let claude = claude_copy();
    if !codex_has_skill() {
        match dunce::canonicalize(&claude) {
            Ok(real) if has_skill(&real) => link(&real, &own_copy())?,
            _ => download_skill(&own_copy())?,
        }
    }
    if !has_skill(&claude) {
        link_for_claude(&claude)?;
    }
    if !has_skill(&claude) {
        return Err(in_the_way(&claude));
    }
    Ok(())
}

// A copy someone edited, or keeps in their own clone, is theirs to update.
fn replace_outdated() -> Result<(), String> {
    for copy in outdated().filter(|copy| is_untouched(copy)) {
        update(&copy)?;
    }
    outdated().next().map_or(Ok(()), |copy| Err(theirs(&copy)))
}

fn theirs(copy: &Path) -> String {
    let real = dunce::canonicalize(copy).unwrap_or_else(|_| copy.into());
    format!(
        "The explaincast in {} works on a Mac only. Update it or move it away, then try again",
        real.display()
    )
}

// lpm links its own copy into Claude's folder the way it links every skill it
// keeps, and leaves one in Codex's own folder out, so that one is linked here.
#[cfg(unix)]
fn link_for_claude(claude: &Path) -> Result<(), String> {
    use crate::lpm_commands::{global_store, CommandFs};
    match codex_home_copy().filter(|_| !has_skill(&own_copy())) {
        Some(codex) => link(&codex, claude),
        None => global_store().link_claude(SKILL),
    }
}

// Where Windows refuses the link lpm makes for its own skills, it copies their
// SKILL.md instead, and this one is nothing without its scripts.
#[cfg(windows)]
fn link_for_claude(claude: &Path) -> Result<(), String> {
    let copy = codex_home_copy().filter(|_| !has_skill(&own_copy()));
    link(&copy.unwrap_or_else(own_copy), claude)
}

fn in_the_way(at: &Path) -> String {
    format!("{} is in the way: it holds no SKILL.md", at.display())
}

fn link(target: &Path, at: &Path) -> Result<(), String> {
    if at.symlink_metadata().is_ok() {
        return Err(in_the_way(at));
    }
    if let Some(parent) = at.parent() {
        std::fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }
    crate::fslink::link_dir(target, at).map_err(|e| e.to_string())
}

/// Downloads the newest skill to `dest`.
pub(crate) fn download_skill(dest: &Path) -> Result<(), String> {
    install_from(&download::fetch(TARBALL)?, dest)
}

/// The skill in `archive`, whole or not at all.
fn install_from(archive: &[u8], dest: &Path) -> Result<(), String> {
    let staging = staging_beside(dest)?;
    let new = staging.path().join(SKILL);
    unpack_skill(archive, &new)?;
    move_in(&new, dest).map_err(|e| format!("Couldn't write {}: {e}", dest.display()))
}

/// A folder to make the skill at `dest` in first: on the same disk, wherever a
/// skills folder that is a link leads, but out of it, since agents read its folders.
pub(crate) fn staging_beside(dest: &Path) -> Result<tempfile::TempDir, String> {
    let skills = dest.parent().ok_or("no folder to download it to")?;
    std::fs::create_dir_all(skills).map_err(|e| e.to_string())?;
    let skills = dunce::canonicalize(skills).map_err(|e| e.to_string())?;
    tempfile::Builder::new()
        .prefix(".lpm-explaincast-")
        .tempdir_in(skills.parent().unwrap_or(&skills))
        .map_err(|e| e.to_string())
}

// A folder already there keeps what else it holds. SKILL.md comes last, since it
// is what says that the skill is there.
fn move_in(new: &Path, dest: &Path) -> std::io::Result<()> {
    if !dest.exists() {
        return std::fs::rename(new, dest);
    }
    let mut parts: Vec<_> = std::fs::read_dir(new)?
        .map(|entry| entry.map(|entry| entry.file_name()))
        .collect::<Result<_, _>>()?;
    parts.sort_by_key(|name| name == "SKILL.md");
    for name in parts {
        let to = dest.join(&name);
        if to.is_dir() {
            std::fs::remove_dir_all(&to)?;
        }
        std::fs::rename(new.join(&name), to)?;
    }
    Ok(())
}

fn unpack_skill(archive: &[u8], dest: &Path) -> Result<(), String> {
    download::unpack(archive, |path| {
        let inside: PathBuf = path.components().skip(1).collect();
        let rel = inside.strip_prefix("skills").ok()?.strip_prefix(SKILL);
        Some(dest.join(rel.ok()?))
    })?;
    if !has_skill(dest) {
        return Err("The download holds no explaincast skill".into());
    }
    works_here(dest)
        .then_some(())
        .ok_or("The newest explaincast works on a Mac only".into())
}

#[cfg(test)]
mod tests {
    use super::super::download::tests::packed;
    use super::*;

    #[test]
    fn the_skill_comes_out_of_the_repository_alone() {
        let home = tempfile::tempdir().unwrap();
        let dest = home.path().join("skills").join("explaincast");
        let archive = packed(
            &[
                ("explaincast-HEAD/README.md", "readme"),
                ("explaincast-HEAD/skills/explaincast/SKILL.md", "skill"),
                (
                    "explaincast-HEAD/skills/explaincast/scripts/setup.js",
                    "new",
                ),
            ],
            1_000,
        );
        install_from(&archive, &dest).unwrap();
        let text = |file: &str| std::fs::read_to_string(dest.join(file)).unwrap();
        assert_eq!(text("SKILL.md"), "skill");
        assert_eq!(text("scripts/setup.js"), "new");
        assert!(is_untouched(&dest), "the next version can replace it");
        assert!(!dest.join("README.md").exists());
    }

    #[test]
    fn a_failed_download_leaves_only_what_was_there() {
        let home = tempfile::tempdir().unwrap();
        let new = home.path().join("new");
        let kept = home.path().join("kept");
        std::fs::create_dir(&kept).unwrap();
        std::fs::write(kept.join("notes.md"), "mine").unwrap();
        let archive = packed(
            &[("explaincast-HEAD/skills/explaincast/scripts/new.js", "new")],
            1_000,
        );
        assert!(install_from(&archive, &new).is_err());
        assert!(!new.exists());
        assert!(install_from(&archive, &kept).is_err());
        assert_eq!(
            std::fs::read_to_string(kept.join("notes.md")).unwrap(),
            "mine"
        );
        assert_eq!(std::fs::read_dir(home.path()).unwrap().count(), 1);
    }

    #[test]
    fn a_download_that_breaks_off_leaves_no_skill_in_a_folder_already_there() {
        let home = tempfile::tempdir().unwrap();
        let dest = home.path().join("skills").join("explaincast");
        std::fs::create_dir_all(&dest).unwrap();
        let noise: String = (0..20_000).map(|n| format!("{:x}", n * 7_919)).collect();
        let archive = packed(
            &[
                ("explaincast-HEAD/skills/explaincast/SKILL.md", "skill"),
                ("explaincast-HEAD/skills/explaincast/scripts/new.js", &noise),
            ],
            1_000,
        );
        assert!(install_from(&archive[..archive.len() / 2], &dest).is_err());
        assert!(!has_skill(&dest));
    }

    #[test]
    fn a_folder_without_its_skill_is_filled_and_keeps_the_rest() {
        let home = tempfile::tempdir().unwrap();
        let dest = home.path().join("skills").join("explaincast");
        std::fs::create_dir_all(dest.join("scripts")).unwrap();
        std::fs::write(dest.join("scripts").join("setup.js"), "half").unwrap();
        std::fs::write(dest.join("notes.md"), "mine").unwrap();
        let archive = packed(
            &[
                ("explaincast-HEAD/skills/explaincast/SKILL.md", "skill"),
                (
                    "explaincast-HEAD/skills/explaincast/scripts/setup.js",
                    "new",
                ),
            ],
            1_000,
        );
        install_from(&archive, &dest).unwrap();
        let text = |file: &str| std::fs::read_to_string(dest.join(file)).unwrap();
        assert_eq!(text("SKILL.md"), "skill");
        assert_eq!(text("scripts/setup.js"), "new");
        assert_eq!(text("notes.md"), "mine");
    }

    #[test]
    fn it_is_made_on_the_disk_a_linked_skills_folder_leads_to() {
        let home = tempfile::tempdir().unwrap();
        let real = home.path().join("dotfiles").join("skills");
        std::fs::create_dir_all(&real).unwrap();
        let linked = home.path().join("skills");
        crate::fslink::link_dir(&real, &linked).unwrap();
        let staging = staging_beside(&linked.join(SKILL)).unwrap();
        let beside = dunce::canonicalize(home.path().join("dotfiles")).unwrap();
        assert_eq!(staging.path().parent(), Some(beside.as_path()));
    }

    #[cfg(not(target_os = "macos"))]
    #[test]
    fn a_download_for_a_mac_alone_is_refused() {
        let home = tempfile::tempdir().unwrap();
        let dest = home.path().join("skills").join("explaincast");
        let archive = packed(
            &[("explaincast-HEAD/skills/explaincast/SKILL.md", "skill")],
            1_000,
        );
        assert!(install_from(&archive, &dest).is_err());
        assert!(!dest.exists());
    }
}
