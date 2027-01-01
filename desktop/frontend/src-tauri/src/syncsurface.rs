// Single source of truth for which ~/.lpm config files and dirs cross machines,
// and how. Before this module, peersync.rs (GLOBAL_FILES / GLOBAL_DIRS /
// PROJECT_LOCAL_KEYS) and transfer.rs (TOP_LEVEL_FILES / PER_MACHINE_KEYS) each
// hand-maintained their own lists, and they had drifted: terminals.json was
// export-only, branch-name-instructions.txt was in neither list while its three
// sibling instruction files were synced+exported, and detachedWindows (per-machine
// detached-window geometry) rode along with settings sync/export instead of being
// pinned local. peersync.rs, transfer.rs, and configwatch.rs now read only the
// accessors below, so the two surfaces can no longer diverge.
//
// `sync`   — mirrored by Mac-to-Mac config sync (the old peersync GLOBAL_FILES /
//            GLOBAL_DIRS). settings.json syncs through a special portable digest +
//            merge; every other synced file is a whole-file newest-wins replace.
// `export` — carried in the tarball export and clobbered on import (the old
//            transfer TOP_LEVEL_FILES, plus zdotdir). settings.json and
//            accounts.json are exported/imported through their own merge paths, so
//            they are deliberately NOT export items here.

use crate::lpm_commands_layout::LAYOUT_DIR;
use std::path::Path;

struct GlobalFile {
    name: &'static str,
    sync: bool,
    export: bool,
}

struct GlobalDir {
    name: &'static str,
    sync: bool,
    export: bool,
}

// Order is chosen so `sync_global_files()` reproduces the old GLOBAL_FILES order
// and `export_top_level_files()` reproduces the old TOP_LEVEL_FILES order exactly
// (each with branch-name-instructions.txt appended), keeping the export archive's
// file order byte-identical for pre-existing files.
const GLOBAL_FILES: &[GlobalFile] = &[
    GlobalFile {
        name: "global.yml",
        sync: true,
        export: true,
    },
    GlobalFile {
        name: "settings.json",
        sync: true,
        export: false,
    },
    GlobalFile {
        name: "groups.json",
        sync: false,
        export: false,
    },
    GlobalFile {
        name: "composer-actions.json",
        sync: true,
        export: false,
    },
    GlobalFile {
        name: "generators.json",
        sync: true,
        export: false,
    },
    GlobalFile {
        name: "statuses.json",
        sync: true,
        export: false,
    },
    GlobalFile {
        name: "terminals.json",
        sync: false,
        export: true,
    },
    GlobalFile {
        name: "commit-instructions.txt",
        sync: true,
        export: true,
    },
    GlobalFile {
        name: "pr-title-instructions.txt",
        sync: true,
        export: true,
    },
    GlobalFile {
        name: "pr-description-instructions.txt",
        sync: true,
        export: true,
    },
    GlobalFile {
        name: "branch-name-instructions.txt",
        sync: true,
        export: true,
    },
    // The bot token rides beside it on the peer channel (telegramsync.rs); an
    // export archive would carry the chats without it, so it stays out.
    GlobalFile {
        name: "telegram.json",
        sync: true,
        export: false,
    },
];

