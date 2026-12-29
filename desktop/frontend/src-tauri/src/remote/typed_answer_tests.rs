use super::*;
use std::cell::{Cell, RefCell};
use std::time::Instant;

const WORDS: &str = "a warm green, like the leaves in the old photo";
const LAG: Duration = Duration::from_millis(50);

fn ask(question: &str, own: &str) -> Vec<String> {
    let own = if own.is_empty() {
        "Type something else"
    } else {
        own
    };
    vec![
        "─".repeat(80),
        "  Ask · Color".into(),
        String::new(),
        format!("  {question}"),
        String::new(),
        "    1. Red".into(),
        "       Bold and loud".into(),
        "    2. Blue".into(),
        "       Calm".into(),
        format!("  ❯ 3. {own}"),
        String::new(),
        "  ↑/↓ to navigate · enter to select · esc to cancel".into(),
    ]
}

fn color(own: &str) -> Vec<String> {
    ask("Which color should the logo be?", own)
}

/// As Claude Code 2.1.358 drew it 20 rows tall: it folds the top away as the words take
/// rows.
fn long_ask(own: &str) -> Vec<String> {
    let whole = own.is_empty();
    let mut rows = Vec::new();
    if whole {
        rows.extend(
            [
                "─".repeat(80).as_str(),
                "  Ask · Run",
                "",
                "  │ The migration locks the orders table while it copies it, and checkout",
                "  │ writes to that table all the time, so I need to know how you want it done.",
            ]
            .map(String::from),
        );
    }
    let own = if whole { "Type something else" } else { own };
    rows.extend(
        [
            "  │ How should I run it against production?",
            "    1. Online",
            "       Checkout stays up.",
            "    2. At night",
            "       Locks the table.",
            &format!("  ❯ 3. {own}"),
        ]
        .map(String::from),
    );
    if !whole {
        rows.push(" ↑ 5 more lines".into());
    }
    rows.push("  ↑/↓ to navigate · enter to submit · ctrl+g to edit in Vim · esc to cancel".into());
    rows
}

fn allow(open: Option<&str>) -> Vec<String> {
    let yes = open.map(|words| match words {
        "" => ", and tell Claude what to do next".to_string(),
        words => format!(", {words}"),
    });
    let hint = match open {
        Some(_) => " esc to cancel",
        None => " Tab to amend · Esc to cancel",
    };
    vec![
        " Do you want to proceed?".into(),
        format!(" ❯ 1. Yes{}", yes.unwrap_or_default()),
        "   2. No".into(),
        String::new(),
        hint.into(),
    ]
}

/// One of Claude's prompts for a command: they all ask the same thing.
fn command(run: &str, open: Option<&str>) -> Vec<String> {
    let mut rows = vec![
        "─".repeat(80),
        " Bash command".into(),
        format!(" {run}"),
        "╌".repeat(80),
    ];
    rows.extend(allow(open));
    rows
}

fn pasted(keys: &str) -> Option<String> {
    let words = keys.strip_prefix("\x1b[200~")?.strip_suffix("\x1b[201~")?;
    Some(words.replace('\r', " "))
}

type Draws = Box<dyn Fn(&str, &str) -> Option<Vec<String>>>;

/// A terminal that takes `lag` to draw what each key did.
struct Agent {
    screen: RefCell<Vec<String>>,
    /// The words the box held when each Enter was typed.
    sent: RefCell<Vec<String>>,
    typed: RefCell<Vec<String>>,
    held: RefCell<String>,
    pending: RefCell<Vec<(Instant, Vec<String>)>>,
    drawn_at: Cell<i64>,
    lag: Cell<Duration>,
    draws: Draws,
}

impl Agent {
    fn new(screen: Vec<String>, draws: Draws) -> Self {
        Agent {
            screen: RefCell::new(screen),
            sent: Default::default(),
            typed: Default::default(),
            held: Default::default(),
            pending: Default::default(),
            drawn_at: Cell::new(0),
            lag: Cell::new(LAG),
            draws,
        }
    }

    fn rows(&self) -> Vec<String> {
        let mut pending = self.pending.borrow_mut();
        while pending.first().is_some_and(|(at, _)| *at <= Instant::now()) {
            *self.screen.borrow_mut() = pending.remove(0).1;
            self.drawn_at.set(now_millis());
        }
        self.screen.borrow().clone()
    }

    fn read(&self) -> Option<AgentDialog> {
        agent_dialog::parse(&self.rows(), 80)
    }

