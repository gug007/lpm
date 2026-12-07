//! A one-off Claude run (a commit message, PR text, a branch name, an improved
//! prompt) that stopped because its account ran out: the 5-hour or weekly
//! limit, a weekly limit on one model, or a hold. The run's stream says so;
//! the account is filed as blocked the way a stopped tab's is, and the run
//! fails with the stop and the account the pool would pick instead, for the
//! window to offer. Nothing moves until the user picks one (or the settings
//! say to switch by themselves): `use_ai_account` names the account the retry
//! runs on.
use crate::agent_limits::now_secs;
use crate::claude_limit_hits::{self as hits, Stop};
use crate::claude_limit_stops::{self as stops, Kind, StopView};
use serde::Serialize;
use serde_json::{json, Value};
use std::sync::Mutex;
use std::time::Duration;

/// Marks a run's error as a stop: the JSON of `Failure` follows.
pub(crate) const PREFIX: &str = "ai-limit:";

/// The phone may send `account`, `agent` and `model` with `gitGenMessage` and
/// `gitGenPr`, and reads `limit` and `retried` on their replies.
pub(crate) const PHONE_FEATURE: &str = "aiLimit";

/// The project a run made outside any project picks its account for.
pub(crate) const GLOBAL_PROJECT: &str = "__global__";

/// The transcript is written a moment after the run exits.
const TRANSCRIPT_DELAYS_MS: [u64; 2] = [200, 800];

static PICKS: Mutex<Vec<(String, String)>> = Mutex::new(Vec::new());

/// The account the run `gen_id` starts on, picked in the window that starts
/// it (`default` is the main login). Taken by the run.
#[tauri::command]
pub fn use_ai_account(gen_id: String, account: String) {
    if gen_id.is_empty() || account.is_empty() {
        return;
    }
    let mut picks = PICKS.lock().unwrap_or_else(|e| e.into_inner());
    picks.retain(|(id, _)| id != &gen_id);
    picks.push((gen_id, account));
}

pub(crate) fn take_pick(gen_id: &str) -> Option<String> {
    let mut picks = PICKS.lock().unwrap_or_else(|e| e.into_inner());
    let at = picks.iter().position(|(id, _)| id == gen_id)?;
    Some(picks.remove(at).1)
}

/// What a Claude run's stream said about its limits.
#[derive(Default)]
pub(crate) struct Watch {
    session: Option<String>,
    error: Option<Value>,
    quota: Option<Value>,
}

impl Watch {
    pub(crate) fn see(&mut self, ev: &Value) {
        if self.session.is_none() {
            self.session = ev
                .get("session_id")
                .and_then(Value::as_str)
                .map(str::to_string);
        }
        match ev.get("type").and_then(Value::as_str) {
            Some("rate_limit_event") => {
                if let Some(info) = ev.get("rate_limit_info") {
                    self.quota = Some(info.clone());
                }
            }
            Some("assistant") | Some("result") => {
                let error = ev.get("error").and_then(Value::as_str).unwrap_or("");
                let api = ev.get("api_error").and_then(Value::as_str).unwrap_or("");
                if (!error.is_empty() || !api.is_empty()) && self.error.is_none() {
                    self.error = Some(json!({
                        "isApiErrorMessage": true,
                        "error": error,
                        "apiError": api,
                        "apiErrorParams": ev.get("api_error_params").cloned().unwrap_or(Value::Null),
                    }));
                }
            }
            _ => {}
        }
    }

    /// The error line the stream ended on, in the shape Claude Code writes to
    /// the transcript, with the newest limit reading as its quota block.
    fn line(&self) -> Option<Value> {
        let mut line = self.error.clone()?;
        if let (Some(quota), Some(obj)) = (&self.quota, line.as_object_mut()) {
            obj.insert("quotaLimits".into(), quota.clone());
        }
        Some(line)
    }

    fn rate_limited(&self) -> bool {
        self.error.as_ref().is_some_and(|e| {
            e.get("error").and_then(Value::as_str) == Some("rate_limit")
                || e.get("apiError").and_then(Value::as_str) == Some("usage_limit_reached")
        })
    }
}

