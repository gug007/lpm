use super::*;
use crate::runqueue::Line;
use std::sync::mpsc::channel;

fn turn() -> Turn {
    let line: &'static Line = Box::leak(Box::new(Line::new()));
    line.turn("x", &|| true, |_| {}).unwrap()
}

/// [`race`] where each spot answers with `events` as soon as it is tried, and
/// what it said on the way.
fn raced(
    spots: Vec<Spot>,
    events: impl Fn(Spot) -> Vec<Event<()>>,
) -> (Result<Won<()>, String>, Vec<Spot>, Vec<String>) {
    let (tx, rx) = channel();
    let (mut tried, mut said) = (Vec::new(), Vec::new());
    let won = race(
        spots,
        &rx,
        Duration::ZERO,
        |spot| {
            tried.push(spot);
            events(spot).into_iter().for_each(|e| tx.send(e).unwrap());
        },
        |word| {
            said.push(word.to_string());
            Ok(())
        },
    );
    (won, tried, said)
}

#[test]
fn computers_take_turns_when_all_are_free() {
    let mut runs = Runs::new();
    let mut took = Vec::new();
    for _ in 0..6 {
        let first = order(true, &["studio", "mini"], "", &runs)[0];
        let name = match first {
            Spot::Here => HERE,
            Spot::There(i) => ["studio", "mini"][i],
        };
        note_run(&mut runs, name);
        took.push(name);
    }
    assert_eq!(took, [HERE, "studio", "mini", HERE, "studio", "mini"]);
}

#[test]
fn a_preferred_computer_is_tried_first_and_the_rest_still_take_turns() {
    use Spot::{Here, There};
    let mut runs = Runs::new();
    note_run(&mut runs, "studio");
    note_run(&mut runs, HERE);
    assert_eq!(
        order(true, &["studio", "mini"], "studio", &runs),
        [There(0), There(1), Here]
    );
    assert_eq!(
        order(true, &["studio", "mini"], HERE, &runs),
        [Here, There(1), There(0)]
    );
    assert_eq!(order(true, &[], "", &runs), [Here]);
    assert_eq!(order(false, &["studio"], HERE, &runs), [There(0)]);
}

#[test]
fn another_computer_is_tried_while_a_question_stays_open() {
    let (won, tried, said) = raced(vec![Spot::There(0), Spot::Here], |spot| match spot {
        Spot::Here => vec![Event::Won(Won::Here(turn()))],
        Spot::There(_) => vec![Event::Asking],
    });
    assert!(matches!(won, Ok(Won::Here(_))));
    assert_eq!(tried, [Spot::There(0), Spot::Here]);
    assert_eq!(said, ["waiting"]);
}

#[test]
fn a_free_first_computer_is_taken_without_trying_another() {
    let (won, tried, said) = raced(vec![Spot::Here, Spot::There(0)], |_| {
        vec![Event::Won(Won::Here(turn()))]
    });
    assert!(matches!(won, Ok(Won::Here(_))));
    assert_eq!(tried, [Spot::Here]);
    assert!(said.is_empty());
}

#[test]
fn the_next_computer_is_tried_once_the_one_before_is_busy() {
    let (won, tried, said) =
        raced(
            vec![Spot::Here, Spot::There(0), Spot::There(1)],
            |spot| match spot {
                Spot::There(1) => vec![Event::Asking, Event::Won(Won::There(1, ()))],
                _ => vec![Event::Busy],
            },
        );
    assert!(matches!(won, Ok(Won::There(1, ()))));
    assert_eq!(tried, [Spot::Here, Spot::There(0), Spot::There(1)]);
    assert_eq!(said, ["waiting"]);
}

#[test]
fn when_all_are_busy_it_says_so_once_and_takes_the_first_free_one() {
    let (won, _, said) = raced(vec![Spot::Here, Spot::There(0)], |spot| match spot {
        Spot::Here => vec![Event::Busy],
        Spot::There(_) => vec![Event::Busy, Event::Busy, Event::Won(Won::Here(turn()))],
    });
    assert!(matches!(won, Ok(Won::Here(_))));
    assert_eq!(said, ["busy"]);
}

#[test]
fn a_computer_that_drops_out_leaves_the_others_in_the_running() {
    let (won, _, said) = raced(vec![Spot::Here, Spot::There(0)], |spot| match spot {
        Spot::Here => vec![Event::Busy],
        Spot::There(_) => vec![
            Event::Lost("it went offline".into()),
            Event::Won(Won::Here(turn())),
        ],
    });
    assert!(matches!(won, Ok(Won::Here(_))));
    assert_eq!(said, ["busy"]);
    let (won, _, _) = raced(vec![Spot::There(0)], |_| vec![Event::Lost("gone".into())]);
    assert_eq!(won.err().unwrap(), "gone");
}

#[test]
fn a_no_is_a_no_for_every_computer() {
    let (won, _, _) = raced(vec![Spot::Here, Spot::There(0)], |spot| match spot {
        Spot::Here => vec![Event::Busy],
        Spot::There(_) => vec![Event::Asking, Event::Denied],
    });
    assert!(won.err().unwrap().contains("denied"));
}
