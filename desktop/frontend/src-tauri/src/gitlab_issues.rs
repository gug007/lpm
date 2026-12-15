//! A GitLab project's issues through `glab api`, in the shapes issues.rs gives
//! GitHub's.
use crate::githost::{glab_api, GitLabRepo};
use crate::issues::{author, open_issue, Discussion, OpenIssue};
use crate::untrusted::{one_line, plain};
use serde::Deserialize;

#[derive(Deserialize, Default)]
#[serde(default)]
struct Issue {
    iid: u64,
    title: String,
    web_url: String,
    description: Option<String>,
    labels: Vec<String>,
    author: Option<Author>,
}

#[derive(Deserialize, Default)]
#[serde(default)]
struct Author {
    username: String,
}

#[derive(Deserialize, Default)]
#[serde(default)]
struct Note {
    body: String,
    author: Option<Author>,
    system: bool,
}

pub(crate) fn open(cwd: &str, repo: &GitLabRepo) -> Result<Vec<OpenIssue>, String> {
    let json = glab_api(
        cwd,
        repo,
        "issues?state=opened&order_by=created_at&sort=desc&per_page=100",
        &[],
    )?;
    parse_list(&json)
}

pub(crate) fn discussion(cwd: &str, repo: &GitLabRepo, iid: u64) -> Result<Discussion, String> {
    let issue = glab_api(cwd, repo, &format!("issues/{iid}"), &[])?;
    let notes = format!("issues/{iid}/notes?sort=asc&order_by=created_at&per_page=100");
    let notes = glab_api(cwd, repo, &notes, &[]).unwrap_or_default();
    parse_view(&issue, &notes)
}

/// GitLab sends at most this many a page.
const LABELS_PAGE: usize = 100;
/// 2,000 labels: past that a list to pick from is no use, and a name can be typed.
const LABELS_PAGES: usize = 20;

pub(crate) fn labels(cwd: &str, repo: &GitLabRepo) -> Result<Vec<String>, String> {
    every_label(|page| {
        let path = format!("labels?per_page={LABELS_PAGE}&page={page}&with_counts=false");
        glab_api(cwd, repo, &path, &[])
    })
}

fn every_label(read: impl Fn(usize) -> Result<String, String>) -> Result<Vec<String>, String> {
    let mut names = Vec::new();
    for page in 1..=LABELS_PAGES {
        let listed: Vec<Label> = serde_json::from_str(&read(page)?).map_err(|e| e.to_string())?;
        let last = listed.len() < LABELS_PAGE;
        names.extend(listed.into_iter().map(|l| l.name));
        if last {
            break;
        }
    }
    Ok(names)
}

#[derive(Deserialize, Default)]
#[serde(default)]
struct Label {
    name: String,
}

fn parse_list(json: &str) -> Result<Vec<OpenIssue>, String> {
    let listed: Vec<Issue> = serde_json::from_str(json).map_err(|e| e.to_string())?;
    Ok(listed
        .into_iter()
        .filter(|i| i.iid > 0)
        .map(|i| {
            let author = i.author.map(|a| a.username).unwrap_or_default();
            open_issue(i.iid, &i.title, i.web_url, author, i.labels)
        })
        .collect())
}

fn parse_view(issue: &str, notes: &str) -> Result<Discussion, String> {
    let issue: Issue = serde_json::from_str(issue).map_err(|e| e.to_string())?;
    let notes: Vec<Note> = serde_json::from_str(notes).unwrap_or_default();
    Ok(Discussion {
        number: issue.iid,
        title: one_line(&issue.title),
        url: issue.web_url,
        body: plain(&issue.description.unwrap_or_default()),
        comments: notes
            .into_iter()
            .filter(|n| !n.system)
            .map(|n| (author(n.author.map(|a| a.username)), plain(&n.body)))
            .collect(),
        reader: format!("glab issue view {} --comments", issue.iid),
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_gitlabs_issues_and_drops_what_the_system_wrote() {
        let listed = parse_list(
            r#"[{"iid":8,"title":"Dark mode","web_url":"https://gitlab.com/g/p/-/issues/8","labels":["ui"],"author":{"username":"maria"}}]"#,
        )
        .unwrap();
        assert_eq!(listed[0].branch, "8-dark-mode");
        assert_eq!(listed[0].labels, vec!["ui"]);

        let d = parse_view(
            r#"{"iid":8,"title":"Dark mode","web_url":"https://gitlab.com/g/p/-/issues/8","description":null}"#,
            r#"[{"body":"added label ~ui","system":true},{"body":"Follow the system","author":{"username":"dev"},"system":false}]"#,
        )
        .unwrap();
        assert_eq!(d.body, "");
        assert_eq!(
            d.comments,
            vec![("dev".to_string(), "Follow the system".to_string())]
        );
        assert_eq!(d.reader, "glab issue view 8 --comments");
    }

    #[test]
    fn labels_past_the_first_page_are_read_too() {
        let page = |from: usize, to: usize| {
            let labels: Vec<_> = (from..to)
                .map(|n| serde_json::json!({ "name": format!("l{n}") }))
                .collect();
            serde_json::json!(labels).to_string()
        };
        let asked = std::cell::RefCell::new(Vec::new());
        let names = every_label(|n| {
            asked.borrow_mut().push(n);
            Ok(match n {
                1 => page(0, 100),
                2 => page(100, 200),
                _ => page(200, 230),
            })
        })
        .unwrap();
        assert_eq!(names.len(), 230);
        assert_eq!(names[229], "l229");
        assert_eq!(*asked.borrow(), vec![1, 2, 3]);
        assert!(every_label(|_| Err("glab isn't signed in".into())).is_err());
    }
}
