use super::*;

fn note(path: &str, line: u64, side: &str, body: &str) -> LineNote {
    LineNote {
        path: path.into(),
        line,
        start_line: None,
        side: side.into(),
        body: body.into(),
    }
}

#[test]
fn a_review_carries_its_verdict_commit_and_line_notes() {
    let notes = [
        note("src/retry.ts", 18, "RIGHT", " Cap the jitter. "),
        note("src/old.ts", 4, "LEFT", "Why remove this?"),
        note("src/x.ts", 0, "RIGHT", "no line"),
        note("src/y.ts", 3, "RIGHT", "  "),
    ];
    let review = payload("approve", " Looks good ", "abc123", &notes).unwrap();
    assert_eq!(review["event"], "APPROVE");
    assert_eq!(review["body"], "Looks good");
    assert_eq!(review["commit_id"], "abc123");
    assert_eq!(
        review["comments"],
        json!([
            {"path": "src/retry.ts", "line": 18, "side": "RIGHT", "body": "Cap the jitter."},
            {"path": "src/old.ts", "line": 4, "side": "LEFT", "body": "Why remove this?"}
        ])
    );
}

#[test]
fn a_note_on_several_lines_says_where_it_begins() {
    let from = |start: u64, line: u64| LineNote {
        start_line: Some(start),
        ..note("a.ts", line, "LEFT", "x")
    };
    let review = payload("comment", "", "", &[from(3, 5), from(5, 5), from(0, 5)]).unwrap();
    let whole = json!({"path": "a.ts", "line": 5, "side": "LEFT", "body": "x"});
    assert_eq!(
        review["comments"],
        json!([
            {"path": "a.ts", "line": 5, "side": "LEFT", "body": "x", "start_line": 3, "start_side": "LEFT"},
            whole,
            whole
        ])
    );
}

#[test]
fn asking_for_changes_needs_words_and_a_comment_needs_something() {
    assert!(payload("changes", " ", "", &[]).is_err());
    assert!(payload("comment", "", "", &[]).is_err());
    let notes = [note("a.ts", 1, "RIGHT", "Typo")];
    let comment = payload("comment", "", "", &notes).unwrap();
    assert_eq!(comment["event"], "COMMENT");
    assert!(comment.get("commit_id").is_none());
    assert_eq!(payload("approve", "", "", &[]).unwrap()["event"], "APPROVE");
    assert!(payload("merge", "x", "", &[]).is_err());
}

#[test]
fn a_note_reads_its_side_from_the_phone_or_defaults_to_the_new_file() {
    let notes: Vec<LineNote> = serde_json::from_value(json!([
        {"path": "a.ts", "line": 2, "body": "x"},
        {"path": "a.ts", "line": 3, "side": "LEFT", "body": "y"}
    ]))
    .unwrap();
    assert_eq!(notes[0].side, "RIGHT");
    assert_eq!(notes[1].side, "LEFT");
}

#[test]
fn githubs_refusals_read_plainly() {
    assert_eq!(
        plain_error("gh: Unprocessable Entity (HTTP 422)\nCan not approve your own pull request"),
        "You can't approve your own pull request."
    );
    assert!(
        plain_error("pull_request_review_thread.line must be part of the diff")
            .starts_with("A note is on a line")
    );
    assert!(
        plain_error("pull_request_review_thread.commit_id is not part of the pull request")
            .starts_with("The commits you reviewed were replaced")
    );
    assert_eq!(plain_error("something else"), "something else");
}

#[test]
fn reviewer_choices_leave_out_the_author_and_keep_everyone_asked() {
    let view = json!({
        "author": {"login": "you"},
        "reviewRequests": [{"login": "sam"}, {"slug": "acme/web"}],
        "latestReviews": [{"author": {"login": "priya"}, "state": "APPROVED"},
                          {"author": {"login": "you"}, "state": "COMMENTED"}]
    });
    let c = choices(&view, vec!["you".into(), "Dana".into(), "sam".into()]);
    assert_eq!(c.requested, vec!["sam", "acme/web"]);
    assert_eq!(c.reviewed.len(), 1);
    assert_eq!(c.candidates, vec!["acme/web", "Dana", "priya", "sam"]);
}

#[test]
fn reviewer_names_cannot_pass_for_flags() {
    assert!(valid_reviewer("dana"));
    assert!(valid_reviewer("acme/web-team"));
    assert!(!valid_reviewer("--repo=evil/x"));
    assert!(!valid_reviewer("a b"));
    assert!(!valid_reviewer(""));
}

#[test]
fn a_team_asked_to_review_reads_as_org_and_slug() {
    let view = json!({
        "author": { "login": "you" },
        "url": "https://github.com/acme/web/pull/42",
        "reviewRequests": [{ "login": "dana" }, { "slug": "core", "name": "Core" }],
        "latestReviews": []
    });
    let c = choices(&view, vec![]);
    assert_eq!(c.requested, vec!["dana", "acme/core"]);
    assert!(c.candidates.contains(&"acme/core".to_string()));
    assert!(valid_reviewer("acme/core"));
}
