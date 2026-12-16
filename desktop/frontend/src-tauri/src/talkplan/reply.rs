//! The AI CLI's answer read into a plan, or into a question to answer. Pure,
//! so it is tested without a CLI.
use super::check::PARTS_MAX;
use super::steps::steps_plan;
use super::{
    failed, TalkAgent, TalkContext, TalkKind, TalkPlace, TalkPlan, TalkProject, TalkRepeat,
    TalkTab, TalkWhen,
};
use chrono::{NaiveDateTime, TimeZone};
use serde_json::{json, Value};

const LABEL_MAX: usize = 40;

pub(super) fn text_of(v: &Value, key: &str) -> String {
    v.get(key)
        .and_then(Value::as_str)
        .map(|s| s.split_whitespace().collect::<Vec<_>>().join(" "))
        .unwrap_or_default()
}

/// What the sentence asks an agent to do, trimmed but with its lines kept.
fn prompt_of(v: &Value) -> &str {
    v.get("prompt")
        .and_then(Value::as_str)
        .map(str::trim)
        .unwrap_or_default()
}

pub(super) fn match_project(said: &str, projects: &[TalkProject]) -> Option<String> {
    if said.is_empty() {
        return None;
    }
    let exact = projects.iter().find(|p| p.name == said);
    let loose = || {
        let lower = said.to_lowercase();
        let mut hits = projects
            .iter()
            .filter(|p| p.name.to_lowercase() == lower || p.label.to_lowercase() == lower);
        let first = hits.next()?;
        hits.next().is_none().then_some(first)
    };
    exact.or_else(loose).map(|p| p.name.clone())
}

pub(super) fn match_tab<'a>(said: &str, tabs: &'a [TalkTab]) -> Option<&'a TalkTab> {
    if said.is_empty() {
        return None;
    }
    let lower = said.to_lowercase();
    tabs.iter().find(|t| t.key == said).or_else(|| {
        let mut hits = tabs.iter().filter(|t| t.label.to_lowercase() == lower);
        let first = hits.next()?;
        hits.next().is_none().then_some(first)
    })
}

fn local_ms(t: NaiveDateTime) -> Option<i64> {
    chrono::Local
        .from_local_datetime(&t)
        .earliest()
        .map(|d| d.timestamp_millis())
}

/// When the plan runs. A time already gone today means the same time tomorrow.
fn timing(
    v: &Value,
    kind: TalkKind,
    now: NaiveDateTime,
) -> Result<(TalkWhen, i64, TalkRepeat), String> {
    let when = match text_of(v, "when").as_str() {
        "done" if kind == TalkKind::Send => TalkWhen::Done,
        "at" => TalkWhen::At,
        _ => return Ok((TalkWhen::Now, 0, TalkRepeat::Once)),
    };
    if when == TalkWhen::Done {
        return Ok((when, 0, TalkRepeat::Once));
    }
    let said = text_of(v, "at");
    let mut at = NaiveDateTime::parse_from_str(&said, "%Y-%m-%d %H:%M")
        .map_err(|_| "I didn't catch the time. Say it again with a time.".to_string())?;
    if at <= now {
        at += chrono::Duration::days(1);
    }
    if at <= now {
        return Err("That time has already passed.".into());
    }
    let repeat = match (kind, text_of(v, "repeat").as_str()) {
        (TalkKind::Agent, "daily") => TalkRepeat::Daily,
        (TalkKind::Agent, "weekdays") => TalkRepeat::Weekdays,
        (TalkKind::Agent, "weekly") => TalkRepeat::Weekly,
        _ => TalkRepeat::Once,
    };
    let at = local_ms(at).ok_or_else(|| "That time doesn't exist here.".to_string())?;
    Ok((when, at, repeat))
}

/// Where an agent plan runs, as a plan or a phone names it.
pub(crate) fn place_of(word: &str) -> TalkPlace {
    match word {
        "copy" | "duplicate" => TalkPlace::Copy,
        "worktree" => TalkPlace::Worktree,
        _ => TalkPlace::Here,
    }
}

