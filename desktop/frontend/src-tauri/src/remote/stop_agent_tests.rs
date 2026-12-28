use super::*;

const PROMPT: &str = "Fix the links in the footer";

/// Claude Code whose turn ends `lands` after the first Esc, with the prompt back in
/// its input box until two more Escs empty it, if they do.
struct Claude {
    lands: Duration,
    empties: bool,
    escs: Mutex<Vec<Instant>>,
}

fn claude(lands: Duration, empties: bool) -> Claude {
    Claude {
        lands,
        empties,
        escs: Mutex::default(),
    }
}

impl Claude {
    fn landed(&self) -> Option<Instant> {
        let at = *self.escs.lock().unwrap().first()? + self.lands;
        (at <= Instant::now()).then_some(at)
    }

    fn emptying(&self) -> usize {
        let Some(landed) = self.landed() else {
            return 0;
        };
        let escs = self.escs.lock().unwrap();
        escs.iter().filter(|at| **at >= landed).count()
    }
}

impl Terminal for Claude {
    fn input(&self) -> Option<String> {
        self.landed()?;
        (!self.empties || self.emptying() < 2).then(|| PROMPT.to_string())
    }

    fn esc(&self) -> Result<(), String> {
        self.escs.lock().unwrap().push(Instant::now());
        Ok(())
    }

    fn working(&self) -> bool {
        self.landed().is_none()
    }
}

/// What two phones' Stops of `claude`, the second `later`, answer.
fn stop_twice(claude: &Claude, terminal: &str, later: Duration) -> [Result<bool, String>; 2] {
    std::thread::scope(|phones| {
        let first = phones.spawn(|| stop_claude(claude, terminal, PROMPT));
        std::thread::sleep(later);
        let second = stop_claude(claude, terminal, PROMPT);
        [first.join().expect("an answer"), second]
    })
}

#[test]
fn a_prompt_goes_back_to_one_of_two_phones_that_stop_its_turn() {
    let claude = claude(Duration::from_millis(900), true);
    let backs = stop_twice(&claude, "stop-twice", Duration::from_millis(300));
    assert_eq!(backs, [Ok(false), Ok(true)]);
    assert_eq!(claude.emptying(), 2);
    assert_eq!(
        claude.escs.lock().unwrap().len(),
        4,
        "each Stop presses its own Esc"
    );
}

#[test]
fn a_stop_while_the_prompt_comes_out_of_the_box_leaves_it_to_the_first() {
    let first = Look::start("stop-found").expect("the only one");
    assert!(first.found());
    assert!(Look::start("stop-found").is_none());
    assert!(Look::start("stop-elsewhere").is_some());
    drop(first);
    assert!(Look::start("stop-found").is_some());
}

#[test]
fn a_later_stop_takes_over_and_an_earlier_one_ending_leaves_it_alone() {
    let first = Look::start("stop-over").expect("the first");
    let second = Look::start("stop-over").expect("the second");
    assert!(!first.is_latest() && !first.found());
    drop(first);
    assert!(second.is_latest() && second.found());
}

// The phones give up on an answer after 5 s, and the prompt would be lost.
#[test]
fn a_slow_stop_is_answered_while_the_phone_still_waits() {
    let claude = claude(LANDS - Duration::from_millis(100), false);
    let asked = Instant::now();
    assert_eq!(stop_claude(&claude, "stop-slow", PROMPT), Ok(false));
    assert_eq!(claude.emptying(), 2, "it saw the prompt come back");
    let answered = asked.elapsed();
    assert!(answered < Duration::from_millis(4600), "{answered:?}");
}

#[test]
fn what_was_typed_in_the_box_before_stays_there() {
    let claude = claude(Duration::ZERO, true);
    claude.esc().unwrap();
    assert_eq!(stop_claude(&claude, "stop-typed", PROMPT), Ok(false));
    assert_eq!(claude.escs.lock().unwrap().len(), 2, "one to stop it");
}
