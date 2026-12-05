use super::*;
use serde_json::json;

fn form() -> Value {
    json!({
        "questions": [
            {"question": "Which roast?", "header": "Roast", "options": []},
            {"question": "Which extras?", "header": "Extras", "options": [], "multiSelect": true},
        ],
        "answers": {"Which roast?": "Dark", "Which extras?": "Milk, Cinnamon"},
    })
}

#[test]
fn answers_follow_the_order_the_questions_were_asked() {
    let detail = form();
    let answers = answered(&detail).unwrap();
    let pairs: Vec<_> = answers.iter().map(|a| (a.question, a.answer)).collect();
    assert_eq!(
        pairs,
        [
            ("Which roast?", "Dark"),
            ("Which extras?", "Milk, Cinnamon")
        ]
    );
    assert_eq!(
        answers_line(&answers),
        "Roast: Dark · Extras: Milk, Cinnamon"
    );
}

#[test]
fn one_question_reads_as_its_answer() {
    let detail = json!({
        "questions": [{"question": "Which one?", "options": []}],
        "answers": {"Which one?": "The first"},
    });
    assert_eq!(answers_line(&answered(&detail).unwrap()), "The first");
}

#[test]
fn answers_without_their_questions_still_show() {
    let detail = json!({"answers": {"Zeta?": "z", "Alpha?": "a"}});
    let answers = answered(&detail).unwrap();
    assert_eq!(answers.len(), 2);
    assert_eq!(answers_line(&answers), "Alpha?: a · Zeta?: z");
    let mut partial = form();
    partial["answers"]["Unlisted?"] = json!("x");
    let answers = answered(&partial).unwrap();
    let labels: Vec<_> = answers.iter().map(|a| a.label).collect();
    assert_eq!(labels, ["Roast", "Extras", "Unlisted?"]);
    assert!(answered(&json!({})).is_none());
}
