//! Where a project lives: its `name`, and its `root` or `ssh`. A config written
//! over the project's file must keep it, or the project is renamed or loses
//! its folder.

use serde_norway::{Mapping, Value};

const IDENTITY: &[&str] = &["name", "root", "ssh"];

/// `drafted` with the project's own identity from `current` in place of any
/// it brings: an agent drafting a config is told the name and root, but can
/// still write others or leave them out.
pub(crate) fn keep_identity(drafted: &str, current: &str) -> String {
    let Ok(Value::Mapping(now)) = serde_norway::from_str::<Value>(current) else {
        return drafted.to_string();
    };
    let identity: Mapping = IDENTITY
        .iter()
        .filter_map(|key| Some((Value::from(*key), now.get(*key)?.clone())))
        .collect();
    if identity.is_empty() {
        return drafted.to_string();
    }
    let Ok(head) = serde_norway::to_string(&identity) else {
        return drafted.to_string();
    };
    format!("{head}{}", without_identity(drafted))
}

fn without_identity(yaml: &str) -> String {
    let mut skipping = false;
    let mut out = String::new();
    for line in yaml.lines() {
        if line.trim_end() == "---" {
            continue;
        }
        if !line.is_empty() && !line.starts_with([' ', '\t']) {
            skipping = IDENTITY.iter().any(|key| {
                line.strip_prefix(key)
                    .is_some_and(|rest| rest.starts_with(':'))
            });
        }
        if !skipping {
            out.push_str(line);
            out.push('\n');
        }
    }
    out
}

/// Refuses a save that takes away the `root` or `ssh` the project has now.
pub(crate) fn refuse_losing_place(current: &str, next: &str) -> Result<(), String> {
    if has_place(current) && !has_place(next) {
        return Err("set either root or ssh: without one the project has no folder".into());
    }
    Ok(())
}

fn has_place(content: &str) -> bool {
    let Ok(Value::Mapping(doc)) = serde_norway::from_str::<Value>(content) else {
        return false;
    };
    let root = doc
        .get("root")
        .and_then(Value::as_str)
        .is_some_and(|root| !root.trim().is_empty());
    root || doc.get("ssh").is_some_and(|ssh| !ssh.is_null())
}

#[cfg(test)]
mod tests {
    use super::*;

    const CURRENT: &str =
        "name: shop\nroot: ~/Projects/shop\nservices:\n  app:\n    cmd: npm run dev\n";

    #[test]
    fn a_draft_keeps_the_projects_name_and_root() {
        let drafted =
            "---\nname: placeholder\nservices:\n  web:\n    cmd: npm run dev\n    port: 3000\n";
        assert_eq!(
            keep_identity(drafted, CURRENT),
            "name: shop\nroot: ~/Projects/shop\nservices:\n  web:\n    cmd: npm run dev\n    port: 3000\n"
        );
    }

    #[test]
    fn a_draft_loses_an_ssh_block_it_made_up() {
        let current = "name: box\nssh:\n  host: example.test\n  user: me\n  dir: /srv/app\n";
        let drafted = "name: box\nroot: /srv/app\nssh:\n  host: other\n  user: x\n# services\nservices:\n  api:\n    cmd: make run\n";
        let kept = keep_identity(drafted, current);
        assert_eq!(
            kept,
            "name: box\nssh:\n  host: example.test\n  user: me\n  dir: /srv/app\n# services\nservices:\n  api:\n    cmd: make run\n"
        );
        assert!(has_place(&kept));
    }

    #[test]
    fn an_unreadable_current_file_leaves_the_draft_alone() {
        assert_eq!(keep_identity("services: {}\n", ": :"), "services: {}\n");
    }

    #[test]
    fn a_save_cannot_take_the_projects_folder_away() {
        let rootless = "name: shop\nservices:\n  app:\n    cmd: npm run dev\n";
        assert!(refuse_losing_place(CURRENT, rootless).is_err());
        assert!(refuse_losing_place(CURRENT, "name: shop\nroot: \"\"\n").is_err());
        assert!(refuse_losing_place(CURRENT, "name: shop\nroot: ~/elsewhere\n").is_ok());
        assert!(refuse_losing_place(CURRENT, "name: shop\nssh:\n  host: h\n").is_ok());
        assert!(refuse_losing_place("", rootless).is_ok());
        assert!(refuse_losing_place(rootless, rootless).is_ok());
    }
}
