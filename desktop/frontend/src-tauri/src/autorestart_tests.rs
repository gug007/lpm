use super::*;

fn pane(started: i64, code: Option<i32>, ended: bool) -> PaneInfo {
    PaneInfo {
        id: "%1".into(),
        session: "app".into(),
        service: "web".into(),
        started,
        code,
        ended,
        ..Default::default()
    }
}

fn crash(started: i64) -> PaneInfo {
    pane(started, Some(1), true)
}

struct Clock {
    book: Book,
    start: Instant,
    ms: i64,
}

impl Clock {
    fn new() -> Self {
        Clock {
            book: Book::default(),
            start: Instant::now(),
            ms: 1_000_000,
        }
    }

    fn look(&mut self, pane: PaneInfo) -> (bool, usize) {
        let now = self.start + Duration::from_millis((self.ms - 1_000_000) as u64);
        let (changed, due) = self
            .book
            .look(now, self.ms, &[pane], |_| Some("app".into()));
        (changed, due.len())
    }

    fn state(&self) -> Option<Restarting> {
        self.book.states("app").remove("web")
    }
}

#[test]
fn waits_twice_as_long_before_each_try_and_gives_up_after_five() {
    let mut clock = Clock::new();
    let mut waits = Vec::new();
    for attempt in 1..=TRIES {
        let run = crash(clock.ms - 500);
        assert_eq!(clock.look(run.clone()), (true, 0));
        let Some(Restarting::Waiting {
            at,
            wait,
            attempt: shown,
        }) = clock.state()
        else {
            panic!("try {attempt} isn't waiting");
        };
        assert_eq!((shown, at), (attempt, clock.ms + wait as i64 * 1000));
        waits.push(wait);
        clock.ms = at - 1;
        assert_eq!(clock.look(run.clone()), (false, 0), "not yet");
        clock.ms = at;
        assert_eq!(clock.look(run.clone()), (false, 1));
        assert_eq!(clock.look(run.clone()), (false, 0), "started once");
        assert!(
            matches!(clock.state(), Some(Restarting::Waiting { attempt: a, .. }) if a == attempt),
            "still coming back until it runs"
        );
        assert!(!clock.book.settled(&run));
        clock.ms += 1_000;
    }
    assert_eq!(waits, [2, 4, 8, 16, 32]);
    let last = crash(clock.ms - 500);
    assert!(!clock.book.settled(&last), "not looked at yet");
    assert_eq!(clock.look(last.clone()), (true, 0));
    assert_eq!(clock.state(), Some(Restarting::GaveUp));
    assert!(clock.book.settled(&last));
}

#[test]
fn a_start_that_failed_leaves_it_crashed() {
    let mut clock = Clock::new();
    let run = crash(clock.ms - 500);
    clock.look(run.clone());
    clock.ms += 2_000;
    clock.look(run.clone());
    clock.book.not_started(&Due {
        pane: run.id.clone(),
        started: run.started,
        project: "app".into(),
        service: "web".into(),
    });
    assert_eq!(clock.state(), None);
    assert!(clock.book.settled(&run));
}

#[test]
fn a_service_brought_back_that_then_ends_is_not_coming_back() {
    for code in [Some(0), Some(130), Some(143)] {
        let mut clock = Clock::new();
        let run = crash(clock.ms - 500);
        clock.look(run.clone());
        clock.ms += 2_000;
        assert_eq!(clock.look(run).1, 1);
        let again = clock.ms;
        clock.ms += 5_000;
        assert_eq!(clock.look(pane(again, code, true)), (false, 0));
        assert_eq!(clock.state(), None, "{code:?}");
    }
}

#[test]
fn a_crash_soon_after_a_restart_is_the_next_try() {
    let mut clock = Clock::new();
    let run = crash(clock.ms - 500);
    clock.look(run.clone());
    clock.ms += 2_000;
    clock.look(run);
    let again = clock.ms;
    clock.ms += 5_000;
    clock.look(pane(again, None, false));
    clock.look(crash(again));
    assert!(matches!(
        clock.state(),
        Some(Restarting::Waiting { attempt: 2, .. })
    ));
}

#[test]
fn a_service_that_stays_up_starts_counting_again() {
    let mut clock = Clock::new();
    clock.look(crash(clock.ms - 500));
    clock.ms += 2_000;
    assert_eq!(clock.look(crash(clock.ms - 2_500)).1, 1);
    let up = clock.ms;
    clock.ms += STEADY_MS - 1;
    clock.look(pane(up, None, false));
    assert_eq!(clock.book.entries.len(), 1, "not long enough to forget");
    clock.ms += 1;
    clock.look(pane(up, None, false));
    assert!(clock.book.entries.is_empty());
    clock.look(crash(up));
    assert!(matches!(
        clock.state(),
        Some(Restarting::Waiting { attempt: 1, .. })
    ));
}