/// The stop a finished run ran into, with the account it ran into it on:
/// from its stream, else from its transcript for a Claude Code that doesn't
/// put the limit in its stream. None for a run that didn't stop at a limit,
/// or whose account isn't known.
pub(crate) fn stopped(watch: &Watch, cwd: &str, account: Option<&str>) -> Option<(String, Stop)> {
    if let Some(stop) = watch.line().and_then(|l| hits::classify(&l)) {
        return account.map(|a| (a.to_string(), stop));
    }
    if !watch.rate_limited() {
        return None;
    }
    let session = watch.session.as_deref()?;
    TRANSCRIPT_DELAYS_MS.iter().find_map(|delay| {
        std::thread::sleep(Duration::from_millis(*delay));
        hits::transcript_stop(cwd, session)
    })
}

#[derive(Serialize)]
struct Failure {
    message: String,
    stop: StopView,
}

/// The run's error for a stop: filed against the account, then the stop with
/// the account the pool would pick in its place, after `PREFIX`.
pub(crate) fn error(project: Option<&str>, account: &str, stop: Stop) -> String {
    hits::record(account, &stop);
    stop_error(view(
        project.unwrap_or(GLOBAL_PROJECT),
        account,
        &stop,
        now_secs(),
    ))
}

/// The run's error for `view`, after `PREFIX`.
pub(crate) fn stop_error(view: StopView) -> String {
    let failure = Failure {
        message: sentence(&view, now_secs()),
        stop: view,
    };
    format!(
        "{PREFIX}{}",
        serde_json::to_string(&failure).unwrap_or_default()
    )
}

fn view(project: &str, account: &str, stop: &Stop, now: i64) -> StopView {
    let names = crate::remote_claude::labels();
    let label = |id: &str| stops::label(id, &names);
    let mut view = StopView {
        kind: Kind::Limit,
        account: account.to_string(),
        account_label: label(account),
        window: None,
        model: None,
        resets_at: 0,
        offer: None,
        first_free: None,
        agent: None,
    };
    match stop {
        Stop::Hold => view.kind = Kind::Hold,
        Stop::Model { name, until } => {
            view.kind = Kind::Model;
            view.model = Some(name.clone());
            view.resets_at = *until;
        }
        Stop::Limit { window, until } => {
            view.window = Some(*window);
            view.resets_at = *until;
            let file = crate::claude_pool_store::load();
            if crate::claude_pool::active(&file) {
                let picked = crate::claude_pool::pick_without(project, account, &file);
                (view.offer, view.first_free) = stops::offer_from(picked, now, label);
            }
        }
    }
    view
}

/// The stop as one sentence, for a phone or a toast that only shows text.
fn sentence(v: &StopView, now: i64) -> String {
    let what = stops::headline(v);
    match v.kind {
        Kind::Hold => format!("{what}. Account switching is paused."),
        Kind::Model => format!("{what}. It still works with other models."),
        Kind::Limit => match (&v.offer, &v.first_free) {
            (Some(offer), _) => format!("{what}. {} has room.", offer.label),
            (None, Some(first)) => match stops::span(first.resets_at, now) {
                Some(span) => format!(
                    "{what}. Every account is at a limit; {} resets first, in {span}.",
                    first.label
                ),
                None => format!("{what}. Every account is at a limit."),
            },
            (None, None) => match stops::span(v.resets_at, now) {
                Some(span) => format!("{what}. It resets in {span}."),
                None => format!("{what}."),
            },
        },
    }
}

fn failure_in(err: &str) -> Option<Value> {
    serde_json::from_str(err.strip_prefix(PREFIX)?).ok()
}

/// The stop in a run's error, as the JSON the windows read; None for any
/// other error.
pub(crate) fn stop_in(err: &str) -> Option<Value> {
    failure_in(err)?.get("stop").cloned()
}