// Synced dirs are walked recursively, so `memory/<project>/<session>.md` rides the
// same whole-file path as the flat dirs. It isn't an export item here: the
// archive is a config handoff, while session memory is work-in-progress notes, so it
// goes only when its box is ticked (transfer/extras.rs). The
// pre-apply backup is unaffected — `transfer::snapshot_sync_backup` copies the sync
// surface rather than the export list, so a conflict loser is still recoverable.
// `scripts/` holds the files actions and automations call (`cmd:
// ~/.lpm/scripts/cleanup.sh`): the command syncs in its config, so the script it
// runs has to cross and export with it.
// `keys/` (synckeys.rs) holds credentials those scripts and deploys read. It syncs
// so the same key is on each of the user's computers, and never exports: an
// archive is handed to other people.
const GLOBAL_DIRS: &[GlobalDir] = &[
    GlobalDir {
        name: "generator-icons",
        sync: true,
        export: false,
    },
    GlobalDir {
        name: "zdotdir",
        sync: true,
        export: true,
    },
    GlobalDir {
        name: "memory",
        sync: true,
        export: false,
    },
    // Each skills list's folders. The skills themselves sit outside this directory
    // and cross through skillsync.rs.
    GlobalDir {
        name: LAYOUT_DIR,
        sync: true,
        export: false,
    },
    GlobalDir {
        name: "scripts",
        sync: true,
        export: true,
    },
    GlobalDir {
        name: crate::synckeys::DIR,
        sync: true,
        export: false,
    },
];

/// Machine-local settings.json keys: stripped on export, kept (never overwritten
/// by an incoming value) on import and peer sync, and excluded from the portable
/// settings digest so they never trigger a sync. Window geometry, sidebar width
/// and project order (local and per paired Mac), pinned projects,
/// last-selected project, per-project detached-window state, archived projects,
/// and whether this machine sends crash reports (crashreport.rs) and its daily
/// ping (dailyping.rs) — consent is given per machine. So is what it may delete
/// by itself (disk/auto.rs), and what it last chose to export (transfer/extras.rs).
pub(crate) const PER_MACHINE_KEYS: [&str; 15] = [
    "windowWidth",
    "windowHeight",
    "windowX",
    "windowY",
    "sidebarWidth",
    "sidebarOrder",
    "pinnedProjects",
    "peerProjectOrder",
    "lastSelectedProject",
    "detachedWindows",
    crate::project_archive::KEY,
    crate::crashreport::CONSENT_KEY,
    crate::dailyping::CONSENT_KEY,
    crate::disk::auto::SETTINGS_KEY,
    crate::transfer::extras::SETTINGS_KEY,
];

/// Project YAML keys stripped before the portable digest and preserved locally on
/// apply — the machine-specific parts a synced project must not carry between Macs.
pub(crate) const PROJECT_LOCAL_KEYS: [&str; 9] = [
    "root",
    "ssh",
    "claudeAccount",
    "claudeAccounts",
    "codexAccount",
    "parent_name",
    "worktree",
    "worktree_branch",
    // Which copy this is on this Mac; the other Mac numbers its own copies.
    "copySlot",
];

/// Whole-file global config units mirrored by peer sync (settings.json among them,
/// via its special digest/merge). Old peersync GLOBAL_FILES + branch-name.
pub(crate) fn sync_global_files() -> impl Iterator<Item = &'static str> {
    GLOBAL_FILES.iter().filter(|f| f.sync).map(|f| f.name)
}

/// Whether `name` is a whole-file unit that participates in sync — the write-side
/// allowlist a peer's apply is restricted to (peersync::safe_global_rel) and the
/// FSEvents watcher's top-level classifier both consult this.
pub(crate) fn is_sync_global_file(name: &str) -> bool {
    GLOBAL_FILES.iter().any(|f| f.sync && f.name == name)
}

/// Top-level files copied verbatim into the export archive and clobbered on
/// import. Old transfer TOP_LEVEL_FILES + branch-name.
pub(crate) fn export_top_level_files() -> impl Iterator<Item = &'static str> {
    GLOBAL_FILES.iter().filter(|f| f.export).map(|f| f.name)
}

/// Global config directories synced file-by-file.
pub(crate) fn sync_global_dirs() -> impl Iterator<Item = &'static str> {
    GLOBAL_DIRS.iter().filter(|d| d.sync).map(|d| d.name)
}

/// Whether `dir` is a synced global directory (peersync::safe_global_rel prefix
/// check and the watcher's directory classifier consult this).
pub(crate) fn is_sync_global_dir(dir: &str) -> bool {
    GLOBAL_DIRS.iter().any(|d| d.sync && d.name == dir)
}

