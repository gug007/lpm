use super::*;
use crate::agent_conversation::{NoticeKind, ToolCall};

fn item(id: &str, body: Body) -> Item {
    Item {
        id: id.to_string(),
        at: None,
        body,
    }
}

fn prompt(id: &str, text: &str) -> Item {
    item(
        id,
        Body::Prompt {
            text: text.into(),
            images: 0,
            turn: None,
            origin: None,
            checkpoint: None,
        },
    )
}

fn answer(id: &str, text: &str) -> Item {
    item(
        id,
        Body::Text {
            text: text.into(),
            media: Vec::new(),
        },
    )
}

fn edit(id: &str, path: &str, added: usize, removed: usize) -> Item {
    let mut call = ToolCall::file(What::Edit, "Edited", path);
    call.added = Some(added);
    call.removed = Some(removed);
    item(id, Body::Tool(call))
}

fn run(id: &str, command: &str, state: ToolState) -> Item {
    let mut call = ToolCall::new(What::Run, "Ran", command).code();
    call.state = state;
    item(id, Body::Tool(call))
}

fn handoff<'a>(
    c: &'a Conversation,
    git: Option<&'a GitFacts>,
    reason: Option<&'a str>,
) -> Handoff<'a> {
    Handoff {
        from_cli: "claude",
        from: "Claude",
        to: "Codex",
        date: "2026-11-30",
        time: "14:02",
        reason,
        git,
        transcript: "/home/me/.claude/projects/app/s.jsonl",
        conversation: c,
    }
}

fn git(changed: usize) -> GitFacts {
    GitFacts {
        branch: "feat/retry".into(),
        changed,
        insertions: 40,
        deletions: 2,
    }
}

#[test]
fn reads_what_the_conversation_came_to() {
    let items = [
        prompt("p1", "Retry failed webhooks\nwith a backoff"),
        edit("e1", "/work/app/app/jobs/retry.rb", 30, 0),
        run("r1", "bin/rails test", ToolState::Done),
        edit("e2", "/work/app/app/jobs/retry.rb", 4, 1),
        edit("e3", "/elsewhere/notes.md", 0, 3),
        run("r2", "bin/rails test", ToolState::Done),
        answer("a1", "Added the retry job."),
    ];
    let c = Conversation::read(&items, false, "/work/app");
    assert_eq!(
        c.goal.as_deref(),
        Some("Retry failed webhooks with a backoff")
    );
    assert_eq!(c.prompts, ["Retry failed webhooks with a backoff"]);
    assert_eq!(c.answer.as_deref(), Some("Added the retry job."));
    assert_eq!(
        c.edits,
        [
            FileEdit {
                path: "app/jobs/retry.rb".into(),
                added: 34,
                removed: 1
            },
            FileEdit {
                path: "/elsewhere/notes.md".into(),
                added: 0,
                removed: 3
            },
        ]
    );
    assert_eq!(
        c.commands,
        ["`bin/rails test`"],
        "a command run twice is listed once"
    );
    assert!(!c.unfinished);
    assert!(c.notices.is_empty());
}

#[test]
fn a_described_command_reads_as_words() {
    let call = ToolCall::new(What::Run, "Ran", "Run the unit tests");
    let c = Conversation::read(
        &[prompt("p1", "Test it"), item("r1", Body::Tool(call))],
        false,
        "",
    );
    assert_eq!(c.commands, ["Run the unit tests"]);
}

#[test]
fn a_request_without_an_answer_is_unfinished_and_keeps_its_notices() {
    let items = [
        prompt("p1", "First"),
        answer("a1", "Done first."),
        prompt("p2", "Second"),
        run("r1", "npm test", ToolState::Running),
        item(
            "n1",
            Body::Notice {
                text: "Claude usage limit reached".into(),
                notice: NoticeKind::Error,
                turn: None,
                resumed: false,
            },
        ),
    ];
    let c = Conversation::read(&items, false, "/work/app");
    assert!(c.unfinished);
    assert_eq!(c.answer.as_deref(), Some("Done first."));
    assert_eq!(c.notices, ["Claude usage limit reached"]);

    let answered = [
        prompt("p1", "First"),
        answer("a1", "Done."),
        run("r1", "ls", ToolState::Running),
    ];
    assert!(
        Conversation::read(&answered, false, "").unfinished,
        "a tool still running is unfinished"
    );
}

