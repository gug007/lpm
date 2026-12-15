// Linear, for the automations an issue there starts (issue_watch.rs): the API
// key kept in the system's secret store, the labels the editor offers, and the
// issues that carry a label or are assigned to the person the key is theirs.
use crate::secrets;
use crate::untrusted::{one_line, plain};
use crate::updates::run_off_worker;
use serde::Deserialize;
use serde_json::{json, Value};
use std::time::Duration;

const API: &str = "https://api.linear.app/graphql";
/// Linear's own largest page.
const LISTED: usize = 250;
const COMMENTS: usize = 30;
const OPEN: &str = r#"state:{type:{nin:["completed","canceled"]}}"#;
/// Not an issue's labels: Linear counts every page as full and refuses a query
/// past 10,000 points, which a list inside a list of 250 goes over.
const FIELDS: &str = "id identifier title url updatedAt branchName team{key}";

fn api_base() -> String {
    #[cfg(debug_assertions)]
    if let Ok(base) = std::env::var("LPM_LINEAR_API") {
        return base;
    }
    API.to_string()
}

pub(crate) fn key() -> Option<String> {
    secrets::get(secrets::LINEAR_API_KEY).ok().flatten()
}

fn ask(key: &str, query: &str, variables: Value) -> Result<Value, String> {
    let resp = crate::telegram::client(Duration::from_secs(30))?
        .post(api_base())
        .header("content-type", "application/json")
        .header("authorization", key)
        .body(json!({ "query": query, "variables": variables }).to_string())
        .send()
        .map_err(|e| format!("Couldn't reach Linear: {}", e.without_url()))?;
    let status = resp.status();
    if status == reqwest::StatusCode::UNAUTHORIZED {
        return Err("Linear didn't accept the API key.".into());
    }
    let reply: Value = serde_json::from_str(&resp.text().unwrap_or_default())
        .map_err(|_| format!("Linear answered {status} with something unreadable."))?;
    if let Some(message) = reply["errors"][0]["message"].as_str() {
        return Err(format!("Linear: {message}"));
    }
    Ok(reply["data"].clone())
}

#[tauri::command(async)]
pub fn linear_status() -> Value {
    json!({ "connected": secrets::has(secrets::LINEAR_API_KEY) })
}

/// Checks the key with Linear before keeping it.
#[tauri::command(async)]
pub fn linear_connect(key: String) -> Result<(), String> {
    let key = key.trim().to_string();
    if key.is_empty() {
        return Err("Paste a Linear API key.".into());
    }
    run_off_worker(move || {
        ask(&key, "query{viewer{id}}", json!({}))?;
        secrets::set(secrets::LINEAR_API_KEY, &key)
    })
}

#[tauri::command(async)]
pub fn linear_disconnect() -> Result<(), String> {
    secrets::delete(secrets::LINEAR_API_KEY)
}

pub(crate) fn labels() -> Result<Vec<String>, String> {
    let key = key().ok_or("Connect Linear to see its labels.")?;
    run_off_worker(move || {
        let query = format!("query{{issueLabels(first:{LISTED}){{nodes{{name}}}}}}");
        let data = ask(&key, &query, json!({}))?;
        Ok(data["issueLabels"]["nodes"]
            .as_array()
            .into_iter()
            .flatten()
            .filter_map(|n| n["name"].as_str())
            .map(str::to_string)
            .collect())
    })
}

#[derive(Deserialize, Debug, Clone, PartialEq)]
#[serde(rename_all = "camelCase")]
pub(crate) struct LinearIssue {
    pub(crate) id: String,
    pub(crate) identifier: String,
    #[serde(default)]
    pub(crate) title: String,
    #[serde(default)]
    pub(crate) url: String,
    #[serde(default)]
    pub(crate) updated_at: String,
    #[serde(default)]
    pub(crate) branch_name: String,
    #[serde(default)]
    team: Option<Team>,
}

#[derive(Deserialize, Debug, Clone, PartialEq)]
struct Team {
    #[serde(default)]
    key: String,
}

impl LinearIssue {
    pub(crate) fn team(&self) -> &str {
        self.team.as_ref().map(|t| t.key.as_str()).unwrap_or("")
    }
}

/// The open issues that carry each of `labels`, in their order, and those
/// assigned to the key's owner when `assigned`.
pub(crate) struct Listing {
    pub(crate) labeled: Vec<Vec<LinearIssue>>,
    pub(crate) assigned: Vec<LinearIssue>,
}