/// Synced dirs added after builds that refuse them at apply were released. A
/// computer names them in its digest map, and their files are planned only to one
/// that does.
pub(crate) fn announced_dirs() -> impl Iterator<Item = &'static str> {
    [crate::synckeys::DIR].into_iter()
}

pub(crate) fn announced_dir_of(rel: &str) -> Option<&'static str> {
    announced_dirs().find(|d| Path::new(rel).starts_with(d))
}

/// The mode a synced global file is created at when it lands on a Mac that doesn't
/// have it yet (an existing file keeps its own). Scripts arrive executable, since
/// an action runs them by path, and keys readable by their owner only; the wire
/// carries content only, not mode bits.
pub(crate) fn new_global_file_mode(rel: &str) -> u32 {
    if Path::new(rel).starts_with("scripts") {
        0o755
    } else if crate::synckeys::holds(rel) {
        crate::synckeys::FILE_MODE
    } else {
        0o644
    }
}

/// Folder metadata a file browser drops into any directory it opens (Finder's
/// .DS_Store, Explorer's Thumbs.db and desktop.ini). It describes that machine's
/// window, not config, so it never syncs and never counts as a config edit.
pub(crate) fn is_os_junk(file_name: &str) -> bool {
    matches!(file_name, ".DS_Store" | "Thumbs.db" | "desktop.ini")
}

/// Global config directories carried in the export archive (zdotdir and scripts;
/// generator-icons and memory are sync-only).
pub(crate) fn export_global_dirs() -> impl Iterator<Item = &'static str> {
    GLOBAL_DIRS.iter().filter(|d| d.export).map(|d| d.name)
}

#[cfg(test)]
mod tests {
    use super::*;

    // These freeze the derived sets against the pre-manifest constants so any
    // future drift fails loudly. The expected lists are the OLD hand-maintained
    // constants plus this phase's two deltas (branch-name-instructions.txt and
    // detachedWindows), written out explicitly rather than recomputed.

    #[test]
    fn sync_files_are_old_global_files_plus_branch_name() {
        // groups.json (sidebar folders) is per-machine, like sidebarOrder in
        // PER_MACHINE_KEYS — a peer's stale in-memory layout used to sync over
        // and wipe local folders. statuses.json (the work-status palette) rides
        // with generators.json: sync-only, never exported.
        let got: Vec<&str> = sync_global_files().collect();
        assert_eq!(
            got,
            vec![
                "global.yml",
                "settings.json",
                "composer-actions.json",
                "generators.json",
                "statuses.json",
                "commit-instructions.txt",
                "pr-title-instructions.txt",
                "pr-description-instructions.txt",
                "branch-name-instructions.txt",
                "telegram.json",
            ]
        );
    }

    #[test]
    fn export_files_are_old_top_level_plus_branch_name() {
        let got: Vec<&str> = export_top_level_files().collect();
        assert_eq!(
            got,
            vec![
                "global.yml",
                "terminals.json",
                "commit-instructions.txt",
                "pr-title-instructions.txt",
                "pr-description-instructions.txt",
                "branch-name-instructions.txt",
            ]
        );
    }

    // Settings › Backup & transfer names notes and sign-ins as always left out, and
    // has a box for each of the rest (src/configExport.ts, transfer/extras.rs).
    #[test]
    fn an_export_carries_none_of_these_by_itself() {
        let export: Vec<&str> = export_top_level_files()
            .chain(export_global_dirs())
            .collect();
        for kept in [
            "notes",
            "todos.json",
            "memory",
            "composer-actions.json",
            "groups.json",
            "claude-accounts",
            "codex-accounts",
        ] {
            assert!(!export.contains(&kept), "{kept}");
        }
    }