/// A run's error as text: a stop's sentence, any other error as it is.
pub(crate) fn readable(err: &str) -> String {
    failure_in(err)
        .and_then(|f| f.get("message").and_then(Value::as_str).map(str::to_string))
        .unwrap_or_else(|| err.to_string())
}

/// How a run that stopped at a limit is tried again without asking, as the
/// settings say: on the account with room, or with another agent once every
/// account is out.
#[derive(Debug, PartialEq)]
pub(crate) enum Retry {
    Account { id: String, label: String },
    Agent(String),
}

pub(crate) fn auto_retry(err: &str) -> Option<Retry> {
    let stop = stop_in(err)?;
    let settings = crate::config::load_settings();
    let str_of = |key: &str| {
        settings
            .get(key)
            .and_then(Value::as_str)
            .unwrap_or("")
            .to_string()
    };
    retry_for(&stop, &str_of("aiOnLimit"), &str_of("aiLimitFallback"))
}

fn retry_for(stop: &Value, on_limit: &str, fallback: &str) -> Option<Retry> {
    if stopped_agent(stop) != "claude" {
        return None;
    }
    let offer = stop.get("offer");
    if let Some(offer) = offer.filter(|_| on_limit == "switch") {
        let id = offer.get("account").and_then(Value::as_str)?.to_string();
        let label = offer
            .get("label")
            .and_then(Value::as_str)
            .unwrap_or(&id)
            .to_string();
        return Some(Retry::Account { id, label });
    }
    let walled = stop.get("kind").and_then(Value::as_str) != Some("model");
    (offer.is_none() && walled && !fallback.is_empty() && fallback != "claude")
        .then(|| Retry::Agent(fallback.to_string()))
}

/// Who wrote a run that was tried again, for the line under its result.
pub(crate) fn retry_note(err: &str, retry: &Retry) -> Value {
    let from = stop_in(err)
        .and_then(|s| {
            s.get("accountLabel")
                .and_then(Value::as_str)
                .map(str::to_string)
        })
        .unwrap_or_else(|| "Main login".into());
    match retry {
        Retry::Account { id, label } => json!({ "from": from, "account": id, "label": label }),
        Retry::Agent(cli) => json!({ "from": from, "agent": cli }),
    }
}

/// The CLI and model a run a phone asked for uses.
#[derive(Clone)]
pub(crate) struct Ai {
    pub cli: String,
    pub model: String,
    pub effort: String,
    pub fast: bool,
}

impl Ai {
    /// The desktop's saved pick.
    pub(crate) fn saved() -> Ai {
        let (cli, model, effort, fast) = crate::remote::git_ai_opts();
        Ai {
            cli,
            model,
            effort,
            fast,
        }
    }

    /// Another agent, on its own default model.
    pub(crate) fn agent(cli: &str) -> Ai {
        Ai {
            cli: cli.to_string(),
            model: String::new(),
            effort: String::new(),
            fast: false,
        }
    }

    /// The saved pick, with the agent or Claude model the phone named in its
    /// place ("Generate with Codex", "Generate with Sonnet").
    fn asked(ask: &Value) -> Ai {
        let saved = Ai::saved();
        let model = field(ask, "model");
        match field(ask, "agent") {
            Some(agent) if agent != saved.cli => Ai {
                model: model.unwrap_or_default(),
                ..Ai::agent(&agent)
            },
            _ => match model {
                Some(model) => Ai { model, ..saved },
                None => saved,
            },
        }
    }
}

fn field(v: &Value, key: &str) -> Option<String> {
    v.get(key)
        .and_then(Value::as_str)
        .filter(|s| !s.is_empty())
        .map(str::to_string)
}

/// A run id whose run starts on `account`.
pub(crate) fn gen_on(account: Option<&str>) -> String {
    let Some(account) = account else {
        return String::new();
    };
    let id = format!("phone-{}", uuid::Uuid::new_v4());
    use_ai_account(id.clone(), account.to_string());
    id
}

