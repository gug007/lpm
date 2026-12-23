//! What lpm does to a pull request through `gh`: submits a review, with notes
//! on lines of its diff, from the desktop or the phone, and from the phone also
//! picks who reviews one and brings its base branch's new commits into it.
use crate::gitpaths::Place;
use crate::pr_inbox::Reviewer;
use crate::pull_request::{gh_command, gh_out};
use crate::pull_request_approval::reviewer;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::io::Write;

#[derive(Deserialize, Debug, Clone, PartialEq)]
pub struct LineNote {
    pub path: String,
    pub line: u64,
    /// Where a note on several lines begins; `line` is their last.
    #[serde(default, rename = "startLine")]
    pub start_line: Option<u64>,
    /// "RIGHT" for an added or unchanged line, "LEFT" for a removed one.
    #[serde(default = "right")]
    pub side: String,
    pub body: String,
}

fn right() -> String {
    "RIGHT".into()
}

/// GitHub's name for the verdict: Approve, Request changes, or Comment.
fn event(verdict: &str) -> Result<&'static str, String> {
    match verdict {
        "approve" => Ok("APPROVE"),
        "changes" => Ok("REQUEST_CHANGES"),
        "comment" => Ok("COMMENT"),
        _ => Err(format!("Unknown review: {verdict}")),
    }
}

fn payload(verdict: &str, body: &str, commit: &str, notes: &[LineNote]) -> Result<Value, String> {
    let event = event(verdict)?;
    let body = body.trim();
    if event == "REQUEST_CHANGES" && body.is_empty() {
        return Err("Say what needs to change.".into());
    }
    if event == "COMMENT" && body.is_empty() && notes.is_empty() {
        return Err("Write a comment or leave a note on a line.".into());
    }
    let mut review = json!({ "event": event, "body": body });
    if !commit.is_empty() {
        review["commit_id"] = json!(commit);
    }
    let comments: Vec<Value> = notes
        .iter()
        .filter(|n| !n.body.trim().is_empty() && !n.path.is_empty() && n.line > 0)
        .map(|n| {
            let side = if n.side == "LEFT" { "LEFT" } else { "RIGHT" };
            let mut comment =
                json!({ "path": n.path, "line": n.line, "side": side, "body": n.body.trim() });
            if let Some(start) = n.start_line.filter(|s| (1..n.line).contains(s)) {
                comment["start_line"] = json!(start);
                comment["start_side"] = json!(side);
            }
            comment
        })
        .collect();
    if !comments.is_empty() {
        review["comments"] = json!(comments);
    }
    Ok(review)
}

/// Your review of pull request `number` in the project at `cwd`, left on
/// `commit`, with notes on its files as the project names them.
#[tauri::command(async)]
pub fn submit_pull_request_review(
    cwd: String,
    number: u64,
    verdict: String,
    body: String,
    commit: String,
    mut notes: Vec<LineNote>,
) -> Result<(), String> {
    let place = Place::of(&cwd);
    for note in &mut notes {
        note.path = place.to_top(&note.path);
    }
    submit(&cwd, number, &verdict, &body, &commit, &notes)
}

pub fn submit(
    cwd: &str,
    number: u64,
    verdict: &str,
    body: &str,
    commit: &str,
    notes: &[LineNote],
) -> Result<(), String> {
    let review = payload(verdict, body, commit, notes)?;
    let endpoint = format!("repos/{{owner}}/{{repo}}/pulls/{number}/reviews");
    gh_with_input(
        cwd,
        &["api", "--method", "POST", &endpoint, "--input", "-"],
        &review.to_string(),
    )
    .map_err(|e| plain_error(&e))
}

/// `gh` with `input` on its stdin, which reaches it over SSH too.
fn gh_with_input(cwd: &str, args: &[&str], input: &str) -> Result<(), String> {
    use std::process::Stdio;
    let mut child = gh_command(cwd, args)?
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .map_err(|e| e.to_string())?;
    if let Some(mut stdin) = child.stdin.take() {
        stdin
            .write_all(input.as_bytes())
            .map_err(|e| e.to_string())?;
    }
    let out = child.wait_with_output().map_err(|e| e.to_string())?;
    if out.status.success() {
        return Ok(());
    }
    Err([out.stderr, out.stdout]
        .iter()
        .map(|said| String::from_utf8_lossy(said).trim().to_string())
        .find(|s| !s.is_empty())
        .unwrap_or_else(|| format!("gh exited with status {}", out.status)))
}

/// GitHub's refusal in plain words, else what `gh` said.
fn plain_error(error: &str) -> String {
    let lower = error.to_lowercase();
    if lower.contains("approve your own pull request") {
        return "You can't approve your own pull request.".into();
    }
    if lower.contains("request changes on your own pull request") {
        return "You can't request changes on your own pull request.".into();
    }
    if lower.contains("commit_id") && lower.contains("not part of") {
        return "The commits you reviewed were replaced by new ones. Check the files again, then send your review."
            .into();
    }
    if lower.contains("must be part of the diff")
        || lower.contains("could not be resolved")
        || lower.contains("line must be part")
    {
        return "A note is on a line that's no longer in the pull request. Open the files again and move it."
            .into();
    }
    if lower.contains("http 404") || lower.contains("not found") {
        return "GitHub couldn't find this pull request, or this account can't review it.".into();
    }
    error.to_string()
}