    #[test]
    fn terminals_is_export_only_and_settings_is_sync_only() {
        // The two files that gave the surfaces their asymmetry stay put.
        let sync: Vec<&str> = sync_global_files().collect();
        let export: Vec<&str> = export_top_level_files().collect();
        assert!(export.contains(&"terminals.json") && !sync.contains(&"terminals.json"));
        assert!(sync.contains(&"settings.json") && !export.contains(&"settings.json"));
    }

    #[test]
    fn per_machine_keys_are_what_this_computer_keeps_to_itself() {
        assert_eq!(
            PER_MACHINE_KEYS,
            [
                "windowWidth",
                "windowHeight",
                "windowX",
                "windowY",
                "sidebarWidth",
                "sidebarOrder",
                "pinnedProjects",
                "peerProjectOrder",
                "lastSelectedProject",
                "detachedWindows",
                "archivedProjects",
                "crashReports",
                "dailyPing",
                "autoCleanup",
                "exportIncludes",
            ]
        );
    }

    #[test]
    fn project_local_keys_unchanged() {
        assert_eq!(
            PROJECT_LOCAL_KEYS,
            [
                "root",
                "ssh",
                "claudeAccount",
                "claudeAccounts",
                "codexAccount",
                "parent_name",
                "worktree",
                "worktree_branch",
                "copySlot"
            ]
        );
        // A person's work status travels with the project file: the point of
        // setting one is that the other Mac sees it.
        assert!(!PROJECT_LOCAL_KEYS.contains(&"work_status"));
    }

    #[test]
    fn dir_sets_unchanged() {
        let sync: Vec<&str> = sync_global_dirs().collect();
        assert_eq!(
            sync,
            vec![
                "generator-icons",
                "zdotdir",
                "memory",
                "skill-layout",
                "scripts",
                "keys"
            ]
        );
        let export: Vec<&str> = export_global_dirs().collect();
        assert_eq!(export, vec!["zdotdir", "scripts"]);
        assert!(is_sync_global_dir("generator-icons"));
        assert!(is_sync_global_dir("zdotdir"));
        assert!(is_sync_global_dir("memory"));
        assert!(is_sync_global_dir("scripts"));
        assert!(!is_sync_global_dir("notes"));
    }

    #[test]
    fn synced_scripts_land_executable() {
        assert_eq!(new_global_file_mode("scripts/disk-cleanup.sh"), 0o755);
        assert_eq!(new_global_file_mode("scripts/deploy/prod.sh"), 0o755);
        assert_eq!(new_global_file_mode("global.yml"), 0o644);
        assert_eq!(new_global_file_mode("memory/web/scripts.md"), 0o644);
        assert_eq!(new_global_file_mode("scripts-old.txt"), 0o644);
        assert!(!is_sync_global_file("scripts"));
    }

    #[test]
    fn memory_syncs_but_never_exports() {
        assert!(sync_global_dirs().any(|d| d == "memory"));
        assert!(!export_global_dirs().any(|d| d == "memory"));
        // A dir is not a whole-file unit: only its members cross.
        assert!(!is_sync_global_file("memory"));
    }

    #[test]
    fn file_browser_metadata_is_junk() {
        assert!(is_os_junk(".DS_Store"));
        assert!(is_os_junk("Thumbs.db"));
        assert!(is_os_junk("desktop.ini"));
        assert!(!is_os_junk(".zshrc"));
        assert!(!is_os_junk("auth-refactor.md"));
    }

    #[test]
    fn is_sync_global_file_matches_the_sync_set() {
        assert!(is_sync_global_file("branch-name-instructions.txt"));
        assert!(is_sync_global_file("global.yml"));
        assert!(is_sync_global_file("settings.json"));
        assert!(is_sync_global_file("statuses.json"));
        assert!(!export_top_level_files().any(|f| f == "statuses.json"));
        // Export-only file is not a sync unit.
        assert!(!is_sync_global_file("terminals.json"));
        assert!(!is_sync_global_file("peer.json"));
        // Sidebar folders stay per-machine.
        assert!(!is_sync_global_file("groups.json"));
    }
}
