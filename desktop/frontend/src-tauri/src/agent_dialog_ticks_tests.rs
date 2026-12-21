// The twin of src/agentDialogTicks.test.ts.
use super::{fingerprint, still_answers, AgentDialog, AgentDialogOption, AgentDialogTab};

fn boxes(ticks: [bool; 3], tabs: Option<(usize, bool)>) -> AgentDialog {
    let options = ["Home", "Cart", "Product"].iter().zip(ticks).enumerate();
    AgentDialog {
        question: "Which pages?".into(),
        options: options
            .map(|(i, (label, on))| AgentDialogOption {
                key: (i + 1).to_string(),
                label: (*label).into(),
                checked: Some(on),
                ..Default::default()
            })
            .collect(),
        tabs: tabs.map(|(current, done)| {
            ["Color", "Pages", "Submit"]
                .iter()
                .enumerate()
                .map(|(i, label)| AgentDialogTab {
                    label: (*label).into(),
                    done: if i == 1 { done } else { i == 2 },
                    current: i == current,
                })
                .collect()
        }),
        ..Default::default()
    }
}

#[test]
fn ticks_made_one_after_another_all_land() {
    let shown = fingerprint(&boxes([false; 3], None));
    let now = boxes([true, false, false], None);
    assert!(still_answers(&now, &shown, Some("2")));
    assert!(still_answers(
        &boxes([true, true, false], None),
        &shown,
        Some("submit")
    ));
    assert!(still_answers(&now, &fingerprint(&now), Some("1")));
    // The phone hasn't seen this box ticked: another press would untick it.
    assert!(!still_answers(&now, &shown, Some("1")));
}

#[test]
fn a_form_ticks_off_its_question_with_the_first_box() {
    let shown = fingerprint(&boxes([false; 3], Some((1, false))));
    let now = boxes([true, false, false], Some((1, true)));
    assert!(still_answers(&now, &shown, Some("2")));
    assert!(still_answers(&now, &shown, None));
    let other_tab = boxes([false; 3], Some((0, false)));
    assert!(!still_answers(&other_tab, &shown, Some("2")));
}

#[test]
fn another_question_is_never_answered() {
    let shown = fingerprint(&boxes([false; 3], None));
    let mut other = boxes([true, false, false], None);
    other.question = "Which sizes?".into();
    assert!(!still_answers(&other, &shown, Some("2")));
    let mut one = boxes([false; 3], None);
    one.options.iter_mut().for_each(|o| o.checked = None);
    assert!(!still_answers(&one, &shown, Some("2")));
}