#[derive(Serialize, Debug, PartialEq)]
pub struct ReviewerChoices {
    /// Asked now, users and teams alike.
    pub requested: Vec<String>,
    /// Who has reviewed already, by latest verdict.
    pub reviewed: Vec<Reviewer>,
    /// Who may be asked: people with access to the repository, but the author.
    pub candidates: Vec<String>,
}

/// Who reviews pull request `number`, and who else could.
pub fn reviewer_choices(cwd: &str, number: u64) -> Result<ReviewerChoices, String> {
    let (view, people) = std::thread::scope(|scope| {
        let people = scope.spawn(|| {
            gh_out(
                cwd,
                &[
                    "api",
                    "repos/{owner}/{repo}/assignees?per_page=100",
                    "--jq",
                    "[.[].login]",
                ],
            )
        });
        let view = gh_out(
            cwd,
            &[
                "pr",
                "view",
                &number.to_string(),
                "--json",
                "author,reviewRequests,latestReviews,url",
            ],
        );
        (view, people.join().unwrap_or_else(|_| Ok("[]".into())))
    });
    let view: Value = serde_json::from_str(&view?).map_err(|e| e.to_string())?;
    let people: Vec<String> = people
        .ok()
        .and_then(|json| serde_json::from_str(&json).ok())
        .unwrap_or_default();
    Ok(choices(&view, people))
}

fn choices(view: &Value, people: Vec<String>) -> ReviewerChoices {
    let list = |k: &str| view[k].as_array().cloned().unwrap_or_default();
    let author = view
        .pointer("/author/login")
        .and_then(Value::as_str)
        .unwrap_or_default()
        .to_string();
    // A team is asked as "org/slug", the org being the repository's owner.
    let owner = view["url"]
        .as_str()
        .and_then(|url| url.split('/').nth(3))
        .unwrap_or_default();
    let requested: Vec<String> = list("reviewRequests")
        .iter()
        .filter_map(|request| {
            let name = reviewer(request)?;
            let team = request["login"].as_str().unwrap_or_default().is_empty();
            Some(if team && !owner.is_empty() && !name.contains('/') {
                format!("{owner}/{name}")
            } else {
                name
            })
        })
        .collect();
    let reviewed: Vec<Reviewer> = crate::pr_inbox::reviewers(&list("latestReviews"), &[])
        .into_iter()
        .filter(|r| r.login != author)
        .collect();
    let mut candidates: Vec<String> = people
        .into_iter()
        .filter(|p| !p.eq_ignore_ascii_case(&author))
        .collect();
    for asked in requested.iter().chain(reviewed.iter().map(|r| &r.login)) {
        if !candidates.contains(asked) {
            candidates.push(asked.clone());
        }
    }
    candidates.sort_by_key(|c| c.to_lowercase());
    ReviewerChoices {
        requested,
        reviewed,
        candidates,
    }
}

/// A GitHub login or "org/team": nothing `gh` could read as a flag.
fn valid_reviewer(name: &str) -> bool {
    !name.is_empty()
        && !name.starts_with('-')
        && name
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || matches!(c, '-' | '_' | '.' | '/'))
}

/// Ask `add` to review pull request `number` and stop asking `remove`.
pub fn set_reviewers(
    cwd: &str,
    number: u64,
    add: &[String],
    remove: &[String],
) -> Result<(), String> {
    if let Some(bad) = add.iter().chain(remove).find(|r| !valid_reviewer(r)) {
        return Err(format!("Not a GitHub user or team: {bad}"));
    }
    if add.is_empty() && remove.is_empty() {
        return Ok(());
    }
    let number = number.to_string();
    let add = format!("--add-reviewer={}", add.join(","));
    let remove = format!("--remove-reviewer={}", remove.join(","));
    let mut args = vec!["pr", "edit", number.as_str()];
    if !add.ends_with('=') {
        args.push(&add);
    }
    if !remove.ends_with('=') {
        args.push(&remove);
    }
    gh_out(cwd, &args).map(|_| ()).map_err(|e| plain_error(&e))
}

/// Merge pull request `number`'s base branch into it, as GitHub's Update branch
/// button does; whether it already had every commit.
pub fn update_branch(cwd: &str, number: u64) -> Result<bool, String> {
    let number = number.to_string();
    let out = gh_command(cwd, &["pr", "update-branch", &number])?
        .output()
        .map_err(|e| e.to_string())?;
    let said = format!(
        "{}\n{}",
        String::from_utf8_lossy(&out.stdout),
        String::from_utf8_lossy(&out.stderr)
    );
    if out.status.success() {
        return Ok(said.contains("already up-to-date") || said.contains("already up to date"));
    }
    let said = said.trim();
    Err(if said.is_empty() {
        format!("gh exited with status {}", out.status)
    } else {
        plain_error(said)
    })
}

#[cfg(test)]
#[path = "pr_review_submit_tests.rs"]
mod tests;
