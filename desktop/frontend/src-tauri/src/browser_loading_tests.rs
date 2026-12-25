use super::*;

fn said(tab: &mut Tab, change: impl FnOnce(&mut Tab)) -> Option<Phase> {
    change(tab);
    tab.news()
}

#[test]
fn a_page_starts_is_answered_and_is_done_once_each() {
    let mut tab = Tab::default();
    assert_eq!(said(&mut tab, |t| t.engine(true)), Some(Phase::Started));
    assert_eq!(said(&mut tab, |t| t.engine(true)), None);
    assert_eq!(said(&mut tab, |t| t.answered = true), Some(Phase::Answered));
    assert_eq!(said(&mut tab, |t| t.answered = true), None);
    assert_eq!(said(&mut tab, |t| t.engine(false)), Some(Phase::Done));
    assert_eq!(said(&mut tab, |t| t.engine(false)), None);
}

#[test]
fn a_page_no_server_answered_for_ends_too() {
    let mut tab = Tab::default();
    said(&mut tab, |t| t.engine(true));
    assert_eq!(said(&mut tab, |t| t.engine(false)), Some(Phase::Done));
}

#[test]
fn a_first_page_that_was_answered_before_anyone_listened_goes_on_from_there() {
    let mut tab = Tab::default();
    assert_eq!(said(&mut tab, |t| t.answered = true), None);
    assert_eq!(said(&mut tab, |t| t.engine(true)), Some(Phase::Answered));
    assert_eq!(said(&mut tab, |t| t.engine(false)), Some(Phase::Done));
    assert_eq!(said(&mut tab, |t| t.engine(true)), Some(Phase::Started));
}

#[test]
fn a_page_sent_elsewhere_while_it_loads_starts_over() {
    let mut tab = Tab::default();
    said(&mut tab, |t| t.engine(true));
    said(&mut tab, |t| t.answered = true);
    assert_eq!(said(&mut tab, |t| t.answered = false), Some(Phase::Started));
}

#[test]
fn a_page_another_took_the_place_of_ends_nothing() {
    let mut tab = Tab::default();
    assert_eq!(said(&mut tab, |t| t.page_started(1)), Some(Phase::Started));
    assert_eq!(said(&mut tab, |t| t.page_started(2)), None);
    assert_eq!(said(&mut tab, |t| t.page_ended(Some(1))), None);
    assert_eq!(said(&mut tab, |t| t.page_ended(Some(2))), Some(Phase::Done));
}

#[test]
fn a_page_that_ends_before_the_engine_numbered_any_is_done() {
    let mut tab = Tab {
        loading: true,
        heard: true,
        ..Tab::default()
    };
    assert_eq!(tab.news(), Some(Phase::Started));
    assert_eq!(said(&mut tab, |t| t.page_ended(Some(1))), Some(Phase::Done));
}
