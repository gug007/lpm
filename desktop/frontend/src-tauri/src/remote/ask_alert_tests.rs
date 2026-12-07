use super::*;
use crate::jobs::askform::{Choice, Question, ANSWERED, OPEN};
use serde_json::Map;

fn ask(questions: Vec<Question>) -> Ask {
    Ask {
        id: "a1b2c3d4e5f6".into(),
        asked_at: 0,
        questions,
        blocking: true,
        key: None,
        expires_at: None,
        status: OPEN.into(),
        answers: Map::new(),
        reply: None,
        answered_at: None,
        auto: false,
    }
}

fn choice(labels: &[&str], multiple: bool, other: bool) -> Question {
    Question {
        id: "q1".into(),
        kind: CHOICE.into(),
        text: "Which branch should the release go out from?".into(),
        options: labels
            .iter()
            .map(|l| Choice {
                label: l.to_string(),
                description: None,
            })
            .collect(),
        multiple,
        other,
        ..Question::default()
    }
}

#[test]
fn a_yes_or_no_names_its_two_answers() {
    let q = Question {
        id: "go".into(),
        kind: CONFIRM.into(),
        text: "Deploy to production?".into(),
        yes: Some("Ship it".into()),
        ..Question::default()
    };
    let alert = for_alert(&ask(vec![q])).unwrap();
    assert_eq!(alert["id"], "a1b2c3d4e5f6");
    assert_eq!(alert["question"], "go");
    assert_eq!(alert["type"], "confirm");
    assert_eq!(alert["text"], "Deploy to production?");
    assert_eq!(alert["yes"], "Ship it");
    assert_eq!(alert["no"], "No");
}

#[test]
fn one_pick_from_a_short_list_names_each_option() {
    let alert = for_alert(&ask(vec![choice(&["main", "release/2.4"], false, true)])).unwrap();
    assert_eq!(alert["options"], json!(["main", "release/2.4"]));
    assert_eq!(alert["other"], true);
    let plain = for_alert(&ask(vec![choice(&["main"], false, false)])).unwrap();
    assert!(plain.get("other").is_none());
}

#[test]
fn words_need_only_the_question() {
    let q = Question {
        id: "why".into(),
        kind: TEXT.into(),
        text: "What should the changelog say?".into(),
        ..Question::default()
    };
    let alert = for_alert(&ask(vec![q])).unwrap();
    assert_eq!(alert["type"], "text");
    assert!(alert.get("options").is_none());
}

#[test]
fn what_a_press_cant_answer_stays_in_the_app() {
    assert!(for_alert(&ask(vec![choice(&["a", "b"], true, false)])).is_none());
    let seven = ["1", "2", "3", "4", "5", "6", "7"];
    assert!(for_alert(&ask(vec![choice(&seven, false, false)])).is_none());
    let long = "x".repeat(MAX_LABEL_CHARS + 1);
    assert!(for_alert(&ask(vec![choice(&[long.as_str()], false, false)])).is_none());
    let two = vec![choice(&["a"], false, false), choice(&["b"], false, false)];
    assert!(for_alert(&ask(two)).is_none());
    let mut answered = ask(vec![choice(&["a"], false, false)]);
    answered.status = ANSWERED.into();
    assert!(for_alert(&answered).is_none());
}