#[test]
fn keeps_the_newest_requests_and_counts_the_rest() {
    let items: Vec<Item> = (1..=11)
        .map(|n| prompt(&format!("p{n}"), &format!("ask {n}")))
        .collect();
    let c = Conversation::read(&items, false, "");
    assert_eq!(c.earlier, 3);
    assert_eq!(c.prompts.first().map(String::as_str), Some("ask 4"));
    assert_eq!(c.prompts.last().map(String::as_str), Some("ask 11"));
    assert_eq!(c.goal.as_deref(), Some("ask 1"));
}

#[test]
fn a_new_session_follows_the_memory_layout() {
    let items = [
        prompt("p1", "Retry failed webhooks"),
        edit("e1", "/work/app/app/jobs/retry.rb", 34, 1),
        run("r1", "bin/rails test", ToolState::Done),
        answer("a1", "Added the job.\n\nNext I'd wire the backoff."),
    ];
    let c = Conversation::read(&items, false, "/work/app");
    let facts = git(3);
    let doc = new_session(
        "Retry failed webhooks",
        &handoff(&c, Some(&facts), Some("Work hit its 5-hour limit")),
    );
    let expected = "# Retry failed webhooks

## Goal
Retry failed webhooks

## Current state
Handed over from Claude to Codex on 2026-11-30 at 14:02 (Work hit its 5-hour limit). On branch `feat/retry`, with 3 uncommitted files (+40 −2). The newest timeline entry sums up the conversation so far, and Claude's full transcript is at `/home/me/.claude/projects/app/s.jsonl`.

## Timeline

### 2026-11-30 14:02 — claude, saved by lpm for Codex
- Asked:
  - Retry failed webhooks
- Last answer from Claude:

  Added the job.

  Next I'd wire the backoff.

- Changed: `app/jobs/retry.rb` (+34 −1)
- Ran: `bin/rails test`
- Open: Work hit its 5-hour limit.
- Next: Continue from the last answer. Check `git status` and `git diff` first: 3 files have uncommitted changes.
";
    assert_eq!(doc, expected);
}

#[test]
fn an_unfinished_handover_says_so() {
    let items = [
        prompt("p1", "Fix the leak"),
        run("r1", "pytest", ToolState::Running),
    ];
    let c = Conversation::read(&items, true, "");
    let doc = new_session("Fix the leak", &handoff(&c, Some(&git(0)), None));
    assert!(
        doc.contains("Fix the leak (the earliest request lpm could read"),
        "{doc}"
    );
    assert!(doc.contains("with nothing uncommitted."), "{doc}");
    assert!(
        doc.contains("- Open: The last request was still in progress"),
        "{doc}"
    );
    assert!(doc.contains("- Next: Finish the last request.\n"), "{doc}");
    assert!(!doc.contains("Last answer"), "{doc}");
}

#[test]
fn an_entry_goes_at_the_end_of_the_timeline() {
    let doc = "# Auth\n\n## Goal\nShip it.\n\n## Current state\nHalf done.\n\n## Timeline\n\n### 2026-11-29 10:00 — codex\n- Done: login\n";
    let out = append_entry(doc, "### new\n- Next: more\n");
    assert!(out.starts_with(doc.trim_end()));
    assert!(
        out.ends_with("- Done: login\n\n### new\n- Next: more\n"),
        "{out}"
    );

    let bare = append_entry("# Notes\n\nSome text.\n\n", "### new\n");
    assert_eq!(bare, "# Notes\n\nSome text.\n\n## Timeline\n\n### new\n");
}

#[test]
fn names_come_from_the_title() {
    assert_eq!(
        slug_of("Retry failed webhooks with a backoff for a day"),
        "retry-failed-webhooks-with-a"
    );
    assert_eq!(
        slug_of("Fix: the train/test leak!"),
        "fix-the-train-test-leak"
    );
    assert_eq!(slug_of("Écrire la doc"), "la-doc");
    assert_eq!(slug_of("日本語のみ"), "handover");
    assert_eq!(
        slug_of(&"x".repeat(80)),
        "handover",
        "one word past the limit names nothing"
    );
    assert!(crate::session_memory_files::is_valid_name(&slug_of(
        "--Spaced   out--"
    )));
}

#[test]
fn the_title_prefers_the_conversation_title() {
    let c = Conversation::read(&[prompt("p1", "Retry failed webhooks")], false, "");
    assert_eq!(
        session_title(Some("Webhook retries"), &c),
        "Webhook retries"
    );
    assert_eq!(session_title(Some("  "), &c), "Retry failed webhooks");
    assert_eq!(
        session_title(None, &Conversation::default()),
        "Handed-over work"
    );
}
