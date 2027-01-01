//! Finding text in a browser tab's page or a mini app's, for its Find bar. The page is asked
//! with a script of lpm's own (browser_find.js) that marks what it finds and
//! answers with where it is among how many, numbers the page could make up.
use crate::browser::eval_answer;
use crate::rt::{AppHandle, Webview};
use serde::Serialize;
use std::sync::OnceLock;
use std::time::Duration;
use tauri::Manager;

const SCRIPT: &str = include_str!("browser_find.js");
const WAIT: Duration = Duration::from_secs(5);
const MAX_QUERY: usize = 500;
const MAX_ANSWER: usize = 200;

#[derive(Debug, Clone, Copy, Default, PartialEq, Serialize)]
pub struct Found {
    /// From 0; -1 when there's none.
    pub index: i64,
    pub count: u32,
    /// The page has more than were counted.
    pub capped: bool,
}

impl Found {
    const NONE: Found = Found {
        index: -1,
        count: 0,
        capped: false,
    };
}

fn key() -> &'static str {
    static KEY: OnceLock<String> = OnceLock::new();
    KEY.get_or_init(|| format!("__lpmFind_{}", uuid::Uuid::new_v4().simple()))
}

fn question(query: &str, step: i32, stay: bool) -> Option<String> {
    let query: String = query.chars().take(MAX_QUERY).collect();
    let query = serde_json::to_string(&query).ok()?;
    let script = SCRIPT.trim_end();
    Some(format!(
        "{script}({:?},{query},{},{stay})",
        key(),
        step.signum()
    ))
}

/// The engine hands the script's string over as JSON of it.
fn answer(raw: &str) -> Option<Found> {
    if raw.len() > MAX_ANSWER {
        return None;
    }
    let text: String = serde_json::from_str(raw).ok()?;
    let said: Vec<serde_json::Value> = serde_json::from_str(&text).ok()?;
    let at = u32::try_from(said.first()?.as_u64()?).ok()?;
    let count = u32::try_from(said.get(1)?.as_u64()?).ok()?;
    Some(Found {
        index: i64::from(at.min(count)) - 1,
        count,
        capped: said.get(2).and_then(|v| v.as_bool()).unwrap_or(false),
    })
}

fn ask(page: &Webview, script: String) -> Option<Found> {
    answer(&eval_answer(page, script, WAIT)?)
}

/// Marks `query` on the tab's page and goes to a match: the one in view or the
/// one it was on for a `step` of 0, else the next or the one before. An empty
/// `query` takes the marks away. With `stay` the page isn't scrolled to the match.
#[tauri::command(async)]
pub fn find_in_browser(
    app: AppHandle,
    id: String,
    query: String,
    step: i32,
    stay: Option<bool>,
) -> Found {
    app.get_webview(&id)
        .and_then(|page| ask(&page, question(&query, step, stay.unwrap_or(false))?))
        .unwrap_or(Found::NONE)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_only_numbers_it_can_show() {
        assert_eq!(
            answer(r#""[2,7,false]""#),
            Some(Found {
                index: 1,
                count: 7,
                capped: false
            })
        );
        assert_eq!(answer(r#""[0,0]""#), Some(Found::NONE));
        assert_eq!(answer(r#""[9,3]""#).map(|f| f.index), Some(2));
        assert_eq!(answer(r#""[-1,3]""#), None);
        assert_eq!(answer("null"), None);
        assert_eq!(answer(&format!("\"{}\"", "1".repeat(500))), None);
    }

    #[test]
    fn a_query_is_text_whatever_it_holds() {
        let asked = question("\");alert(1)//", 5, false).unwrap();
        assert!(asked.ends_with(r#","\");alert(1)//",1,false)"#));
    }
}
