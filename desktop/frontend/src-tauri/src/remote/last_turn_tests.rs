use super::*;
use crate::agent_checkpoint_git::snapshot;
use crate::agent_checkpoint_git::tests::{repo_dir, write};
use crate::git::changed_files_between;

#[test]
fn a_turn_is_listed_and_read_between_its_two_copies() {
    let (_d, root, repo) = repo_dir();
    let start = snapshot(&root, &repo, None).unwrap();
    write(&root, "a.txt", "a by the turn\n");
    let end = snapshot(&root, &repo, None).unwrap();
    write(&root, "a.txt", "a by hand, later\n");
    let turn = LastTurn {
        files: changed_files_between(&root, &start.commit, &end.commit).unwrap(),
        base: start.commit,
        head: end.commit,
        at: 7,
        agent: "claude".into(),
        running: false,
    };

    let listed = files_reply("p", Some(turn));
    assert_eq!(listed["turn"]["files"][0]["path"], "a.txt");
    assert_eq!(listed["turn"]["agent"], "claude");
    let ask = json!({
        "base": listed["turn"]["base"], "head": listed["turn"]["head"], "paths": ["a.txt"],
    });
    let read = diffs_reply("p", &root, &ask).unwrap();
    let diff = read["files"][0]["diff"].as_str().unwrap();
    assert!(
        diff.contains("+a by the turn") && !diff.contains("by hand"),
        "{diff}"
    );
}

#[test]
fn no_turn_is_no_error_and_only_a_saved_copy_can_be_read() {
    assert_eq!(files_reply("p", None)["turn"], Value::Null);
    let ask = json!({ "base": "--output=x", "head": "HEAD", "paths": ["a.txt"] });
    assert!(diffs_reply("p", "/", &ask).is_err());
}