/// The model and level a sentence named, among those `agent` offers; "" for
/// either it didn't name or the agent doesn't have.
fn model_of(v: &Value, agent: Option<&TalkAgent>) -> (String, String) {
    let Some(agent) = agent else {
        return (String::new(), String::new());
    };
    let said_model = text_of(v, "model").to_lowercase();
    let said_effort = text_of(v, "effort").to_lowercase();
    let same = |value: &str, label: &str, said: &str| {
        !said.is_empty() && (value.to_lowercase() == said || label.to_lowercase() == said)
    };
    let model = agent
        .models
        .iter()
        .find(|m| same(&m.value, &m.label, &said_model))
        .or_else(|| agent.models.iter().find(|m| m.value.is_empty()));
    let Some(model) = model else {
        return (String::new(), String::new());
    };
    let effort = model
        .efforts
        .iter()
        .find(|e| same(&e.value, &e.label, &said_effort))
        .map(|e| e.value.clone())
        .unwrap_or_default();
    (model.value.clone(), effort)
}

fn agent_plan(v: &Value, ctx: &TalkContext) -> Result<(TalkPlan, Vec<String>), String> {
    let saved = ctx
        .todos
        .iter()
        .find(|t| !t.id.is_empty() && t.id == text_of(v, "todo"));
    let prompt = saved.map_or(prompt_of(v), |t| t.text.as_str()).to_string();
    if prompt.is_empty() {
        return Err("I didn't catch what the agent should do. Say the task too.".into());
    }
    let said_project = match saved {
        Some(t) if !t.project.is_empty() => t.project.clone(),
        _ => text_of(v, "project"),
    };
    let project = match_project(&said_project, &ctx.projects).unwrap_or_default();
    let mut candidates: Vec<String> = Vec::new();
    if project.is_empty() {
        for said in v["candidates"].as_array().into_iter().flatten() {
            let name = said.as_str().and_then(|s| match_project(s, &ctx.projects));
            if let Some(name) = name.filter(|n| !candidates.contains(n)) {
                candidates.push(name);
            }
        }
    }
    let place = place_of(&text_of(v, "where"));
    let said_agent = text_of(v, "agent").to_lowercase();
    let picked = ctx
        .agents
        .iter()
        .find(|a| a.id.to_lowercase() == said_agent)
        .or(ctx.agents.first());
    let agent = picked
        .map(|a| a.id.clone())
        .unwrap_or_else(|| "claude".into());
    let (model, effort) = if ctx.can.model {
        model_of(v, picked)
    } else {
        (String::new(), String::new())
    };
    let label = if place == TalkPlace::Here {
        String::new()
    } else {
        text_of(v, "label")
            .chars()
            .take(LABEL_MAX)
            .collect::<String>()
            .trim()
            .to_string()
    };
    let todo = saved.map(|t| t.id.clone()).unwrap_or_default();
    let plan = TalkPlan {
        project,
        place,
        agent,
        prompt,
        label,
        todo,
        model,
        effort,
        ..TalkPlan::default()
    };
    Ok((plan, candidates))
}

const TITLE_MAX: usize = 80;

/// The day a to-do should come up, when the sentence says a later one.
fn day_of(v: &Value, now: NaiveDateTime) -> String {
    chrono::NaiveDate::parse_from_str(&text_of(v, "day"), "%Y-%m-%d")
        .ok()
        .filter(|day| *day > now.date())
        .map(|day| day.format("%Y-%m-%d").to_string())
        .unwrap_or_default()
}

fn todo_plan(v: &Value, ctx: &TalkContext, now: NaiveDateTime) -> Result<TalkPlan, String> {
    let title: String = text_of(v, "title")
        .chars()
        .take(TITLE_MAX)
        .collect::<String>()
        .trim()
        .to_string();
    let prompt = prompt_of(v).to_string();
    if title.is_empty() && prompt.is_empty() {
        return Err("I didn't catch the to-do. Say what you want done.".into());
    }
    let project = match_project(&text_of(v, "project"), &ctx.projects).unwrap_or_default();
    let label = if title.is_empty() {
        prompt.lines().next().unwrap_or_default().to_string()
    } else {
        title
    };
    let next_on = if ctx.can.day {
        day_of(v, now)
    } else {
        String::new()
    };
    Ok(TalkPlan {
        kind: TalkKind::Todo,
        project,
        label,
        prompt,
        next_on,
        ..TalkPlan::default()
    })
}

