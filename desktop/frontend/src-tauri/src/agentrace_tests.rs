use super::*;
use std::sync::mpsc::{channel, Sender};

/// [`race`] where each computer answers with `events` as soon as it is tried,
/// and what it said on the way.
fn raced(
    spots: Vec<usize>,
    events: impl Fn(usize) -> Vec<(usize, Event<&'static str>)>,
) -> (
    Result<(usize, &'static str), String>,
    Vec<usize>,
    Vec<String>,
) {
    let (tx, rx) = channel();
    let (mut tried, mut said) = (Vec::new(), Vec::new());
    let won = race(
        spots,
        &rx,
        (Duration::from_millis(50), Duration::ZERO),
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

fn named<'a>(computers: &[&'a str], spots: Vec<usize>) -> Vec<&'a str> {
    spots.into_iter().map(|i| computers[i]).collect()
}

#[test]
fn computers_take_turns_when_all_are_free() {
    let computers = [HERE, "studio", "mini"];
    let mut runs = Runs::new();
    let mut took = Vec::new();
    for _ in 0..6 {
        let first = computers[order(&computers, "", false, &runs)[0]];
        note_run(&mut runs, first);
        took.push(first);
    }
    assert_eq!(took, [HERE, "studio", "mini", HERE, "studio", "mini"]);
}

#[test]
fn a_preferred_computer_is_tried_first_and_the_rest_still_take_turns() {
    let computers = [HERE, "studio", "mini"];
    let mut runs = Runs::new();
    note_run(&mut runs, "studio");
    note_run(&mut runs, HERE);
    let tried = |prefer, spared| named(&computers, order(&computers, prefer, spared, &runs));
    assert_eq!(tried("studio", false), ["studio", "mini", HERE]);
    assert_eq!(tried(HERE, false), [HERE, "mini", "studio"]);
    assert_eq!(order(&[HERE], "", false, &runs), [0]);
}

#[test]
fn a_spared_computer_goes_last_even_when_it_is_preferred() {
    let computers = [HERE, "studio", "mini"];
    let mut runs = Runs::new();
    note_run(&mut runs, "studio");
    for prefer in ["", HERE] {
        let spots = order(&computers, prefer, true, &runs);
        assert_eq!(named(&computers, spots), ["mini", "studio", HERE]);
    }
}

#[test]
fn another_computer_is_tried_while_a_question_stays_open() {
    let (won, tried, said) = raced(vec![1, 0], |spot| match spot {
        0 => vec![(0, Event::Won("turn"))],
        _ => vec![(spot, Event::Asking)],
    });
    assert_eq!(won, Ok((0, "turn")));
    assert_eq!(tried, [1, 0]);
    assert_eq!(said, ["waiting"]);
}

#[test]
fn the_next_computer_is_tried_when_the_one_before_says_nothing() {
    let (won, tried, said) = raced(vec![1, 0], |spot| match spot {
        0 => vec![(0, Event::Won("turn"))],
        _ => vec![],
    });
    assert_eq!(won, Ok((0, "turn")));
    assert_eq!(tried, [1, 0]);
    assert_eq!(said, ["tick"]);
}

#[test]
fn a_silent_computer_still_takes_it_once_it_answers() {
    let (tx, rx) = channel();
    let late = tx.clone();
    let start = |spot| {
        if spot == 0 {
            tx.send((0, Event::Busy)).unwrap();
            late.send((1, Event::Won("turn"))).unwrap();
        }
    };
    let waits = (Duration::from_millis(50), Duration::from_secs(60));
    let won = race(vec![1, 0], &rx, waits, start, |_| Ok(()));
    assert_eq!(won, Ok((1, "turn")));
}

#[test]
fn a_free_first_computer_is_taken_without_trying_another() {
    let (won, tried, said) = raced(vec![0, 1], |spot| vec![(spot, Event::Won("turn"))]);
    assert_eq!(won, Ok((0, "turn")));
    assert_eq!(tried, [0]);
    assert!(said.is_empty());
}

#[test]
fn the_next_computer_is_tried_once_the_one_before_is_busy() {
    let (won, tried, said) = raced(vec![0, 1, 2], |spot| match spot {
        2 => vec![(2, Event::Asking), (2, Event::Won("turn"))],
        _ => vec![(spot, Event::Busy)],
    });
    assert_eq!(won, Ok((2, "turn")));
    assert_eq!(tried, [0, 1, 2]);
    assert_eq!(said, ["waiting"]);
}

#[test]
fn when_all_are_busy_it_says_so_once_and_takes_the_first_free_one() {
    let (won, _, said) = raced(vec![0, 1], |spot| match spot {
        0 => vec![(0, Event::Busy)],
        _ => vec![(1, Event::Busy), (1, Event::Busy), (0, Event::Won("turn"))],
    });
    assert_eq!(won, Ok((0, "turn")));
    assert_eq!(said, ["busy"]);
}

#[test]
fn a_computer_that_drops_out_leaves_the_others_in_the_running() {
    let (won, _, said) = raced(vec![0, 1], |spot| match spot {
        0 => vec![(0, Event::Busy)],
        _ => vec![
            (1, Event::Lost("it went offline".into())),
            (0, Event::Won("turn")),
        ],
    });
    assert_eq!(won, Ok((0, "turn")));
    assert_eq!(said, ["busy"]);
    let (won, _, _) = raced(vec![0], |_| vec![(0, Event::Lost("gone".into()))]);
    assert_eq!(won, Err("gone".into()));
}

#[test]
fn a_no_is_a_no_for_every_computer() {
    let (won, _, _) = raced(vec![0, 1], |spot| match spot {
        0 => vec![(0, Event::Busy)],
        _ => vec![(1, Event::Asking), (1, Event::Denied)],
    });
    assert_eq!(won, Err(DENIED.into()));
}

#[test]
fn a_computer_switched_on_meanwhile_is_tried_at_once_when_all_are_busy() {
    let (won, tried, _) = raced(vec![0], |spot| match spot {
        0 => vec![(0, Event::Busy), (1, Event::Joined)],
        _ => vec![(1, Event::Won("turn"))],
    });
    assert_eq!(won, Ok((1, "turn")));
    assert_eq!(tried, [0, 1]);
}

#[test]
fn a_computer_that_joins_waits_until_it_is_needed() {
    let (won, tried, _) = raced(vec![0, 1], |spot| match spot {
        0 => vec![(2, Event::Joined), (0, Event::Won("turn"))],
        _ => vec![],
    });
    assert_eq!(won, Ok((0, "turn")));
    assert_eq!(tried, [0]);
}

#[test]
fn a_computer_switched_off_meanwhile_gets_nothing_more() {
    let (won, tried, _) = raced(vec![0, 1], |spot| match spot {
        0 => vec![
            (0, Event::Left),
            (0, Event::Won("too late")),
            (0, Event::Denied),
        ],
        _ => vec![(1, Event::Won("turn"))],
    });
    assert_eq!(won, Ok((1, "turn")));
    assert_eq!(tried, [0, 1]);
    let (won, _, _) = raced(vec![0, 1], |_| vec![(1, Event::Left), (0, Event::Left)]);
    assert_eq!(won, Err(NONE_ON.into()));
}

#[test]
fn a_command_stopped_in_lpm_stops_waiting() {
    let (won, _, _) = raced(vec![0], |_| vec![(0, Event::Busy), (7, Event::Stopped)]);
    assert_eq!(won, Err(crate::workruns::STOPPED.into()));
}

#[test]
fn it_goes_on_until_lpm_exec_is_gone() {
    let (tx, rx): (Sender<(usize, Event<()>)>, _) = channel();
    tx.send((0, Event::Busy)).unwrap();
    let gone = |_: &str| Err(std::io::ErrorKind::BrokenPipe.into());
    let won = race(
        vec![0],
        &rx,
        (Duration::from_secs(1), Duration::ZERO),
        |_| {},
        gone,
    );
    assert_eq!(won, Err(STOPPED.into()));
}
