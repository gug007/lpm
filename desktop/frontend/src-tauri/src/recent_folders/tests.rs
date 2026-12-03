use super::agents::object_keys;
use super::editors::{file_uri_path, jetbrains_label, recent_projects, workspace_folder};
use super::*;
use std::collections::{HashMap, HashSet};

struct FakeDisk {
    dirs: HashSet<PathBuf>,
    repos: HashMap<PathBuf, PathBuf>,
}

impl FakeDisk {
    fn new(dirs: &[&str], repos: &[(&str, &str)]) -> Self {
        Self {
            dirs: dirs.iter().map(PathBuf::from).collect(),
            repos: repos
                .iter()
                .map(|(a, b)| (PathBuf::from(a), PathBuf::from(b)))
                .collect(),
        }
    }
}

impl Disk for FakeDisk {
    fn is_dir(&self, path: &Path) -> bool {
        self.dirs.contains(path)
    }
    fn repo_root(&self, dir: &Path, _home: &Path) -> PathBuf {
        self.repos
            .get(dir)
            .cloned()
            .unwrap_or_else(|| dir.to_path_buf())
    }
}

fn places() -> Places {
    Places {
        home: PathBuf::from("/Users/me"),
        skipped: vec![
            PathBuf::from("/tmp"),
            PathBuf::from("/Users/me/Library/Application Support"),
        ],
        guarded: vec![
            (PathBuf::from("/Users/me/Documents"), "Documents"),
            (PathBuf::from("/Volumes"), "an external drive"),
        ],
    }
}

fn seen(path: &str, app: &'static str, used_at: Option<i64>) -> Seen {
    Seen {
        path: PathBuf::from(path),
        app,
        label: app.to_string(),
        used_at,
    }
}

fn paths(folders: &[RecentFolder]) -> Vec<&str> {
    folders.iter().map(|f| f.path.as_str()).collect()
}

#[cfg(unix)]
#[test]
fn merge_folds_subfolders_into_their_repo_and_keeps_every_app() {
    let disk = FakeDisk::new(
        &["/Users/me/code/shop", "/Users/me/code/shop/web"],
        &[("/Users/me/code/shop/web", "/Users/me/code/shop")],
    );
    let folders = rank(merge(
        vec![
            seen("/Users/me/code/shop/web", "cursor", Some(300)),
            seen("/Users/me/code/shop/", "claude", Some(100)),
            seen("/Users/me/code/shop", "claude", Some(200)),
        ],
        &places(),
        &disk,
    ));
    assert_eq!(paths(&folders), ["/Users/me/code/shop"]);
    assert_eq!(folders[0].name, "shop");
    let uses: Vec<_> = folders[0].uses.iter().map(|u| (u.app, u.used_at)).collect();
    assert_eq!(uses, [("cursor", Some(300)), ("claude", Some(200))]);
}

#[cfg(unix)]
#[test]
fn merge_drops_missing_temp_hidden_and_home_folders() {
    let disk = FakeDisk::new(
        &[
            "/Users/me",
            "/tmp/scratch",
            "/Users/me/.config/thing",
            "/Users/me/code/app/node_modules/x",
            "/Users/me/Library/Application Support/Code",
            "/Users/me/code/kept",
        ],
        &[],
    );
    let folders = merge(
        vec![
            seen("/Users/me", "claude", Some(1)),
            seen("/Users/me/code/gone", "claude", Some(1)),
            seen("/tmp/scratch", "claude", Some(1)),
            seen("/Users/me/.config/thing", "claude", Some(1)),
            seen("/Users/me/code/app/node_modules/x", "codex", Some(1)),
            seen(
                "/Users/me/Library/Application Support/Code",
                "codex",
                Some(1),
            ),
            seen("/Users/me/code/kept", "codex", Some(1)),
        ],
        &places(),
        &disk,
    );
    assert_eq!(paths(&folders), ["/Users/me/code/kept"]);
}

#[cfg(unix)]
#[test]
fn guarded_folders_are_listed_unread_but_never_the_place_itself() {
    let disk = FakeDisk::new(&[], &[]);
    let folders = rank(merge(
        vec![
            seen("/Users/me/Documents/thesis", "cursor", Some(5)),
            seen("/Users/me/Documents", "cursor", Some(9)),
            seen("/Volumes/Backup", "cursor", Some(9)),
            seen("/Volumes/Backup/site", "vscode", Some(4)),
        ],
        &places(),
        &disk,
    ));
    assert_eq!(
        paths(&folders),
        ["/Users/me/Documents/thesis", "/Volumes/Backup/site"]
    );
    assert_eq!(folders[0].protected_place, Some("Documents"));
    assert_eq!(folders[1].protected_place, Some("an external drive"));
}

