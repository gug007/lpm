//! The caches that can be emptied by hand, where their tools keep them by
//! default. One moved elsewhere isn't looked for.
use super::is_real_dir;
use super::tools::Tool;
use std::path::{Path, PathBuf};

pub(super) struct Cache {
    pub id: &'static str,
    pub tool: Tool,
    /// Which one of the tool's it is where it has several.
    pub part: Option<&'static str>,
    pub path: PathBuf,
    /// Left in place: Go's fuzzing finds are the user's, not a cache.
    pub keep: Option<&'static str>,
    /// What else to say about it.
    pub note: Option<&'static str>,
}

impl Cache {
    fn new(id: &'static str, tool: Tool, path: PathBuf) -> Self {
        Cache {
            id,
            tool,
            part: None,
            path,
            keep: None,
            note: None,
        }
    }

    pub fn title(&self) -> String {
        match self.part {
            Some(part) => format!("{} · {part}", self.tool.name()),
            None => self.tool.name().into(),
        }
    }
}

fn all(home: &Path, caches: &Path) -> Vec<Cache> {
    let npm = if cfg!(windows) {
        caches.join("npm-cache/_cacache")
    } else {
        home.join(".npm/_cacache")
    };
    let (yarn, pip, gyp) = if cfg!(windows) {
        ("Yarn/Cache", "pip/Cache", "node-gyp/Cache")
    } else if cfg!(target_os = "macos") {
        ("Yarn", "pip", "node-gyp")
    } else {
        ("yarn", "pip", "node-gyp")
    };
    // Builds read these themselves, not something installed from them.
    let sources = |id, tool, path| Cache {
        note: Some("The next build downloads it again"),
        ..Cache::new(id, tool, path)
    };
    let mut out = vec![
        Cache::new("npm", Tool::Npm, npm),
        Cache::new("yarn", Tool::Yarn, caches.join(yarn)),
        Cache::new("pip", Tool::Pip, caches.join(pip)),
        Cache::new("node-gyp", Tool::NodeGyp, caches.join(gyp)),
        Cache::new("gradle", Tool::Gradle, home.join(".gradle/caches")),
        Cache {
            keep: Some("fuzz"),
            ..Cache::new("go", Tool::Go, caches.join("go-build"))
        },
        Cache {
            part: Some("modules"),
            ..sources("go-modules", Tool::GoModules, home.join("go/pkg/mod"))
        },
        Cache {
            // Tells backups to leave the folder out.
            keep: Some("CACHEDIR.TAG"),
            ..sources("cargo", Tool::Cargo, home.join(".cargo/registry"))
        },
        Cache {
            part: Some("Git sources"),
            keep: Some("CACHEDIR.TAG"),
            ..sources("cargo-git", Tool::Cargo, home.join(".cargo/git"))
        },
        sources("swift", Tool::Swift, caches.join("org.swift.swiftpm")),
    ];
    if cfg!(target_os = "macos") {
        let pods = caches.join("CocoaPods");
        out.push(Cache::new("cocoapods", Tool::CocoaPods, pods));
    }
    out
}

pub(super) fn here() -> Vec<Cache> {
    let (Some(home), Some(caches)) = (dirs::home_dir(), dirs::cache_dir()) else {
        return Vec::new();
    };
    let mut here = all(&home, &caches);
    here.retain(|cache| is_real_dir(&cache.path));
    here
}

#[cfg(test)]
pub(super) mod tests {
    use super::*;

    pub fn named(home: &Path, id: &str) -> Cache {
        let caches = home.join("Caches");
        all(home, &caches).into_iter().find(|c| c.id == id).unwrap()
    }

    #[test]
    fn every_cache_has_its_own_id_name_and_place() {
        let caches = all(Path::new("/home/me"), Path::new("/home/me/caches"));
        for (i, a) in caches.iter().enumerate() {
            for b in &caches[i + 1..] {
                assert_ne!(a.id, b.id);
                assert_ne!(a.title(), b.title());
                assert!(!a.path.starts_with(&b.path) && !b.path.starts_with(&a.path));
            }
        }
    }
}