    fn press(&self, keys: &str) -> Result<(), String> {
        self.typed.borrow_mut().push(keys.into());
        if keys == "\r" {
            let shown = self.read().and_then(|d| d.options.last()?.text.clone());
            self.sent.borrow_mut().push(shown.unwrap_or_default());
        }
        if keys.starts_with('\x15') {
            self.held.borrow_mut().clear();
        }
        if let Some(words) = pasted(keys) {
            *self.held.borrow_mut() = words;
        }
        if let Some(rows) = (self.draws)(keys, &self.held.borrow()) {
            let due = Instant::now() + self.lag.get();
            self.pending.borrow_mut().push((due, rows));
        }
        Ok(())
    }

    fn with<T>(&self, act: impl FnOnce(&AskedIn) -> T) -> T {
        act(&AskedIn {
            read: &|| self.read(),
            rows: &|| self.rows(),
            press: &|keys| self.press(keys),
            drew_at: &|| {
                self.rows();
                self.drawn_at.get()
            },
        })
    }

    fn send(&self, key: &str, text: &str) -> Result<(), String> {
        let asked = self.read().unwrap();
        let option = asked.options.iter().find(|o| o.key == key).unwrap();
        let writes = agent_dialog::input_writes(&asked, option, text, false);
        self.with(|at| at.send(&asked, key, text, writes))
    }

    fn enters(&self) -> usize {
        self.typed
            .borrow()
            .iter()
            .filter(|keys| *keys == "\r")
            .count()
    }
}

/// Draws the words in the box, and the next question on Enter once it swallowed `swallows`.
fn question(swallows: usize) -> Draws {
    let left = Cell::new(swallows);
    Box::new(move |keys, held| {
        if keys != "\r" {
            return Some(color(held));
        }
        if left.get() > 0 {
            left.set(left.get() - 1);
            return Some(color(held));
        }
        Some(ask("Which size?", ""))
    })
}

#[test]
fn an_answer_is_sent_once_the_box_shows_it_however_long_the_agent_takes() {
    let agent = Agent::new(color(""), question(0));
    agent.lag.set(Duration::from_millis(700));
    assert_eq!(agent.send("3", WORDS), Ok(()));
    assert_eq!(*agent.sent.borrow(), [WORDS]);
}

#[test]
fn it_is_sent_once_more_when_the_question_stays_up_with_it() {
    let agent = Agent::new(color(""), question(1));
    assert_eq!(agent.send("3", WORDS), Ok(()));
    assert_eq!(agent.enters(), 2);
}

#[test]
fn it_isnt_sent_twice_to_an_agent_too_busy_to_have_read_it() {
    let agent = Agent::new(
        color(""),
        Box::new(|keys, held| (keys != "\r").then(|| color(held))),
    );
    assert_eq!(agent.send("3", WORDS), Ok(()));
    assert_eq!(agent.enters(), 1);
}

#[test]
fn it_isnt_sent_to_a_question_that_came_up_meanwhile() {
    let agent = Agent::new(
        color(""),
        Box::new(|keys, _| pasted(keys).map(|_| ask("Which size?", "Other"))),
    );
    assert_eq!(agent.send("3", WORDS), Err(CHANGED.into()));
    assert_eq!(agent.enters(), 0);
}

#[test]
fn it_is_sent_when_it_fills_more_rows_than_the_question_is_read_with() {
    let words: Vec<String> = (0..200).map(|i| format!("word{i}")).collect();
    let rows: Vec<String> = words.chunks(4).map(|row| row.join(" ")).collect();
    let agent = Agent::new(
        color(""),
        Box::new(move |keys, _| {
            if keys == "\r" {
                return Some(vec!["❯ ".into()]);
            }
            let mut screen = color(pasted(keys).map_or("", |_| rows[0].as_str()));
            if pasted(keys).is_some() {
                let more = rows[1..].iter().map(|row| format!("       {row}"));
                screen.splice(10..10, more);
            }
            Some(screen)
        }),
    );
    assert_eq!(agent.send("3", &words.join(" ")), Ok(()));
    assert_eq!(agent.enters(), 1);
}

#[test]
fn it_is_sent_when_it_pushes_the_questions_first_rows_off_the_screen() {
    let agent = Agent::new(
        long_ask(""),
        Box::new(|keys, held| {
            Some(if keys == "\r" {
                ask("Which size?", "")
            } else {
                long_ask(held)
            })
        }),
    );
    assert_eq!(agent.send("3", WORDS), Ok(()));
    assert_eq!(agent.enters(), 1);
}

