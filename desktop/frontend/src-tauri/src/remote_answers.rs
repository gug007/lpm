// Phone-side copy of an agent's answers: the `answers` verb behind the copy key
// on the phone's terminal screen.
//
// The phone names a terminal, or a past session its Resume Session sheet lists. The Mac maps a terminal to the agent
// session the desktop's tab tree reported for it, then reads that session's
// transcript exactly as the desktop's copy pill does, so the clipboard gets the
// original markdown. Transcripts reach tens of megabytes, so the read runs on a
// worker and answers through the out-queue.
use crate::agent_conversation_media::{named_in, Media};
use crate::agent_last_answer::{agent_recent_answers, RecentAnswer};
use serde::Serialize;
use serde_json::{json, Value};
use std::sync::mpsc::SyncSender;

pub const FEATURE: &str = "agentAnswers";
/// `answers` of a past session the phone lists, in place of a terminal's.
pub const SESSION_FEATURE: &str = "sessionAnswers";

/// The desktop's pick-list length.
const MAX_ANSWERS: usize = 20;
/// What one list reply may carry over a phone's link. The newest answer always
/// goes out whole, whatever its size.
const REPLY_BUDGET: usize = 1 << 20;

/// An answer as the phone gets it: with the pictures and videos it names, as its
/// conversation shows them, for the phone's reply screen.
#[derive(Debug, PartialEq, Serialize)]
struct PhoneAnswer {
    #[serde(flatten)]
    answer: RecentAnswer,
    #[serde(skip_serializing_if = "Vec::is_empty")]
    media: Vec<Media>,
}

/// The agent conversation a terminal belongs to, as the desktop reported it.
#[derive(Debug, Clone, PartialEq)]
pub struct AgentSession {
    pub provider: String,
    pub session_id: String,
}

impl AgentSession {
    pub fn from_value(v: &Value) -> Option<Self> {
        let field = |k: &str| v.get(k).and_then(Value::as_str).filter(|s| !s.is_empty());
        Some(Self {
            provider: field("provider")?.to_string(),
            session_id: field("sessionId")?.to_string(),
        })
    }

    /// "provider/session", as it's saved.
    pub fn key(&self) -> String {
        format!("{}/{}", self.provider, self.session_id)
    }

    pub fn of_key(key: &str) -> Option<Self> {
        let (provider, session_id) = key.split_once('/')?;
        Some(Self {
            provider: provider.to_string(),
            session_id: session_id.to_string(),
        })
    }
}

pub fn handle(out: &SyncSender<String>, v: &Value, session: Option<AgentSession>) {
    let field = |k: &str| {
        v.get(k)
            .and_then(Value::as_str)
            .map(str::to_string)
            .unwrap_or_default()
    };
    let id = field("id");
    let project = field("project");
    let limit = clamp_limit(v.get("limit").and_then(Value::as_u64));
    let req_id = v.get("reqId").cloned().unwrap_or(Value::Null);
    let out = out.clone();
    std::thread::spawn(move || {
        let mut reply = match read(project, session, limit) {
            Ok(answers) => json!({ "ok": true, "answers": answers }),
            Err(e) => json!({ "ok": false, "error": e }),
        };
        reply["t"] = json!("answers");
        reply["id"] = json!(id);
        if !req_id.is_null() {
            reply["reqId"] = req_id;
        }
        let _ = out.try_send(reply.to_string());
    });
}

/// A terminal with no reported session (a fresh Codex before its first hook, a
/// plain shell) has nothing to copy yet, which is an answer, not an error.
fn read(
    project: String,
    session: Option<AgentSession>,
    limit: usize,
) -> Result<Vec<PhoneAnswer>, String> {
    let Some(session) = session else {
        return Ok(Vec::new());
    };
    let answers = within_budget(
        agent_recent_answers(project.clone(), session.provider, session.session_id, limit)?,
        REPLY_BUDGET,
    );
    let texts: Vec<&str> = answers.iter().map(|a| a.text.as_str()).collect();
    let media = named_in(&project, &texts);
    Ok(answers
        .into_iter()
        .zip(media)
        .map(|(answer, media)| PhoneAnswer { answer, media })
        .collect())
}

fn clamp_limit(limit: Option<u64>) -> usize {
    limit
        .map_or(1, |n| usize::try_from(n).unwrap_or(MAX_ANSWERS))
        .clamp(1, MAX_ANSWERS)
}

/// Keeps answers newest first until `budget` bytes are spent, dropping the
/// oldest. The first answer is kept even when it alone is over budget.
fn within_budget(answers: Vec<RecentAnswer>, budget: usize) -> Vec<RecentAnswer> {
    let mut used = 0;
    answers
        .into_iter()
        .enumerate()
        .take_while(|(i, answer)| {
            used += answer.text.len();
            *i == 0 || used <= budget
        })
        .map(|(_, answer)| answer)
        .collect()
}

#[cfg(test)]
#[path = "remote_answers_tests.rs"]
mod tests;