#[cfg(unix)]
#[test]
fn rank_puts_newest_first_then_more_apps_then_undated() {
    let disk = FakeDisk::new(
        &["/Users/me/a", "/Users/me/b", "/Users/me/c", "/Users/me/d"],
        &[],
    );
    let folders = rank(merge(
        vec![
            seen("/Users/me/a", "gemini", None),
            seen("/Users/me/b", "claude", Some(50)),
            seen("/Users/me/c", "claude", Some(90)),
            seen("/Users/me/d", "claude", Some(50)),
            seen("/Users/me/d", "codex", Some(10)),
        ],
        &places(),
        &disk,
    ));
    assert_eq!(
        paths(&folders),
        ["/Users/me/c", "/Users/me/d", "/Users/me/b", "/Users/me/a"]
    );
}

#[test]
fn worktree_main_reads_linked_worktrees_only() {
    assert_eq!(
        worktree_main("gitdir: /Users/me/code/shop/.git/worktrees/fix-cart\n"),
        Some(PathBuf::from("/Users/me/code/shop"))
    );
    assert_eq!(
        worktree_main(r"gitdir: C:\code\shop\.git\worktrees\fix"),
        Some(PathBuf::from(r"C:\code\shop"))
    );
    assert_eq!(worktree_main("gitdir: ../.git/modules/vendor"), None);
}

#[test]
fn workspace_json_gives_local_folders_only() {
    assert_eq!(
        workspace_folder(br#"{"folder":"file:///Users/me/My%20App"}"#),
        (!cfg!(windows)).then(|| PathBuf::from("/Users/me/My App"))
    );
    assert_eq!(
        workspace_folder(br#"{"folder":"vscode-remote://ssh-remote%2Bbox/srv/app"}"#),
        None
    );
    assert_eq!(
        workspace_folder(br#"{"workspace":"file:///Users/me/all.code-workspace"}"#),
        None
    );
    assert_eq!(
        file_uri_path("file:///c%3A/Users/me/app", true),
        Some(r"c:\Users\me\app".into())
    );
    assert_eq!(file_uri_path("file://server/share/app", false), None);
}

#[test]
fn jetbrains_labels_come_from_versioned_folders() {
    assert_eq!(
        jetbrains_label("WebStorm2024.3").as_deref(),
        Some("WebStorm")
    );
    assert_eq!(
        jetbrains_label("IntelliJIdea2025.1").as_deref(),
        Some("IntelliJ IDEA")
    );
    assert_eq!(
        jetbrains_label("PyCharmCE2024.2").as_deref(),
        Some("PyCharm")
    );
    assert_eq!(jetbrains_label("consentOptions"), None);
}

#[test]
fn recent_projects_xml_reads_paths_and_activation_time() {
    let xml = r#"<application>
  <component name="RecentProjectsManager">
    <option name="additionalInfo">
      <map>
        <entry key="$USER_HOME$/WebstormProjects/tokens">
          <value>
            <RecentProjectMetaInfo frameTitle="tokens">
              <option name="activationTimestamp" value="1732000000000" />
              <option name="projectOpenTimestamp" value="1731000000000" />
            </RecentProjectMetaInfo>
          </value>
        </entry>
        <entry key="/opt/R&amp;D/app">
          <value>
            <RecentProjectMetaInfo>
              <option name="projectOpenTimestamp" value="1730000000000" />
            </RecentProjectMetaInfo>
          </value>
        </entry>
      </map>
    </option>
  </component>
</application>"#;
    assert_eq!(
        recent_projects(xml, Path::new("/Users/me")),
        [
            (
                PathBuf::from("/Users/me/WebstormProjects/tokens"),
                Some(1732000000000)
            ),
            (PathBuf::from("/opt/R&D/app"), Some(1730000000000)),
        ]
    );
}

#[test]
fn object_keys_reads_claude_and_gemini_registries() {
    assert_eq!(
        object_keys(
            br#"{"projects":{"/Users/me/a":{},"/Users/me/b":{}}}"#,
            Some("projects"),
            |_| true
        ),
        ["/Users/me/a", "/Users/me/b"]
    );
    assert_eq!(
        object_keys(
            br#"{"/Users/me/a":"TRUST_FOLDER","/Users/me/b":"DO_NOT_TRUST"}"#,
            None,
            |v| v.as_str() != Some("DO_NOT_TRUST")
        ),
        ["/Users/me/a"]
    );
    assert!(object_keys(b"not json", None, |_| true).is_empty());
}

#[test]
fn stack_comes_from_top_level_files() {
    let names = |list: &[&str]| list.iter().map(|s| s.to_string()).collect::<Vec<_>>();
    assert_eq!(
        stack_from_names(&names(&["Cargo.toml", "package.json"])),
        Some("Rust")
    );
    assert_eq!(
        stack_from_names(&names(&["Gemfile", "package.json"])),
        Some("Ruby")
    );
    assert_eq!(
        stack_from_names(&names(&["package.json", "README.md"])),
        Some("Node")
    );
    assert_eq!(stack_from_names(&names(&["App.xcodeproj"])), Some("Swift"));
    assert_eq!(stack_from_names(&names(&["main.tf"])), Some("Terraform"));
    assert_eq!(stack_from_names(&names(&["notes.md"])), None);
}