fn send_plan(v: &Value, ctx: &TalkContext) -> Result<TalkPlan, String> {
    let tab = match_tab(&text_of(v, "tab"), &ctx.tabs).ok_or_else(|| {
        "I couldn't tell which open agent you meant. Say its project or its tab's name.".to_string()
    })?;
    let prompt = prompt_of(v).to_string();
    if prompt.is_empty() {
        return Err("I didn't catch what to tell the agent.".into());
    }
    Ok(TalkPlan {
        kind: TalkKind::Send,
        project: tab.project.clone(),
        agent: tab.agent.clone(),
        prompt,
        tab: tab.key.clone(),
        ..TalkPlan::default()
    })
}

const UPDATE_LINK: &str = "Update lpm Link to do that from your phone.";

/// One plan of the answer, with the projects it could mean while it names
/// none; Err is the failure to reply with.
fn read_one(
    v: &Value,
    ctx: &TalkContext,
    now: NaiveDateTime,
) -> Result<(TalkPlan, Vec<String>), Value> {
    let kind = match text_of(v, "kind").as_str() {
        "send" if ctx.can.send => TalkKind::Send,
        "steps" if ctx.can.steps => TalkKind::Steps,
        "todo" if ctx.can.todo => TalkKind::Todo,
        "send" | "steps" | "todo" => return Err(failed(UPDATE_LINK, true)),
        _ => TalkKind::Agent,
    };
    let made = match kind {
        TalkKind::Send => send_plan(v, ctx).map(|p| (p, Vec::new())),
        TalkKind::Steps => steps_plan(v, &ctx.projects).map(|p| (p, Vec::new())),
        TalkKind::Todo => todo_plan(v, ctx, now).map(|p| (p, Vec::new())),
        _ => agent_plan(v, ctx),
    };
    let (mut plan, candidates) = made.map_err(|error| failed(error, false))?;
    if ctx.can.when && matches!(kind, TalkKind::Agent | TalkKind::Send) {
        let (when, at, repeat) = timing(v, kind, now).map_err(|error| failed(error, false))?;
        plan.when = when;
        plan.at = at;
        plan.repeat = repeat;
    }
    Ok((plan, candidates))
}

/// Several plans from one sentence, each read as a plan of its own.
fn read_parts(
    v: &Value,
    ctx: &TalkContext,
    now: NaiveDateTime,
) -> Result<(TalkPlan, Vec<String>), Value> {
    let said: Vec<&Value> = v["parts"].as_array().into_iter().flatten().collect();
    if said.len() > PARTS_MAX {
        return Err(failed(
            format!("That's more than I can do at once. Say up to {PARTS_MAX} things."),
            true,
        ));
    }
    if said
        .iter()
        .any(|p| matches!(text_of(p, "kind").as_str(), "parts" | "question"))
    {
        return Err(failed("Ask that on its own.", true));
    }
    let mut parts = Vec::new();
    for part in &said {
        let (mut plan, candidates) = read_one(part, ctx, now)?;
        plan.candidates = candidates;
        parts.push(plan);
    }
    match parts.len() {
        0 => Err(failed("I didn't catch what to do.", false)),
        1 => {
            let mut plan = parts.remove(0);
            let candidates = std::mem::take(&mut plan.candidates);
            Ok((plan, candidates))
        }
        _ => Ok((
            TalkPlan {
                kind: TalkKind::Parts,
                parts,
                ..TalkPlan::default()
            },
            Vec::new(),
        )),
    }
}

/// The CLI's reply as a plan, a question to answer (`question`, which the
/// planner answers from what's going on), or why there is neither.
pub(crate) fn read_reply(raw: &str, ctx: &TalkContext, now: NaiveDateTime) -> Value {
    let answer =
        crate::aigen_split::json_object(raw).and_then(|s| serde_json::from_str::<Value>(s).ok());
    let Some(v) = answer else {
        return failed("The AI CLI didn't answer with a plan. Try again.", false);
    };
    let unsupported = text_of(&v, "unsupported");
    if !unsupported.is_empty() {
        return failed(unsupported, true);
    }
    let read = match text_of(&v, "kind").as_str() {
        "question" if ctx.can.answer => return super::answer::question(&v, ctx),
        "parts" if ctx.can.parts => read_parts(&v, ctx, now),
        "question" | "parts" => return failed(UPDATE_LINK, true),
        _ => read_one(&v, ctx, now),
    };
    let (plan, candidates) = match read {
        Ok(read) => read,
        Err(failure) => return failure,
    };
    let mut reply = json!({ "ok": true, "plan": plan, "candidates": candidates });
    if ctx.can.send {
        reply["tabs"] = json!(ctx.tabs);
    }
    reply
}