fn listing_query(labels: &[String], assigned: bool) -> String {
    let mut parts = Vec::new();
    // A full page is some 700 points.
    let page = LISTED * 10 / (labels.len() + 1).max(10);
    for (i, label) in labels.iter().enumerate() {
        let name = json!(label);
        parts.push(format!(
            "label{i}:issues(first:{page},orderBy:updatedAt,filter:{{labels:{{some:{{name:{{eqIgnoreCase:{name}}}}}}},{OPEN}}}){{nodes{{{FIELDS}}}}}"
        ));
    }
    if assigned {
        parts.push(format!(
            "viewer{{assignedIssues(first:{page},orderBy:updatedAt,filter:{{{OPEN}}}){{nodes{{{FIELDS}}}}}}}"
        ));
    }
    format!("query{{{}}}", parts.join(" "))
}

fn nodes(value: &Value) -> Vec<LinearIssue> {
    serde_json::from_value(value["nodes"].clone()).unwrap_or_default()
}

pub(crate) fn listing(key: &str, labels: &[String], assigned: bool) -> Result<Listing, String> {
    if labels.is_empty() && !assigned {
        return Ok(Listing {
            labeled: Vec::new(),
            assigned: Vec::new(),
        });
    }
    let data = ask(key, &listing_query(labels, assigned), json!({}))?;
    Ok(Listing {
        labeled: (0..labels.len())
            .map(|i| nodes(&data[format!("label{i}")]))
            .collect(),
        assigned: nodes(&data["viewer"]["assignedIssues"]),
    })
}

/// An issue's title, link, description and comments, every text `plain`.
pub(crate) fn discussion(key: &str, id: &str) -> Result<crate::issues::Discussion, String> {
    let query = format!(
        "query($id:String!){{issue(id:$id){{identifier title url description comments(first:{COMMENTS}){{nodes{{body user{{name}}}}}}}}}}"
    );
    let data = ask(key, &query, json!({ "id": id }))?;
    let issue = &data["issue"];
    let text = |v: &Value| v.as_str().unwrap_or_default().to_string();
    let identifier = text(&issue["identifier"]);
    Ok(crate::issues::Discussion {
        number: 0,
        title: one_line(&text(&issue["title"])),
        url: text(&issue["url"]),
        body: plain(&text(&issue["description"])),
        comments: issue["comments"]["nodes"]
            .as_array()
            .into_iter()
            .flatten()
            .map(|c| {
                let who = text(&c["user"]["name"]);
                let who = if who.is_empty() {
                    "someone".into()
                } else {
                    who
                };
                (who, plain(&text(&c["body"])))
            })
            .collect(),
        reader: format!("the issue {identifier} in Linear"),
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn asks_only_for_what_some_automation_listens_to() {
        let both = listing_query(&["agent".into(), "say \"hi\"".into()], true);
        assert!(both.contains(r#"label0:issues(first:250,orderBy:updatedAt,filter:{labels:{some:{name:{eqIgnoreCase:"agent"}}}"#));
        assert!(both.contains(r#"label1:"#) && both.contains(r#"{eqIgnoreCase:"say \"hi\""}"#));
        assert!(both.contains("viewer{assignedIssues("));
        let labels_only = listing_query(&["agent".into()], false);
        assert!(!labels_only.contains("viewer"));
        let assigned_only = listing_query(&[], true);
        assert!(!assigned_only.contains("label0:"));
        assert!(!both.contains("labels{nodes"));
    }

    /// 1 point an issue and its team, 0.1 a field, as Linear counts a full page.
    #[test]
    fn a_look_stays_under_what_linear_answers() {
        for count in [0, 1, 9, 10, 40, 200] {
            let labels: Vec<String> = (0..count).map(|i| format!("label {i}")).collect();
            let points: f64 = listing_query(&labels, true)
                .split("(first:")
                .skip(1)
                .map(|q| q.split(',').next().unwrap().parse::<f64>().unwrap() * 2.7)
                .sum();
            assert!(points < 10_000.0, "{count} labels cost {points}");
        }
    }

    #[test]
    fn reads_an_issue_with_its_team() {
        let issue: LinearIssue = serde_json::from_value(json!({
            "id": "a1", "identifier": "ENG-12", "title": "Retry webhooks",
            "url": "https://linear.app/acme/issue/ENG-12", "updatedAt": "2026-12-15T10:00:00.000Z",
            "branchName": "maria/eng-12-retry-webhooks", "team": { "key": "ENG" }
        }))
        .unwrap();
        assert_eq!(issue.team(), "ENG");
    }
}
