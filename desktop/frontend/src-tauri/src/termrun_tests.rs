use super::*;

fn start(line: &str) -> Mark {
    Mark::Start(line.into())
}

fn ended(change: Option<Change>) -> Ended {
    match change {
        Some(Change::Ended(ended)) => ended,
        other => panic!("expected an end, got {other:?}"),
    }
}

#[test]
fn names_say_the_program_and_what_it_does() {
    for (line, name) in [
        ("pnpm test", "pnpm test"),
        ("docker compose up -d", "docker compose up"),
        ("NODE_ENV=production pnpm build", "pnpm build"),
        ("curl -H 'Authorization: Bearer abc' https://x", "curl"),
        ("cat log.txt | grep error", "cat log.txt"),
        ("./scripts/deploy.sh production", "deploy.sh production"),
        ("python manage.py runserver", "python manage.py"),
        (
            "a-very-long-program-name-indeed",
            "a-very-long-program-nam…",
        ),
        ("", ""),
        ("FOO=1", ""),
    ] {
        assert_eq!(command_name(line), name, "{line:?}");
    }
}

#[test]
fn a_named_command_ends_with_its_code_and_time() {
    let mut t = Tracked::default();
    assert_eq!(
        t.mark(&Mark::End(0), 5),
        None,
        "a prompt before anything ran"
    );
    assert_eq!(t.mark(&start("npm test"), 1_000), Some(Change::Started));
    let run = t.run.clone().unwrap();
    assert_eq!((run.name.as_str(), run.since), ("npm test", Some(1_000)));
    let over = ended(t.mark(&Mark::End(1), 9_000));
    assert_eq!((over.how, over.at), (End::Code(1), 9_000));
    assert_eq!(over.run, run);
    assert_eq!(t.last, Some(over));
    assert!(t.run.is_none());
}

#[test]
fn each_command_is_told_from_the_next() {
    let mut t = Tracked::default();
    t.mark(&start("make"), 1);
    let first = t.run.clone().unwrap().run;
    t.mark(&Mark::End(0), 1);
    t.mark(&start("make"), 1);
    assert_ne!(t.run.unwrap().run, first);
}

#[test]
fn an_agent_beside_a_background_command_is_still_an_agent() {
    for cmd in ["npm run dev & claude", "codex & npm run dev"] {
        let line = format!("cd '/srv/web' && {}", crate::shellgroup::grouped(cmd));
        assert!(is_agent_line(&line), "{line}");
    }
    assert!(!is_agent_line("eval 'npm run api & npm run web'"));
}

#[test]
fn an_agent_is_no_command() {
    let mut t = Tracked::default();
    assert_eq!(t.mark(&start("IS_SANDBOX=1 claude --resume x"), 1), None);
    assert!(t.run.is_none());
    assert_eq!(t.mark(&Mark::End(0), 9), None);

    let mut t = Tracked::default();
    t.look(Some(true), false, 1);
    assert_eq!(t.look(Some(true), true, 2), (Some(Change::Dropped), false));
    assert!(t.run.is_none());
}

#[test]
fn a_shell_that_says_nothing_is_looked_at_twice_before_its_command_is_over() {
    let mut t = Tracked::default();
    assert_eq!(t.look(Some(false), false, 1), (None, false));
    assert_eq!(
        t.look(Some(true), false, 1_000),
        (Some(Change::Started), false)
    );
    let run = t.run.clone().unwrap();
    assert_eq!((run.name.as_str(), run.since), ("", Some(1_000)));
    assert_eq!(t.look(Some(false), false, 4_000), (None, true));
    assert_eq!(
        t.look(Some(true), false, 4_500),
        (None, false),
        "the next half of a line like `a && b`"
    );
    assert_eq!(t.look(Some(false), false, 6_000), (None, true));
    let (change, again) = t.look(Some(false), false, 6_500);
    assert_eq!(ended(change).how, End::Unknown);
    assert!(!again);
}

#[test]
fn a_command_found_already_running_has_no_start() {
    let mut t = Tracked::default();
    t.look(Some(true), false, 1_000);
    assert_eq!(t.run.unwrap().since, None);
}

#[test]
fn a_shell_that_only_reports_codes_still_gives_one() {
    let mut t = Tracked::default();
    t.mark(&Mark::End(0), 1);
    t.look(Some(true), false, 1_000);
    t.look(Some(false), false, 3_000);
    assert_eq!(ended(t.mark(&Mark::End(2), 3_100)).how, End::Code(2));
}

#[test]
fn nothing_is_made_up_where_the_terminal_cant_be_read() {
    let mut t = Tracked::default();
    assert_eq!(t.look(None, false, 1), (None, false));
    t.mark(&start("make"), 2);
    assert_eq!(t.look(None, false, 3), (None, false));
    assert!(t.run.is_some());
}

fn back(replay: &str, at_prompt: Option<bool>) -> (Option<End>, Tracked) {
    let mut marks = Scanner::default();
    marks.feed(replay);
    let mut t = Tracked {
        names: marks.names_commands(),
        code: marks.last_code(),
        ..Default::default()
    };
    if let Some(line) = marks.running() {
        t.begin(command_name(line), None, 50);
    }
    let end = t.resume(at_prompt, "7-1", Some(7));
    (end, t)
}

#[test]
fn a_command_that_outlived_lpm_carries_on_under_the_same_name() {
    let (end, t) = back("\x1b]7703;cargo build\x07   Compiling", Some(false));
    assert_eq!(end, None);
    let run = t.run.unwrap();
    assert_eq!(
        (run.run.as_str(), run.name.as_str(), run.since),
        ("7-1", "cargo build", Some(7))
    );
}

#[test]
fn a_command_that_ended_while_lpm_was_away_still_has_its_code() {
    let (end, _) = back(
        "\x1b]7703;cargo build\x07   Compiling\r\n\x1b]7704;101\x07$ ",
        Some(true),
    );
    assert_eq!(end, Some(End::Code(101)));
    let (end, _) = back("no marks here\r\n> ", Some(true));
    assert_eq!(end, Some(End::Unknown));
    let (end, t) = back("no marks, still going", Some(false));
    assert_eq!(end, None);
    assert_eq!(t.run.unwrap().run, "7-1");
}

#[test]
fn a_row_lists_the_command_running_or_the_last_one() {
    let list = |t: Tracked, label: &str| {
        let id = format!("row-{}", uuid::Uuid::new_v4());
        TERMINALS.lock().unwrap().insert(id.clone(), t);
        let listed = listed(&id, label);
        TERMINALS.lock().unwrap().remove(&id);
        listed
    };
    let after = |marks: &[Mark]| {
        let mut t = Tracked::default();
        for (at, mark) in marks.iter().enumerate() {
            t.mark(mark, at as i64 + 1);
        }
        t
    };
    assert_eq!(list(Tracked::default(), "Terminal 1"), None);
    assert_eq!(
        list(
            after(&[start("psql auth_dev -f seed.sql"), Mark::End(0)]),
            "Terminal 2"
        ),
        Some(json!({ "line": "psql auth_dev -f seed.sql", "code": 0, "at": 2 }))
    );
    let tests = || after(&[Mark::End(0), start("go test ./...")]);
    assert_eq!(
        list(tests(), "Terminal 1"),
        Some(json!({ "line": "go test ./...", "since": 2 }))
    );
    assert_eq!(
        list(tests(), "go test ./..."),
        Some(json!({ "line": "", "since": 2 }))
    );
    assert_eq!(
        list(
            after(&[start("make"), Mark::End(0), start("claude")]),
            "Terminal 1"
        ),
        None
    );
}
