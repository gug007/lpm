//! What a question form was answered with. Claude Code keys the answers by
//! question text, which comes back sorted, so they're read in the order the
//! form asked its questions.
use crate::agent_conversation::{list, str_of};
use serde_json::Value;

pub(crate) struct Answer<'a> {
    pub(crate) question: &'a str,
    /// The question's short tab label ("Roast"), else the question itself.
    pub(crate) label: &'a str,
    pub(crate) answer: &'a str,
}

/// The answers in `detail` (a call's result), question by question as asked;
/// any the questions don't name come after.
pub(crate) fn answered(detail: &Value) -> Option<Vec<Answer<'_>>> {
    let answers = detail.get("answers")?.as_object()?;
    let asked: Vec<&Value> = list(detail, "questions").collect();
    let mut shown: Vec<Answer> = asked
        .iter()
        .filter_map(|question| {
            let text = str_of(question, "question");
            let header = str_of(question, "header").trim();
            Some(Answer {
                question: text,
                label: if header.is_empty() { text } else { header },
                answer: answers.get(text)?.as_str()?,
            })
        })
        .collect();
    for (question, answer) in answers {
        if shown.iter().any(|a| a.question == question) {
            continue;
        }
        if let Some(answer) = answer.as_str() {
            shown.push(Answer {
                question,
                label: question,
                answer,
            });
        }
    }
    Some(shown)
}

/// The answers on one line: the answer alone, or each labelled by its question
/// when the form asked more than one.
pub(crate) fn answers_line(answers: &[Answer]) -> String {
    match answers {
        [only] => only.answer.to_string(),
        _ => answers
            .iter()
            .map(|a| format!("{}: {}", a.label, a.answer))
            .collect::<Vec<_>>()
            .join(" · "),
    }
}

#[cfg(test)]
#[path = "agent_conversation_answers_tests.rs"]
mod tests;