/// Runs what a phone asked for once, on the account and agent it named; when
/// it named neither and the run stopped at a limit, once more as the settings
/// say. `run` gets the CLI to use and the account to start on. The second
/// value says who wrote it when it was tried again.
pub(crate) fn run_asked<T>(
    ask: &Value,
    run: impl Fn(&Ai, Option<&str>) -> Result<T, String>,
) -> (Result<T, String>, Option<Value>) {
    let ai = Ai::asked(ask);
    let account = field(ask, "account");
    let out = run(&ai, account.as_deref());
    let named = account.is_some() || field(ask, "agent").is_some() || field(ask, "model").is_some();
    let retry = match &out {
        Err(e) if !named => auto_retry(e).map(|r| (retry_note(e, &r), r)),
        _ => None,
    };
    match retry {
        Some((note, Retry::Account { id, .. })) => (run(&ai, Some(&id)), Some(note)),
        Some((note, Retry::Agent(cli))) => (run(&Ai::agent(&cli), None), Some(note)),
        None => (out, None),
    }
}

/// The agent a stop ran out on: its `agent`, else Claude.
fn stopped_agent(stop: &Value) -> &str {
    stop.get("agent")
        .and_then(Value::as_str)
        .unwrap_or("claude")
}

/// Puts a failed run's error on a phone's reply as text, with the stop as
/// `limit` when it was one, and the other agents this Mac has as `agents`, for
/// the sheet to offer once every account is out (or Claude Code first, when
/// another agent's plan ran out).
pub(crate) fn put_error(reply: &mut Value, err: &str) {
    if let Some(obj) = reply.as_object_mut() {
        obj.insert("error".into(), Value::String(readable(err)));
        if let Some(stop) = stop_in(err) {
            let a = crate::aigen::check_aicl_is();
            let installed = [
                ("claude", a.claude),
                ("codex", a.codex),
                ("gemini", a.gemini),
                ("opencode", a.opencode),
            ];
            obj.insert(
                "agents".into(),
                json!(other_agents(stopped_agent(&stop), &installed)),
            );
            obj.insert("limit".into(), stop);
        }
    }
}

