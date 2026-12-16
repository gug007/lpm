// A GitLab project's open issues that carry a label some automation listens
// for or are assigned to you, for issue_watch.rs. GitLab's list doesn't say
// when or by whom a label was put on or it was assigned, so that's read for an
// issue only once it comes to match.
use crate::githost::{glab_api, GitLabRepo};
use crate::issue_watch_state::{Condition, Found, Looked, Trust};
use crate::jobs::event_issues::{Issue, Listen};
use serde::Deserialize;

const NEWEST: &str = "state=opened&order_by=updated_at&sort=desc&per_page=100";

#[derive(Deserialize, Default)]
#[serde(default)]
struct GlIssue {
    iid: u64,
    title: String,
    web_url: String,
    updated_at: String,
    created_at: String,
    author: Person,
}

#[derive(Deserialize, Default)]
#[serde(default)]
struct Note {
    system: bool,
    body: String,
    created_at: String,
    author: Person,
}

#[derive(Deserialize, Default)]
#[serde(default)]
struct LabelEvent {
    action: String,
    created_at: String,
    label: Option<Named>,
    user: Option<Person>,
}

#[derive(Deserialize, Default)]
#[serde(default)]
struct Named {
    name: String,
}

#[derive(Deserialize, Default)]
#[serde(default)]
struct Person {
    id: u64,
    username: String,
}

fn issues(json: &str) -> Result<Vec<GlIssue>, String> {
    let listed: Vec<GlIssue> = serde_json::from_str(json).map_err(|e| e.to_string())?;
    Ok(listed.into_iter().filter(|i| i.iid > 0).collect())
}

fn found(i: &GlIssue, at: Option<String>) -> Found {
    Found {
        url: i.web_url.clone(),
        issue: Issue {
            tracker: "gitlab".into(),
            number: i.iid,
            title: crate::untrusted::one_line(&i.title),
            ..Issue::default()
        },
        trust: Trust::Yes,
        at,
        linear_id: String::new(),
    }
}

/// What matches each condition now. `me` is who GitLab says you are.
pub(crate) fn look(
    cwd: &str,
    repo: &GitLabRepo,
    listen: &Listen,
    me: &mut String,
) -> Result<Looked, String> {
    let mut looked: Looked = Vec::new();
    for label in &listen.labels {
        let path = format!("issues?{NEWEST}&labels={}", urlencoding::encode(label));
        let listed = issues(&glab_api(cwd, repo, &path, &[])?)?;
        let found = listed.iter().map(|i| found(i, None)).collect();
        looked.push((Condition::Label(label.clone()), found));
    }
    if listen.assigned {
        *me = crate::pr_watch_gitlab::signed_in_as(cwd, repo)?;
        let path = format!(
            "issues?{NEWEST}&assignee_username={}",
            urlencoding::encode(me)
        );
        let listed = issues(&glab_api(cwd, repo, &path, &[])?)?;
        let found = listed
            .iter()
            .map(|i| found(i, Some(i.updated_at.clone())))
            .collect();
        looked.push((Condition::Assigned, found));
    }
    Ok(looked)
}

/// When the issue was assigned, or the label last put on it, and whether by you
/// or someone who can push; None when GitLab couldn't say.
pub(crate) fn confirm(
    cwd: &str,
    repo: &GitLabRepo,
    condition: &Condition,
    found: &Found,
    me: &str,
) -> Option<(String, bool)> {
    let trusted = |who: &Person| {
        if !me.is_empty() && who.username == me {
            return Some(true);
        }
        crate::pr_watch_gitlab::writes(cwd, repo, who.id)
    };
    let Condition::Label(label) = condition else {
        let path = format!("issues/{}", found.issue.number);
        let notes = format!("{path}/notes?sort=desc&order_by=created_at&per_page=100");
        let notes: Vec<Note> =
            serde_json::from_str(&glab_api(cwd, repo, &notes, &[]).ok()?).ok()?;
        if let Some(note) = last_assigned(&notes, me) {
            return Some((note.created_at.clone(), trusted(&note.author)?));
        }
        // Assigned as it was filed, which anyone can do.
        let issue: GlIssue = serde_json::from_str(&glab_api(cwd, repo, &path, &[]).ok()?).ok()?;
        return Some((issue.created_at, trusted(&issue.author)?));
    };
    let path = format!(
        "issues/{}/resource_label_events?per_page=100",
        found.issue.number
    );
    let events: Vec<LabelEvent> =
        serde_json::from_str(&glab_api(cwd, repo, &path, &[]).ok()?).ok()?;
    let put = last_put_on(&events, label)?;
    let counts = put.user.as_ref().map_or(Some(false), trusted)?;
    Some((put.created_at.clone(), counts))
}

/// The newest of `notes`, newest first, that assigned the issue to `me`:
/// "assigned to @a and @me and unassigned @b".
fn last_assigned<'a>(notes: &'a [Note], me: &str) -> Option<&'a Note> {
    notes.iter().find(|n| {
        n.system
            && n.body.starts_with("assigned to ")
            && n.body
                .split("unassigned ")
                .next()
                .unwrap_or_default()
                .split([' ', ','])
                .any(|word| word.strip_prefix('@') == Some(me))
    })
}

fn last_put_on<'a>(events: &'a [LabelEvent], label: &str) -> Option<&'a LabelEvent> {
    events
        .iter()
        .filter(|e| {
            e.action == "add"
                && e.label
                    .as_ref()
                    .is_some_and(|l| l.name.eq_ignore_ascii_case(label))
        })
        .max_by(|a, b| a.created_at.cmp(&b.created_at))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_newest_time_the_label_was_put_on_counts() {
        let events: Vec<LabelEvent> = serde_json::from_str(
            r#"[{"action":"add","created_at":"2026-12-15T09:00:00.000Z","label":{"name":"agent"},"user":{"id":1,"username":"old"}},
{"action":"remove","created_at":"2026-12-15T09:30:00.000Z","label":{"name":"agent"},"user":{"id":1,"username":"old"}},
{"action":"add","created_at":"2026-12-15T10:00:00.000Z","label":{"name":"Agent"},"user":{"id":2,"username":"dev"}},
{"action":"add","created_at":"2026-12-15T11:00:00.000Z","label":{"name":"bug"},"user":{"id":3,"username":"x"}}]"#,
        )
        .unwrap();
        let put = last_put_on(&events, "agent").unwrap();
        assert_eq!(put.created_at, "2026-12-15T10:00:00.000Z");
        assert_eq!(put.user.as_ref().unwrap().username, "dev");
        assert!(last_put_on(&events, "ui").is_none());
    }

    #[test]
    fn who_assigned_you_comes_from_the_newest_note_that_did() {
        let notes: Vec<Note> = serde_json::from_str(
            r#"[{"system":true,"body":"unassigned @me","created_at":"4","author":{"id":1,"username":"a"}},
{"system":true,"body":"assigned to @b and unassigned @me","created_at":"3","author":{"id":1,"username":"a"}},
{"system":false,"body":"assigned to @me","created_at":"2","author":{"id":9,"username":"stranger"}},
{"system":true,"body":"assigned to @b, @me, and @c","created_at":"1","author":{"id":2,"username":"lead"}},
{"system":true,"body":"assigned to @me","created_at":"0","author":{"id":3,"username":"old"}}]"#,
        )
        .unwrap();
        let note = last_assigned(&notes, "me").unwrap();
        assert_eq!(note.author.username, "lead");
        assert!(last_assigned(&notes, "men").is_none());
        assert!(last_assigned(&[], "me").is_none());
    }
}