#[test]
fn a_crash_after_a_long_run_counts_as_the_first() {
    let mut clock = Clock::new();
    clock.look(crash(clock.ms - 500));
    clock.ms += 2_000;
    clock.look(crash(clock.ms - 2_500));
    let up = clock.ms;
    clock.ms += STEADY_MS * 3;
    clock.look(crash(up));
    assert!(matches!(
        clock.state(),
        Some(Restarting::Waiting { attempt: 1, .. })
    ));
}

#[test]
fn a_service_that_was_stopped_or_finished_is_left_alone() {
    let mut clock = Clock::new();
    for code in [None, Some(0), Some(130), Some(143), Some(-1_073_741_510)] {
        assert_eq!(
            clock.look(pane(clock.ms, code, true)),
            (false, 0),
            "{code:?}"
        );
    }
    assert_eq!(clock.look(pane(clock.ms, Some(137), true)), (true, 0));
}

#[test]
fn a_service_not_set_to_restart_has_its_config_read_once_per_crash() {
    let mut book = Book::default();
    let asked = std::cell::Cell::new(0);
    for _ in 0..3 {
        let (changed, due) = book.look(Instant::now(), 5_000, &[crash(1_000)], |_| {
            asked.set(asked.get() + 1);
            None
        });
        assert!(!changed && due.is_empty());
    }
    assert_eq!(asked.get(), 1);
    book.look(Instant::now(), 9_000, &[crash(8_000)], |_| {
        asked.set(asked.get() + 1);
        None
    });
    assert_eq!(asked.get(), 2, "another crash is another question");
}

#[test]
fn stopped_trying_means_this_crash_stays() {
    let mut clock = Clock::new();
    let run = crash(clock.ms - 500);
    clock.look(run.clone());
    assert!(clock.book.stop_trying("app", "web"));
    assert!(
        !clock.book.stop_trying("app", "web"),
        "nothing left to stop"
    );
    clock.ms += 60_000;
    assert_eq!(clock.look(run), (false, 0));
    assert_eq!(clock.state(), None);
}

#[test]
fn a_pane_that_went_takes_its_count_along() {
    let mut clock = Clock::new();
    clock.look(crash(clock.ms - 500));
    clock
        .book
        .look(Instant::now(), clock.ms, &[], |_| Some("app".into()));
    assert!(clock.book.entries.is_empty());
}

#[test]
fn only_a_crashed_service_says_it_is_coming_back() {
    let waiting = Restarting::Waiting {
        at: 9_000,
        wait: 4,
        attempt: 2,
    };
    let mut running = json!({ "name": "web" });
    annotate(&mut running, Some(&waiting));
    assert_eq!(running, json!({ "name": "web" }));
    let mut ended = json!({ "exited": true, "exitCode": 1 });
    annotate(&mut ended, Some(&waiting));
    assert_eq!(
        ended["restarting"],
        json!({ "at": 9_000, "wait": 4, "try": 2, "of": 5 })
    );
    let mut given_up = json!({ "exited": true, "exitCode": 1 });
    annotate(&mut given_up, Some(&Restarting::GaveUp));
    assert_eq!(given_up["gaveUpAfter"], 5);
}

/// A real pane whose service fails once and then stays up, so what the book
/// assumes about `ended`, `code` and `started` is what the session server says.
#[test]
fn a_real_service_comes_back_after_a_crash() {
    use crate::sessions;
    if !matches!(
        crate::shellwrap::shell_name(&crate::sys::login_shell()),
        "zsh" | "bash"
    ) {
        return;
    }
    let dir = tempfile::tempdir().unwrap();
    let root = dir.path().to_string_lossy().into_owned();
    let session = format!(
        "lpm-test-comeback-{}-{}",
        std::process::id(),
        crate::status::now_millis()
    );
    let cmd = "if [ -f ran ]; then sleep 30; else : > ran; sh -c 'exit 7'; fi";
    let env = std::collections::BTreeMap::new();
    let web = (
        "web".to_string(),
        cmd.to_string(),
        String::new(),
        env.clone(),
    );
    sessions::start_project_services(&session, &root, &[web], None).unwrap();

    let mut book = Book::default();
    let mut tries = 0;
    let deadline = Instant::now() + Duration::from_secs(25);
    let up = loop {
        let panes: Vec<PaneInfo> = sessions::all_panes()
            .into_iter()
            .filter(|p| p.session == session)
            .collect();
        let now_ms = crate::status::now_millis();
        let (_, due) = book.look(Instant::now(), now_ms, &panes, |_| Some("app".into()));
        for due in due {
            tries += 1;
            assert!(panes.iter().any(|p| p.started == due.started && crashed(p)));
            sessions::restart_service_pane(&due.pane, &root, "", &env, cmd, None).unwrap();
        }
        let running = panes.iter().any(|p| !p.ended) && dir.path().join("ran").exists();
        if tries > 0 && running {
            break true;
        }
        if Instant::now() > deadline {
            break false;
        }
        std::thread::sleep(Duration::from_millis(100));
    };
    let _ = sessions::kill_session(&session);
    assert!(up, "the service never came back");
    assert_eq!(tries, 1);
}
