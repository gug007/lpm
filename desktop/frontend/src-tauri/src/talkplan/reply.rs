//! The AI CLI's answer read into a plan, and a plan a phone approved checked
//! again before it runs. Both are pure, so they are tested without a CLI.
use super::{
    failed, TalkContext, TalkKind, TalkPlace, TalkPlan, TalkProject, TalkRepeat, TalkStep, TalkTab,
    TalkVerb, TalkWhen,
};
use chrono::{NaiveDateTime, TimeZone};
use serde_json::{json, Value};

const LABEL_MAX: usize = 40;
/// A time just passed while the plan sat on screen still runs.
const LATE_GRACE_MS: i64 = 60_000;

fn text_of(v: &Value, key: &str) -> String {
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

fn match_project(said: &str, projects: &[TalkProject]) -> Option<String> {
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

fn match_tab<'a>(said: &str, tabs: &'a [TalkTab]) -> Option<&'a TalkTab> {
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
    let agent = ctx
        .agents
        .iter()
        .find(|a| a.id.to_lowercase() == said_agent)
        .or(ctx.agents.first())
        .map(|a| a.id.clone())
        .unwrap_or_else(|| "claude".into());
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
        ..TalkPlan::default()
    };
    Ok((plan, candidates))
}

const TITLE_MAX: usize = 80;

