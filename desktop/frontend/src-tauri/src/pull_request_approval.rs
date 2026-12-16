//! Where an open pull request's review stands, for the sidebar row's Review
//! detail: GitHub's own decision when the repository requires reviews, else
//! what the reviewers' latest reviews add up to, with who approved, who asked
//! for changes and who is still asked.
use serde::Serialize;
use serde_json::Value;

#[derive(Serialize, Debug, PartialEq, Clone)]
#[serde(rename_all = "camelCase")]
pub struct PrReview {
    /// "approved", "changes" or "waiting".
    pub state: &'static str,
    pub approved_by: Vec<String>,
    pub changes_by: Vec<String>,
    pub waiting_on: Vec<String>,
}

/// From `gh pr view`'s reviewDecision, latestReviews and reviewRequests; None
/// when nobody was asked and nobody has reviewed.
pub(crate) fn review(decision: &str, latest: &[Value], requests: &[Value]) -> Option<PrReview> {
    let by = |verdict: &str| -> Vec<String> {
        latest
            .iter()
            .filter(|r| r.get("state").and_then(Value::as_str) == Some(verdict))
            .filter_map(|r| r.pointer("/author/login").and_then(Value::as_str))
            .filter(|login| !login.is_empty())
            .map(str::to_string)
            .collect()
    };
    let approved_by = by("APPROVED");
    let changes_by = by("CHANGES_REQUESTED");
    let waiting_on: Vec<String> = requests.iter().filter_map(reviewer).collect();
    let state = match decision {
        "APPROVED" => "approved",
        "CHANGES_REQUESTED" => "changes",
        "REVIEW_REQUIRED" => "waiting",
        _ if !changes_by.is_empty() => "changes",
        _ if !approved_by.is_empty() => "approved",
        _ if !waiting_on.is_empty() => "waiting",
        _ => return None,
    };
    Some(PrReview {
        state,
        approved_by,
        changes_by,
        waiting_on,
    })
}

/// A requested user's login, or a team's slug.
pub(crate) fn reviewer(request: &Value) -> Option<String> {
    ["login", "slug", "name"]
        .iter()
        .filter_map(|k| request.get(*k).and_then(Value::as_str))
        .find(|s| !s.is_empty())
        .map(str::to_string)
}

#[cfg(test)]
mod tests {
    use super::review;
    use serde_json::{json, Value};

    fn latest(reviews: &[(&str, &str)]) -> Vec<Value> {
        reviews
            .iter()
            .map(|(login, state)| json!({"author": {"login": login}, "state": state, "body": ""}))
            .collect()
    }

    fn asked(logins: &[&str]) -> Vec<Value> {
        logins
            .iter()
            .map(|login| json!({"__typename": "User", "login": login}))
            .collect()
    }

    #[test]
    fn follows_githubs_decision_and_names_everyone() {
        let reviews = latest(&[("anna", "APPROVED"), ("bot", "COMMENTED")]);
        let r = review("APPROVED", &reviews, &asked(&["mark"])).unwrap();
        assert_eq!(r.state, "approved");
        assert_eq!(r.approved_by, ["anna"]);
        assert!(r.changes_by.is_empty());
        assert_eq!(r.waiting_on, ["mark"]);

        let r = review("REVIEW_REQUIRED", &latest(&[("anna", "APPROVED")]), &[]).unwrap();
        assert_eq!(r.state, "waiting");
        assert_eq!(r.approved_by, ["anna"]);

        let r = review(
            "CHANGES_REQUESTED",
            &latest(&[("anna", "CHANGES_REQUESTED")]),
            &[],
        )
        .unwrap();
        assert_eq!(
            (r.state, r.changes_by),
            ("changes", vec!["anna".to_string()])
        );
    }

    #[test]
    fn without_a_decision_reads_the_reviews() {
        let mixed = latest(&[("anna", "APPROVED"), ("mark", "CHANGES_REQUESTED")]);
        assert_eq!(review("", &mixed, &[]).unwrap().state, "changes");
        assert_eq!(
            review("", &latest(&[("anna", "APPROVED")]), &[])
                .unwrap()
                .state,
            "approved"
        );
        assert_eq!(review("", &[], &asked(&["mark"])).unwrap().state, "waiting");
        assert_eq!(review("", &latest(&[("bot", "COMMENTED")]), &[]), None);
        assert_eq!(review("", &[], &[]), None);
    }

    #[test]
    fn names_a_requested_team_by_its_slug() {
        let team = [json!({"__typename": "Team", "name": "Mobile", "slug": "mobile"})];
        assert_eq!(review("", &[], &team).unwrap().waiting_on, ["mobile"]);
    }
}
