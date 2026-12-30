use super::*;

fn changes(diff: Option<&str>, others: &[&str]) -> Changes {
    Changes {
        diff: diff.map(str::to_string),
        others: others.iter().map(|o| o.to_string()).collect(),
        url: None,
        problem: None,
    }
}

#[test]
fn shows_the_changed_lines_without_the_names_of_the_files() {
    let diff = "diff --git a/SKILL.md b/SKILL.md\nindex 1..2 100644\n--- a/SKILL.md\n+++ b/SKILL.md\n\
                @@ -1,2 +1,2 @@\n one\n-two\n+2\n\\ No newline at end of file\n";
    assert_eq!(
        describe(&changes(Some(diff), &[])),
        "@@ -1,2 +1,2 @@\n one\n-two\n+2"
    );
}

#[test]
fn says_when_only_other_files_change_or_nothing_does() {
    let same = changes(Some(""), &["run.sh", "references/plans.md"]);
    assert_eq!(
        describe(&same),
        "SKILL.md stays the same\n\n2 more files: run.sh, references/plans.md"
    );
    assert_eq!(describe(&changes(Some(""), &[])), "nothing changes");
}

#[test]
fn still_gives_the_link_when_the_source_cant_be_read() {
    let mut unread = changes(None, &[]);
    unread.url = Some("https://github.com/acme/skills".into());
    assert_eq!(describe(&unread), "https://github.com/acme/skills");
}

#[test]
fn text_from_the_repository_cannot_steer_the_terminal() {
    let sent = "@@ -0,0 +1 @@\n+\u{1b}[2Jgone\u{7}\ttab\n";
    assert_eq!(
        describe(&changes(Some(sent), &[])),
        "@@ -0,0 +1 @@\n+[2Jgone\ttab"
    );
}