fn todo_plan(v: &Value, ctx: &TalkContext) -> Result<TalkPlan, String> {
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
    Ok(TalkPlan {
        kind: TalkKind::Todo,
        project,
        label,
        prompt,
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

fn match_name(said: &str, names: &[String]) -> Option<String> {
    let lower = said.to_lowercase();
    names.iter().find(|n| n.to_lowercase() == lower).cloned()
}

fn read_step(s: &Value, projects: &[TalkProject]) -> Result<TalkStep, String> {
    let verb = match text_of(s, "do").as_str() {
        "start" => TalkVerb::Start,
        "stop" => TalkVerb::Stop,
        "restart" => TalkVerb::Restart,
        "action" | "run" => TalkVerb::Action,
        _ => return Err("I didn't catch what to start, stop or run.".into()),
    };
    let said = text_of(s, "project");
    let name = match_project(&said, projects)
        .ok_or_else(|| format!("I couldn't tell which project “{said}” is."))?;
    let project = projects
        .iter()
        .find(|p| p.name == name)
        .expect("matched above");
    let shown = if project.label.is_empty() {
        crate::config::project_display_name(&project.name)
    } else {
        project.label.clone()
    };
    if verb == TalkVerb::Action {
        let said = text_of(s, "action");
        let lower = said.to_lowercase();
        let action = project
            .actions
            .iter()
            .find(|a| a.name.to_lowercase() == lower || a.label.to_lowercase() == lower)
            .ok_or_else(|| format!("{shown} has no action called “{said}”."))?;
        let label = if action.label.is_empty() {
            action.name.clone()
        } else {
            action.label.clone()
        };
        return Ok(TalkStep {
            verb,
            project: name,
            services: Vec::new(),
            action: action.name.clone(),
            label,
        });
    }
    let mut services = Vec::new();
    for said in s["services"]
        .as_array()
        .into_iter()
        .flatten()
        .filter_map(Value::as_str)
    {
        let service = match_name(said, &project.services)
            .ok_or_else(|| format!("{shown} has no service called “{said}”."))?;
        if !services.contains(&service) {
            services.push(service);
        }
    }
    if project.services.is_empty() {
        return Err(format!("{shown} has no services to {}.", verb_word(verb)));
    }
    Ok(TalkStep {
        verb,
        project: name,
        services,
        action: String::new(),
        label: String::new(),
    })
}

fn verb_word(verb: TalkVerb) -> &'static str {
    match verb {
        TalkVerb::Start => "start",
        TalkVerb::Stop => "stop",
        TalkVerb::Restart => "restart",
        TalkVerb::Action => "run",
    }
}

fn steps_plan(v: &Value, projects: &[TalkProject]) -> Result<TalkPlan, String> {
    let steps = v["steps"]
        .as_array()
        .into_iter()
        .flatten()
        .map(|s| read_step(s, projects))
        .collect::<Result<Vec<_>, _>>()?;
    if steps.is_empty() {
        return Err("I didn't catch what to start, stop or run.".into());
    }
    Ok(TalkPlan {
        kind: TalkKind::Steps,
        steps,
        ..TalkPlan::default()
    })
}

/// The CLI's reply as a plan, or why there is none.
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
    let kind = match text_of(&v, "kind").as_str() {
        "send" if ctx.can.send => TalkKind::Send,
        "steps" if ctx.can.steps => TalkKind::Steps,
        "todo" if ctx.can.todo => TalkKind::Todo,
        "send" | "steps" | "todo" => {
            return failed("Update lpm Link to do that from your phone.", true)
        }
        _ => TalkKind::Agent,
    };
    let made = match kind {
        TalkKind::Agent => agent_plan(&v, ctx),
        TalkKind::Send => send_plan(&v, ctx).map(|p| (p, Vec::new())),
        TalkKind::Steps => steps_plan(&v, &ctx.projects).map(|p| (p, Vec::new())),
        TalkKind::Todo => todo_plan(&v, ctx).map(|p| (p, Vec::new())),
    };
    let (mut plan, candidates) = match made {
        Ok(made) => made,
        Err(error) => return failed(error, false),
    };
    if ctx.can.when && matches!(kind, TalkKind::Agent | TalkKind::Send) {
        match timing(&v, kind, now) {
            Ok((when, at, repeat)) => {
                plan.when = when;
                plan.at = at;
                plan.repeat = repeat;
            }
            Err(error) => return failed(error, false),
        }
    }
    let mut reply = json!({ "ok": true, "plan": plan, "candidates": candidates });
    if ctx.can.send {
        reply["tabs"] = json!(ctx.tabs);
    }
    reply
}

fn check_when(plan: &TalkPlan, now_ms: i64) -> Result<(), String> {
    match plan.when {
        TalkWhen::Done if plan.kind != TalkKind::Send => {
            Err("Only a message to an open agent waits for its turn.".into())
        }
        TalkWhen::At if plan.kind == TalkKind::Todo => {
            Err("A to-do waits until you run it.".into())
        }
        TalkWhen::At if plan.at <= 0 => Err("Pick a time for the plan first.".into()),
        TalkWhen::At if plan.repeat == TalkRepeat::Once && plan.at < now_ms - LATE_GRACE_MS => {
            Err("That time has already passed. Pick another.".into())
        }
        _ if plan.repeat != TalkRepeat::Once
            && (plan.kind != TalkKind::Agent || plan.when != TalkWhen::At) =>
        {
            Err("Only a new agent's task repeats.".into())
        }
        _ => Ok(()),
    }
}

fn check_step(step: &TalkStep, projects: &[TalkProject]) -> Result<(), String> {
    let project = projects
        .iter()
        .find(|p| p.name == step.project)
        .ok_or_else(|| "A step names a project that isn't listed.".to_string())?;
    if step.verb == TalkVerb::Action {
        return match project.actions.iter().any(|a| a.name == step.action) {
            true => Ok(()),
            false => Err(format!(
                "{} has no action called “{}”.",
                step.project, step.action
            )),
        };
    }
    match step.services.iter().find(|s| !project.services.contains(s)) {
        Some(missing) => Err(format!(
            "{} has no service called “{missing}”.",
            step.project
        )),
        None => Ok(()),
    }
}

/// A plan a phone approved, checked again before the window runs it.
pub(crate) fn checked(v: &Value, ctx: &TalkContext, now_ms: i64) -> Result<TalkPlan, String> {
    let plan: TalkPlan =
        serde_json::from_value(v.clone()).map_err(|_| "That plan can't be read.".to_string())?;
    check_when(&plan, now_ms)?;
    match plan.kind {
        TalkKind::Agent => {
            if !ctx.projects.iter().any(|p| p.name == plan.project) {
                return Err("Pick a project for the plan first.".into());
            }
            if !ctx.agents.is_empty() && !ctx.agents.iter().any(|a| a.id == plan.agent) {
                return Err(format!(
                    "This {} doesn't offer that agent.",
                    crate::sys::MACHINE
                ));
            }
        }
        TalkKind::Send => {
            if !ctx.tabs.iter().any(|t| t.key == plan.tab) {
                return Err("That agent's tab isn't open anymore.".into());
            }
        }
        TalkKind::Steps => {
            if plan.steps.is_empty() {
                return Err("The plan has no steps to run.".into());
            }
            for step in &plan.steps {
                check_step(step, &ctx.projects)?;
            }
            return Ok(plan);
        }
        TalkKind::Todo => {
            if !plan.project.is_empty() && !ctx.projects.iter().any(|p| p.name == plan.project) {
                return Err("That to-do names a project that isn't listed.".into());
            }
            if plan.label.trim().is_empty() && plan.prompt.trim().is_empty() {
                return Err("The to-do has nothing in it.".into());
            }
            return Ok(plan);
        }
    }
    if plan.prompt.trim().is_empty() {
        return Err("The plan has no prompt to send.".into());
    }
    Ok(plan)
}
