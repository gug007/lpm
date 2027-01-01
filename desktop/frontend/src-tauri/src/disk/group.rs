//! The kinds of thing the page lists. src/diskGroups.ts has the same ones, by the
//! same names.
use serde::{Deserialize, Serialize};

#[derive(Clone, Copy, Debug, Deserialize, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum Group {
    Build,
    Packages,
    /// Build folders outside every project here, most of them left by agents and tests.
    Strays,
    Runs,
    Caches,
    /// The pictures of their lock screen that simulators keep.
    Previews,
    Docker,
    /// Old versions of agents that nothing starts any more.
    Versions,
    /// What test runs that were cut off left in simulators, and their old logs.
    Leftovers,
    Simulators,
    Emulators,
    /// The iOS versions simulators run.
    Runtimes,
    /// Parts of Android's tools that nothing here names.
    Android,
    /// Git worktrees that are no project here, most of them made by agents.
    Worktrees,
    /// Folders the owner added.
    Folders,
    /// Simulators opened in the last month.
    Recent,
}

impl Group {
    pub(crate) fn name(self) -> &'static str {
        match self {
            Group::Build => "Build files",
            Group::Packages => "Installed packages",
            Group::Strays => "Builds outside your projects",
            Group::Runs => "Old test runs",
            Group::Caches => "Download caches",
            Group::Previews => "Simulator pictures",
            Group::Leftovers => "Simulator recordings and logs",
            Group::Docker => "Docker build cache",
            Group::Versions => "Old agent versions",
            Group::Simulators => "Unused simulators",
            Group::Emulators => "Unused Android emulators",
            Group::Runtimes => "Old iOS versions",
            Group::Android => "Unused Android parts",
            Group::Worktrees => "Leftover worktrees",
            Group::Folders => "Folders you added",
            Group::Recent => "Simulators you use",
        }
    }

    /// In a sentence that says they weren't used lately.
    pub(super) fn word(self) -> &'static str {
        match self {
            Group::Build => "build files",
            Group::Packages => "installed packages",
            Group::Strays => "builds outside your projects",
            Group::Runs => "old test runs",
            Group::Caches => "download caches",
            Group::Previews => "simulator pictures",
            Group::Leftovers => "simulator recordings and logs",
            Group::Docker => "Docker's build cache",
            Group::Versions => "old agent versions",
            Group::Simulators | Group::Recent => "simulators",
            Group::Emulators => "Android emulators",
            Group::Runtimes => "old iOS versions",
            Group::Android => "Android parts",
            Group::Worktrees => "leftover worktrees",
            Group::Folders => "folders you added",
        }
    }

    /// Where it comes in a list: the safe ones first.
    pub(super) fn rank(self) -> (bool, u8) {
        (!self.is_safe(), self as u8)
    }

    /// Whether lpm may pick from it by itself: all of it comes back when it's
    /// needed. The rest is for the owner to pick.
    pub(crate) fn is_safe(self) -> bool {
        matches!(
            self,
            Group::Build | Group::Runs | Group::Caches | Group::Previews
        )
    }

    /// Whether what goes can't be restored, as `gone` in src/diskGroups.ts says too.
    pub(super) fn is_for_good(self) -> bool {
        matches!(
            self,
            Group::Simulators
                | Group::Emulators
                | Group::Worktrees
                | Group::Folders
                | Group::Recent
        )
    }

    /// The name the page and what's saved know it by.
    pub(super) fn id(self) -> String {
        serde_json::to_value(self)
            .ok()
            .and_then(|id| id.as_str().map(str::to_string))
            .unwrap_or_default()
    }

    /// Whether what goes is back by itself once it's needed, or never needed. The
    /// rest is gone, has to be downloaded by hand, or may be someone else's.
    pub(crate) fn comes_back(self) -> bool {
        self.is_safe()
            || matches!(
                self,
                Group::Packages | Group::Leftovers | Group::Docker | Group::Versions
            )
    }

    /// Whether lpm never cleans it by itself, as `byHand` in src/diskGroups.ts says too.
    pub(super) fn is_by_hand(self) -> bool {
        matches!(self, Group::Android | Group::Strays | Group::Recent)
    }

    /// Whether a tick still stands once its item was cleaned or used: what turns up
    /// under that name later is more of the same.
    pub(super) fn keeps_tick(self) -> bool {
        self.comes_back() || self == Group::Folders
    }
}
