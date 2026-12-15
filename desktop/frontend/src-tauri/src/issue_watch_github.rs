// A GitHub repository's open issues that carry a label some automation listens
// for or are assigned to you, for issue_watch.rs, in one GraphQL call. Each
// comes with when it got the label or was assigned, and who did that.
use crate::issue_watch_state::{Condition, Found, Looked, Trust};
use crate::jobs::event_issues::{Issue, Listen};
use crate::pr_watch_github::{ask, can_push, writes, Answer, Nodes};
use serde::Deserialize;

const ISSUE: &str = "number title url labels(first:30){nodes{name}}";
const NEWEST: &str = "first:100,orderBy:{field:UPDATED_AT,direction:DESC}";

#[derive(Deserialize)]
struct Data {
    viewer: Login,
    repository: Option<Repo>,
}

#[derive(Deserialize, Default)]
#[serde(default)]
struct Login {
    login: String,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Repo {
    #[serde(default)]
    viewer_permission: Option<String>,
    labeled: Option<Nodes<GhIssue>>,
    assigned: Option<Nodes<GhIssue>>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct GhIssue {
    number: u64,
    #[serde(default)]
    title: String,
    #[serde(default)]
    url: String,
    labels: Option<Nodes<LabelName>>,
    timeline_items: Option<Nodes<Event>>,
    author: Option<Actor>,
}

#[derive(Deserialize, Default)]
#[serde(default)]
struct LabelName {
    name: String,
}

#[derive(Deserialize, Default)]
#[serde(default, rename_all = "camelCase")]
struct Event {
    created_at: String,
    label: Option<LabelName>,
    actor: Option<Actor>,
    assignee: Option<Login>,
}

#[derive(Deserialize, Default, Clone)]
#[serde(default)]
struct Actor {
    #[serde(rename = "__typename")]
    kind: String,
    login: String,
}

fn query(listen: &Listen, me: &str) -> String {
    let mut parts = Vec::new();
    if !listen.labels.is_empty() {
        let names = serde_json::to_string(&listen.labels).unwrap_or_else(|_| "[]".into());
        parts.push(format!(
            "labeled:issues(states:OPEN,labels:{names},{NEWEST}){{nodes{{{ISSUE} \
timelineItems(last:20,itemTypes:[LABELED_EVENT]){{nodes{{...on LabeledEvent{{createdAt label{{name}} actor{{__typename login}}}}}}}}}}}}"
        ));
    }
    if listen.assigned && !me.is_empty() {
        let me = serde_json::to_string(me).unwrap_or_default();
        parts.push(format!(
            "assigned:issues(states:OPEN,filterBy:{{assignee:{me}}},{NEWEST}){{nodes{{{ISSUE} author{{__typename login}} \
timelineItems(last:20,itemTypes:[ASSIGNED_EVENT]){{nodes{{...on AssignedEvent{{createdAt actor{{__typename login}} assignee{{...on User{{login}}}}}}}}}}}}}}"
        ));
    }
    format!(
        "query($owner:String!,$name:String!){{viewer{{login}} repository(owner:$owner,name:$name){{viewerPermission {}}}}}",
        parts.join(" ")
    )
}

/// What matches each condition now. `me` is who GitHub says you are, learned
/// on the first look; issues assigned to you are asked for from the next.
pub(crate) fn look(cwd: &str, listen: &Listen, me: &mut String) -> Result<Looked, String> {
    parse(&ask(cwd, &query(listen, me), &[])?, listen, me)
}

/// When the issue came to match, and whether that counts. Who can push is only
/// asked about an issue that's news; None when GitHub couldn't say just now.
pub(crate) fn confirm(cwd: &str, found: &Found) -> Option<(String, bool)> {
    let counts = match &found.trust {
        Trust::Yes => true,
        Trust::No => false,
        Trust::IfCanWrite(login) => writes(cwd, login)?,
    };
    Some((found.at.clone()?, counts))
}

fn parse(json: &str, listen: &Listen, me: &mut String) -> Result<Looked, String> {
    let answer: Answer<Data> = serde_json::from_str(json).map_err(|e| e.to_string())?;
    *me = answer.data.viewer.login;
    let repo = answer
        .data
        .repository
        .ok_or("GitHub doesn't know this repository")?;
    let can_push = can_push(repo.viewer_permission.as_deref());
    let mut looked: Looked = Vec::new();
    let labeled = repo.labeled.map(|n| n.nodes).unwrap_or_default();
    for label in &listen.labels {
        let found = labeled
            .iter()
            .filter(|i| labels(i).iter().any(|l| l.eq_ignore_ascii_case(label)))
            .map(|i| {
                let put = i
                    .timeline_items
                    .iter()
                    .flat_map(|t| &t.nodes)
                    .filter(|e| {
                        e.label
                            .as_ref()
                            .is_some_and(|l| l.name.eq_ignore_ascii_case(label))
                    })
                    .next_back();
                let trust = match put.and_then(|e| e.actor.as_ref()) {
                    Some(a) if a.login == *me || a.kind == "Bot" => Trust::Yes,
                    Some(a) if can_push => Trust::IfCanWrite(a.login.clone()),
                    _ => Trust::No,
                };
                found(i, put.map(|e| e.created_at.clone()), trust)
            })
            .collect();
        looked.push((Condition::Label(label.clone()), found));
    }
    if let Some(assigned) = repo.assigned {
        let found = assigned
            .nodes
            .iter()
            .map(|i| {
                let put = i
                    .timeline_items
                    .iter()
                    .flat_map(|t| &t.nodes)
                    .filter(|e| e.assignee.as_ref().is_some_and(|a| a.login == *me))
                    .next_back();
                // A template or a bot assigns whatever anyone files, so then it's
                // the issue's author who has to be someone to take work from.
                let who = put
                    .and_then(|e| e.actor.as_ref())
                    .filter(|a| a.kind != "Bot")
                    .or(i.author.as_ref());
                let trust = match who {
                    Some(a) if a.login == *me => Trust::Yes,
                    Some(a) if can_push => Trust::IfCanWrite(a.login.clone()),
                    _ => Trust::No,
                };
                found(i, put.map(|e| e.created_at.clone()), trust)
            })
            .collect();
        looked.push((Condition::Assigned, found));
    }
    Ok(looked)
}

fn labels(i: &GhIssue) -> Vec<String> {
    i.labels
        .iter()
        .flat_map(|l| &l.nodes)
        .map(|l| l.name.clone())
        .collect()
}

fn found(i: &GhIssue, at: Option<String>, trust: Trust) -> Found {
    Found {
        url: i.url.clone(),
        issue: Issue {
            tracker: "github".into(),
            number: i.number,
            title: crate::untrusted::one_line(&i.title),
            ..Issue::default()
        },
        at: Some(at.unwrap_or_default()).filter(|a| !a.is_empty()),
        trust,
        linear_id: String::new(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const ANSWER: &str = r#"{"data":{"viewer":{"login":"me"},"repository":{"viewerPermission":"WRITE",
"labeled":{"nodes":[
 {"number":431,"title":"Retry failed webhooks","url":"https://github.com/o/r/issues/431","labels":{"nodes":[{"name":"Agent"}]},
  "timelineItems":{"nodes":[{"createdAt":"2026-12-15T10:01:00Z","label":{"name":"agent"},"actor":{"__typename":"User","login":"maria"}}]}},
 {"number":432,"title":"Spam","url":"https://github.com/o/r/issues/432","labels":{"nodes":[{"name":"agent"}]},
  "timelineItems":{"nodes":[{"createdAt":"2026-12-15T10:01:00Z","label":{"name":"agent"},"actor":{"__typename":"User","login":"me"}}]}}]},
"assigned":{"nodes":[
 {"number":433,"title":"Dark mode","url":"https://github.com/o/r/issues/433","labels":{"nodes":[]},
  "timelineItems":{"nodes":[{"createdAt":"2026-12-15T10:03:00Z","assignee":{"login":"me"}}]}}]}}}}"#;

    fn listen() -> Listen {
        Listen {
            labels: vec!["agent".into()],
            assigned: true,
        }
    }

    #[test]
    fn a_label_says_when_and_by_whom_it_was_put_on() {
        let mut me = String::new();
        let looked = parse(ANSWER, &listen(), &mut me).unwrap();
        assert_eq!(me, "me");
        let (condition, labelled) = &looked[0];
        assert_eq!(*condition, Condition::Label("agent".into()));
        assert_eq!(labelled[0].issue.number, 431);
        assert_eq!(labelled[0].at.as_deref(), Some("2026-12-15T10:01:00Z"));
        assert_eq!(labelled[0].trust, Trust::IfCanWrite("maria".into()));
        assert_eq!(labelled[1].trust, Trust::Yes);
        let (condition, assigned) = &looked[1];
        assert_eq!(*condition, Condition::Assigned);
        assert_eq!(assigned[0].at.as_deref(), Some("2026-12-15T10:03:00Z"));
    }

    /// Anyone can file an issue from a template that assigns you, and a bot
    /// that sorts new ones assigns you strangers' too.
    #[test]
    fn being_assigned_counts_by_who_assigned_or_by_the_author_when_a_bot_did() {
        let trust = |actor: &str, author: &str| {
            let json = ANSWER.replace(
                r#""assignee":{"login":"me"}}]}}"#,
                &format!(r#""actor":{actor},"assignee":{{"login":"me"}}}}]}},"author":{author}}}"#),
            );
            let looked = parse(&json, &listen(), &mut String::new()).unwrap();
            looked[1].1[0].trust.clone()
        };
        let user = |login: &str| format!(r#"{{"__typename":"User","login":"{login}"}}"#);
        let bot = r#"{"__typename":"Bot","login":"triage"}"#;
        assert_eq!(trust(&user("me"), &user("stranger")), Trust::Yes);
        assert_eq!(
            trust(&user("maria"), &user("stranger")),
            Trust::IfCanWrite("maria".into())
        );
        assert_eq!(
            trust(&user("stranger"), &user("stranger")),
            Trust::IfCanWrite("stranger".into())
        );
        assert_eq!(
            trust(bot, &user("stranger")),
            Trust::IfCanWrite("stranger".into())
        );
        assert_eq!(trust(bot, &user("me")), Trust::Yes);
        assert_eq!(trust("null", "null"), Trust::No);
    }

    #[test]
    fn someone_github_cannot_be_asked_about_is_asked_about_again() {
        let mut looked = parse(ANSWER, &listen(), &mut String::new()).unwrap();
        let marias = looked.remove(0).1.remove(0);
        assert_eq!(confirm("/no/such/folder", &marias), None);
    }

    #[test]
    fn issues_assigned_to_you_wait_until_github_has_said_who_you_are() {
        assert!(!query(&listen(), "").contains("assigned:"));
        assert!(query(&listen(), "me").contains(r#"filterBy:{assignee:"me"}"#));
        let unasked = r#"{"data":{"viewer":{"login":"me"},"repository":{"labeled":{"nodes":[]}}}}"#;
        let looked = parse(unasked, &listen(), &mut String::new()).unwrap();
        assert_eq!(looked, vec![(Condition::Label("agent".into()), vec![])]);
    }

    #[test]
    fn a_label_from_someone_who_cannot_be_vouched_for_does_not_count() {
        let read_only = ANSWER.replace(
            r#""viewerPermission":"WRITE""#,
            r#""viewerPermission":"READ""#,
        );
        let looked = parse(&read_only, &listen(), &mut String::new()).unwrap();
        let marias = &looked[0].1[0];
        assert_eq!(marias.trust, Trust::No);
        assert_eq!(
            confirm("", marias),
            Some(("2026-12-15T10:01:00Z".to_string(), false))
        );
    }
}
