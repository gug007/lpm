//! Why a repo's `.lpm.yml` doesn't load. It then counts as empty, so what it
//! holds leaves the project without a word unless the project says so.
use std::path::Path;
use std::sync::LazyLock;

use serde::Serialize;
use serde_norway::Value;

use super::repo_trust::{parsed, Memo};
use super::{check, ActionsYaml, ProjectYaml};

#[derive(Serialize, Clone, Debug, PartialEq)]
pub(super) struct RepoLoadError {
    /// The problem in words, naming its line.
    error: String,
    /// The file still gives its actions: they're read apart from the services
    /// and profiles, one of which is written wrong.
    actions: bool,
}

static ERRORS: LazyLock<Memo<Option<RepoLoadError>>> = LazyLock::new(Default::default);

/// None while the folder's file loads, or it has none. A remote project's is on
/// its host, where lpm doesn't read it.
pub(super) fn error(root: &str, is_remote: bool) -> Option<RepoLoadError> {
    if is_remote || root.is_empty() {
        return None;
    }
    (*parsed(&ERRORS, Path::new(root).join(".lpm.yml"), load_error)).clone()
}

fn load_error(content: &[u8]) -> Option<RepoLoadError> {
    let err = serde_norway::from_slice::<ProjectYaml>(content).err()?;
    // Empty, or nothing but comments: there is nothing in it to lose.
    if matches!(serde_norway::from_slice::<Value>(content), Ok(Value::Null)) {
        return None;
    }
    Some(RepoLoadError {
        error: check::explain_load_error(content, &err),
        actions: serde_norway::from_slice::<ActionsYaml>(content)
            .is_ok_and(|y| !(y.actions.is_empty() && y.terminals.is_empty())),
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    const GOOD: &str = "services:\n  web: npm run dev\nactions:\n  test: npm test\n";

    #[test]
    fn a_file_that_loads_has_no_error() {
        for text in [GOOD, "", "\n", "# nothing yet\n", "services:\n"] {
            assert_eq!(load_error(text.as_bytes()), None, "{text:?}");
        }
    }

    #[test]
    fn a_syntax_error_names_its_line_and_loses_everything() {
        let text =
            "services:\n  web:\n    cmd: npm run dev\n   port: 3000\nactions:\n  test: npm test\n";
        let broken = load_error(text.as_bytes()).unwrap();
        assert!(broken.error.contains("line 4"), "{}", broken.error);
        assert!(!broken.actions);
    }

    #[test]
    fn a_conflict_left_in_the_file_is_an_error() {
        let text = format!("<<<<<<< HEAD\n{GOOD}=======\n{GOOD}>>>>>>> theirs\n");
        assert!(load_error(text.as_bytes()).is_some());
    }

    #[test]
    fn a_wrong_service_loses_the_services_and_keeps_the_actions() {
        let text =
            "services:\n  web:\n    cmd: npm run dev\n    port: abc\nactions:\n  test: npm test\n";
        let broken = load_error(text.as_bytes()).unwrap();
        assert!(broken.error.contains("port (line 4)"), "{}", broken.error);
        assert!(broken.actions);
    }

    #[test]
    fn it_follows_the_folders_file() {
        let dir = tempfile::tempdir().unwrap();
        let file = dir.path().join(".lpm.yml");
        let root = dir.path().to_string_lossy();
        assert_eq!(error(&root, false), None);
        std::fs::write(&file, "services: [web").unwrap();
        assert!(error(&root, false).is_some());
        assert_eq!(error(&root, true), None);
        std::fs::write(&file, GOOD).unwrap();
        assert_eq!(error(&root, false), None);
    }
}