fn other_agents(stopped: &str, installed: &[(&'static str, bool)]) -> Vec<&'static str> {
    installed
        .iter()
        .filter(|(cli, has)| *has && *cli != stopped)
        .map(|(cli, _)| *cli)
        .collect()
}

/// Puts who wrote a run that was tried again on a phone's reply.
pub(crate) fn put_retried(reply: &mut Value, note: Option<Value>) {
    if let (Some(obj), Some(note)) = (reply.as_object_mut(), note) {
        obj.insert("retried".into(), note);
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::claude_pool_pick::Win;

    fn watched(events: &[Value]) -> Watch {
        let mut watch = Watch::default();
        for ev in events {
            watch.see(ev);
        }
        watch
    }

    #[test]
    fn a_stream_that_ran_into_the_five_hour_limit_says_so() {
        let watch = watched(&[
            json!({"type": "system", "subtype": "init", "session_id": "s1"}),
            json!({"type": "rate_limit_event", "rate_limit_info": {"status": "rejected", "resetsAt": 1791507600, "rateLimitType": "five_hour"}}),
            json!({"type": "assistant", "error": "rate_limit", "api_error": "usage_limit_reached",
                   "api_error_params": {"rate_limit_info": {"status": "rejected", "resetsAt": 1791507600, "rateLimitType": "five_hour"}}}),
        ]);
        assert_eq!(
            stopped(&watch, "/nowhere", Some("work")),
            Some((
                "work".into(),
                Stop::Limit {
                    window: Win::FiveHour,
                    until: 1791507600
                }
            ))
        );
    }

    #[test]
    fn an_older_stream_reads_the_limit_from_its_rate_limit_event() {
        let watch = watched(&[
            json!({"type": "rate_limit_event", "rate_limit_info": {"status": "rejected", "resetsAt": 5, "rateLimitType": "seven_day"}}),
            json!({"type": "assistant", "error": "rate_limit"}),
        ]);
        assert_eq!(
            stopped(&watch, "/nowhere", Some("default")),
            Some((
                "default".into(),
                Stop::Limit {
                    window: Win::Weekly,
                    until: 5
                }
            ))
        );
    }

    #[test]
    fn a_warning_or_a_normal_run_is_no_stop() {
        let warned = watched(&[
            json!({"type": "rate_limit_event", "rate_limit_info": {"status": "allowed_warning", "resetsAt": 5, "rateLimitType": "five_hour"}}),
            json!({"type": "result", "result": "feat: x"}),
        ]);
        assert_eq!(stopped(&warned, "/nowhere", Some("default")), None);
        let busy = watched(&[json!({"type": "assistant", "error": "server_error"})]);
        assert_eq!(stopped(&busy, "/nowhere", Some("default")), None);
    }

    #[test]
    fn a_hold_needs_no_quota() {
        let watch = watched(&[
            json!({"type": "assistant", "error": "unknown", "api_error": "account_on_hold"}),
        ]);
        assert_eq!(
            stopped(&watch, "/nowhere", Some("default")),
            Some(("default".into(), Stop::Hold))
        );
    }

    #[test]
    fn an_unknown_account_leaves_the_error_as_it_is() {
        let watch = watched(&[
            json!({"type": "assistant", "error": "unknown", "api_error": "account_on_hold"}),
        ]);
        assert_eq!(stopped(&watch, "/nowhere", None), None);
    }

    #[test]
    fn picks_are_taken_once() {
        use_ai_account("g-1".into(), "work".into());
        use_ai_account("g-1".into(), "personal".into());
        assert_eq!(take_pick("g-1").as_deref(), Some("personal"));
        assert_eq!(take_pick("g-1"), None);
        use_ai_account(String::new(), "work".into());
        assert_eq!(take_pick(""), None);
    }

    #[test]
    fn an_error_reads_back_as_its_sentence_and_stop() {
        let err = format!(
            "{PREFIX}{}",
            json!({"message": "Main login hit its 5-hour limit. Work has room.", "stop": {"kind": "limit", "offer": {"account": "work", "label": "Work"}}})
        );
        assert_eq!(
            readable(&err),
            "Main login hit its 5-hour limit. Work has room."
        );
        assert_eq!(stop_in(&err).unwrap()["offer"]["account"], "work");
        assert_eq!(readable("claude failed"), "claude failed");
        assert_eq!(stop_in("claude failed"), None);
    }

    #[test]
    fn the_settings_decide_the_retry() {
        let offered = json!({"kind": "limit", "accountLabel": "Main login", "offer": {"account": "work", "label": "Work"}});
        let out = json!({"kind": "limit", "accountLabel": "Main login", "firstFree": {"account": "work", "label": "Work", "resetsAt": 5}});
        let model = json!({"kind": "model", "model": "Opus"});
        assert_eq!(
            retry_for(&offered, "switch", ""),
            Some(Retry::Account {
                id: "work".into(),
                label: "Work".into()
            })
        );
        assert_eq!(retry_for(&offered, "ask", "codex"), None);
        assert_eq!(
            retry_for(&out, "switch", "codex"),
            Some(Retry::Agent("codex".into()))
        );
        assert_eq!(retry_for(&out, "switch", ""), None);
        assert_eq!(retry_for(&model, "switch", "codex"), None);
        let codex = json!({"kind": "limit", "accountLabel": "Codex", "agent": "codex"});
        assert_eq!(retry_for(&codex, "switch", "gemini"), None);
        assert_eq!(retry_for(&codex, "switch", "codex"), None);
    }

    #[test]
    fn another_agents_stop_offers_claude_first_and_never_itself() {
        let all = [
            ("claude", true),
            ("codex", true),
            ("gemini", false),
            ("opencode", true),
        ];
        assert_eq!(other_agents("codex", &all), ["claude", "opencode"]);
        assert_eq!(other_agents("claude", &all), ["codex", "opencode"]);
    }
}
