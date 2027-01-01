//! What a pull request is for, in its author's words: shown above its changes, and read
//! beside them so they come as fast.
use crate::pr_watch_github::ask;
use serde::Serialize;

const QUERY: &str = "\
query($owner:String!,$name:String!,$number:Int!){\
repository(owner:$owner,name:$name){pullRequest(number:$number){\
author{login} createdAt headRefName baseRefName body}}}";

#[derive(Serialize, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct PullAbout {
    pub author: String,
    /// Seconds since 1970.
    pub created_at: i64,
    pub head: String,
    pub base: String,
    /// Markdown.
    pub body: String,
}

#[tauri::command(async)]
pub fn pull_request_about(cwd: String, number: u64) -> Result<PullAbout, String> {
    parse(&ask(&cwd, QUERY, &["-F", &format!("number={number}")])?)
}

fn parse(json: &str) -> Result<PullAbout, String> {
    let reply: serde_json::Value =
        serde_json::from_str(json).map_err(|e| format!("Couldn't read GitHub's answer: {e}"))?;
    let pull = &reply["data"]["repository"]["pullRequest"];
    let text = |key: &str| pull[key].as_str().unwrap_or_default();
    if text("headRefName").is_empty() {
        return Err("GitHub didn't send the pull request".into());
    }
    Ok(PullAbout {
        author: crate::issues::author(pull["author"]["login"].as_str().map(str::to_string)),
        created_at: chrono::DateTime::parse_from_rfc3339(text("createdAt"))
            .map_or(0, |at| at.timestamp()),
        head: text("headRefName").into(),
        base: text("baseRefName").into(),
        body: text("body").replace("\r\n", "\n").trim().into(),
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_who_opened_it_when_and_why() {
        let about = parse(
            r#"{"data":{"repository":{"pullRequest":{"author":{"login":"maria"},
                "createdAt":"1970-01-01T00:01:00Z","headRefName":"perf/search","baseRefName":"main",
                "body":"Search was slow.\r\n\r\n- Faster\r\n"}}}}"#,
        )
        .unwrap();
        assert_eq!(
            about,
            PullAbout {
                author: "maria".into(),
                created_at: 60,
                head: "perf/search".into(),
                base: "main".into(),
                body: "Search was slow.\n\n- Faster".into(),
            }
        );
    }

    #[test]
    fn a_deleted_account_and_no_words_still_read() {
        let about = parse(
            r#"{"data":{"repository":{"pullRequest":{"author":null,"createdAt":"x",
                "headRefName":"fix","baseRefName":"main","body":null}}}}"#,
        )
        .unwrap();
        assert_eq!((about.created_at, about.body.as_str()), (0, ""));
        assert!(parse(r#"{"data":{"repository":{"pullRequest":null}}}"#).is_err());
    }
}
