//! A plan already on screen written back as the AI CLI's own answer, so a
//! sentence that changes it ("make it a worktree", "use Codex") is sorted
//! against it and answered with the whole plan as changed.
use super::{TalkKind, TalkPlan, TalkWhen};
use chrono::TimeZone;
use serde_json::{json, Value};

fn timing(plan: &TalkPlan, answer: &mut Value) {
    let at = match plan.when {
        TalkWhen::At => chrono::Local
            .timestamp_millis_opt(plan.at)
            .single()
            .map(|t| t.format("%Y-%m-%d %H:%M").to_string())
            .unwrap_or_default(),
        TalkWhen::Now | TalkWhen::Done => String::new(),
    };
    answer["when"] = json!(plan.when);
    answer["at"] = json!(at);
    answer["repeat"] = json!(plan.repeat);
}

fn optional(text: &str) -> Value {
    match text.is_empty() {
        true => Value::Null,
        false => json!(text),
    }
}

/// `plan` in the fields the instruction asks the AI CLI for.
pub(super) fn as_answer(plan: &TalkPlan) -> Value {
    match plan.kind {
        TalkKind::Parts => json!({
            "kind": "parts",
            "parts": plan.parts.iter().map(as_answer).collect::<Vec<_>>(),
        }),
        TalkKind::Steps => json!({
            "kind": "steps",
            "steps": plan.steps.iter().map(|s| json!({
                "do": s.verb,
                "project": s.project,
                "services": s.services,
                "action": s.action,
            })).collect::<Vec<_>>(),
        }),
        TalkKind::Todo => json!({
            "kind": "todo",
            "project": optional(&plan.project),
            "title": plan.label,
            "prompt": plan.prompt,
            "day": plan.next_on,
        }),
        TalkKind::Send => {
            let mut answer = json!({ "kind": "send", "tab": plan.tab, "prompt": plan.prompt });
            timing(plan, &mut answer);
            answer
        }
        TalkKind::Agent => {
            let mut answer = json!({
                "kind": "agent",
                "project": optional(&plan.project),
                "candidates": plan.candidates,
                "where": plan.place,
                "agent": plan.agent,
                "model": plan.model,
                "effort": plan.effort,
                "prompt": plan.prompt,
                "label": plan.label,
                "todo": optional(&plan.todo),
            });
            timing(plan, &mut answer);
            answer
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::talkplan::{TalkPlace, TalkStep, TalkVerb};

    #[test]
    fn writes_a_plan_as_the_cli_answers() {
        let plan = TalkPlan {
            kind: TalkKind::Parts,
            parts: vec![
                TalkPlan {
                    kind: TalkKind::Steps,
                    steps: vec![TalkStep {
                        verb: TalkVerb::Restart,
                        project: "saas-app".into(),
                        services: vec!["web".into()],
                        action: "deploy".into(),
                        label: "Deploy".into(),
                        cmd: "./deploy.sh --token abc".into(),
                        page: false,
                    }],
                    ..TalkPlan::default()
                },
                TalkPlan {
                    project: "saas-app".into(),
                    place: TalkPlace::Worktree,
                    agent: "claude".into(),
                    prompt: "fix the test".into(),
                    ..TalkPlan::default()
                },
            ],
            ..TalkPlan::default()
        };
        let answer = as_answer(&plan);
        assert_eq!(answer["kind"], "parts");
        assert_eq!(answer["parts"][0]["steps"][0]["do"], "restart");
        assert!(!answer.to_string().contains("deploy.sh"));
        assert_eq!(answer["parts"][1]["where"], "worktree");
        assert_eq!(answer["parts"][1]["when"], "now");
        assert_eq!(answer["parts"][1]["todo"], Value::Null);
    }
}