#[test]
fn it_goes_with_a_yes_only_once_tab_opened_its_box() {
    let opens = Agent::new(
        allow(None),
        Box::new(|keys, held| {
            Some(if keys == "\r" {
                vec!["❯ ".into()]
            } else {
                allow(Some(held))
            })
        }),
    );
    opens.lag.set(Duration::from_millis(300));
    assert_eq!(opens.send("1", "1 more"), Ok(()));
    assert_eq!(
        *opens.typed.borrow(),
        ["\t", "\x1b[200~1 more\x1b[201~", "\r"]
    );
    let shut = Agent::new(allow(None), Box::new(|_, _| None));
    assert_eq!(shut.send("1", "1 more"), Err(CHANGED.into()));
    assert_eq!(*shut.typed.borrow(), ["\t"]);
}

#[test]
fn it_never_approves_the_next_command_that_says_its_words() {
    let said = vec!["⏺ Bash(ls)".to_string(), "  ⎿  Yes, push".into()];
    let under = [said, command("git status", None)].concat();
    for next in [command("git push origin main", None), under] {
        let agent = Agent::new(
            command("npm test", None),
            Box::new(move |keys, held| {
                Some(if keys == "\r" {
                    next.clone()
                } else {
                    command("npm test", Some(held))
                })
            }),
        );
        assert_eq!(agent.send("1", "push"), Ok(()));
        assert_eq!(agent.enters(), 1);
    }
}

#[test]
fn it_isnt_sent_to_the_next_command_that_came_up_meanwhile() {
    let agent = Agent::new(
        command("npm test", None),
        Box::new(|keys, _| {
            Some(match pasted(keys) {
                Some(_) => command("git push origin main", None),
                None => command("npm test", Some("")),
            })
        }),
    );
    assert_eq!(agent.send("1", "push"), Err(CHANGED.into()));
    assert_eq!(agent.enters(), 0);
}

#[test]
fn a_yes_with_words_goes_once_more_while_the_same_command_waits() {
    let left = Cell::new(1);
    let agent = Agent::new(
        command("npm test", None),
        Box::new(move |keys, held| {
            if keys == "\r" && left.replace(0) == 0 {
                return Some(vec!["❯ ".into()]);
            }
            Some(command("npm test", Some(held)))
        }),
    );
    assert_eq!(agent.send("1", "push"), Ok(()));
    assert_eq!(agent.enters(), 2);
}

#[test]
fn a_listed_answer_empties_the_box_first_as_claude_sends_its_words_along() {
    let agent = Agent::new(color("Purple, like the logo"), question(0));
    let shown = agent_dialog::fingerprint(&agent.read().unwrap());
    assert_eq!(
        agent.with(|at| at.empty_box(&shown, "1")),
        Ok(shown.clone())
    );
    let typed = agent.typed.borrow().concat();
    assert!(!typed.is_empty() && typed.chars().all(|c| c == '\x15'));
    let after = agent.read().unwrap();
    assert_eq!(after.options[2].text.as_deref(), Some(""));
    assert_eq!(agent_dialog::fingerprint(&after), shown);
}

#[test]
fn an_emptied_box_leaves_room_for_the_whole_question() {
    let agent = Agent::new(
        long_ask("Purple, like the logo"),
        Box::new(|keys, _| keys.starts_with('\x15').then(|| long_ask(""))),
    );
    let shown = agent_dialog::fingerprint(&agent.read().unwrap());
    let now = agent.with(|at| at.empty_box(&shown, "1")).unwrap();
    let after = agent.read().unwrap();
    assert_ne!(now, shown);
    assert_eq!(now, agent_dialog::fingerprint(&after));
    assert_eq!(after.options[2].text.as_deref(), Some(""));
}

#[test]
fn an_empty_box_and_another_question_are_left_as_they_are() {
    let empty = Agent::new(color(""), question(0));
    let shown = agent_dialog::fingerprint(&empty.read().unwrap());
    assert_eq!(
        empty.with(|at| at.empty_box(&shown, "1")),
        Ok(shown.clone())
    );
    let held = Agent::new(ask("Which size?", "Purple"), question(0));
    assert_eq!(held.with(|at| at.empty_box(&shown, "1")), Ok(shown));
    assert!(empty.typed.borrow().is_empty() && held.typed.borrow().is_empty());
}
