//! A plan a phone approved, checked again against what this machine has
//! before its window runs it.
use super::{
    TalkAgent, TalkContext, TalkKind, TalkPlan, TalkProject, TalkRepeat, TalkStep, TalkVerb,
    TalkWhen,
};
use serde_json::Value;

/// A time just passed while the plan sat on screen still runs.
const LATE_GRACE_MS: i64 = 60_000;
/// The most plans one sentence makes.
pub(super) const PARTS_MAX: usize = 4;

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

/// A new agent's model and level, when it names either, are ones its CLI offers.
fn check_model(plan: &TalkPlan, agents: &[TalkAgent]) -> Result<(), String> {
    if plan.model.is_empty() && plan.effort.is_empty() {
        return Ok(());
    }
    if plan.kind != TalkKind::Agent {
        return Err("Only a new agent takes a model or an effort level.".into());
    }
    let Some(agent) = agents.iter().find(|a| a.id == plan.agent) else {
        return Ok(());
    };
    if agent.models.is_empty() {
        return Err(format!("{} has no models to pick from.", agent.label));
    }
    let model = agent
        .models
        .iter()
        .find(|m| m.value == plan.model)
        .ok_or_else(|| format!("{} doesn't offer that model.", agent.label))?;
    if !plan.effort.is_empty() && !model.efforts.iter().any(|e| e.value == plan.effort) {
        return Err("That model doesn't take that effort level.".into());
    }
    Ok(())
}

fn check_day(plan: &TalkPlan) -> Result<(), String> {
    if plan.next_on.is_empty() {
        return Ok(());
    }
    if plan.kind != TalkKind::Todo {
        return Err("Only a to-do waits for a day.".into());
    }
    chrono::NaiveDate::parse_from_str(&plan.next_on, "%Y-%m-%d")
        .map(|_| ())
        .map_err(|_| format!("\"{}\" isn't a day.", plan.next_on))
}

fn check_one(plan: &TalkPlan, ctx: &TalkContext, now_ms: i64) -> Result<(), String> {
    check_when(plan, now_ms)?;
    check_model(plan, &ctx.agents)?;
    check_day(plan)?;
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
            return Ok(());
        }
        TalkKind::Todo => {
            if !plan.project.is_empty() && !ctx.projects.iter().any(|p| p.name == plan.project) {
                return Err("That to-do names a project that isn't listed.".into());
            }
            if plan.label.trim().is_empty() && plan.prompt.trim().is_empty() {
                return Err("The to-do has nothing in it.".into());
            }
            return Ok(());
        }
        TalkKind::Parts => return Err("A part can't hold parts of its own.".into()),
    }
    if plan.prompt.trim().is_empty() {
        return Err("The plan has no prompt to send.".into());
    }
    Ok(())
}

/// A plan a phone approved, checked again before the window runs it.
pub(crate) fn checked(v: &Value, ctx: &TalkContext, now_ms: i64) -> Result<TalkPlan, String> {
    let plan: TalkPlan =
        serde_json::from_value(v.clone()).map_err(|_| "That plan can't be read.".to_string())?;
    if plan.kind != TalkKind::Parts {
        check_one(&plan, ctx, now_ms)?;
        return Ok(plan);
    }
    if plan.parts.len() < 2 || plan.parts.len() > PARTS_MAX {
        return Err(format!(
            "A plan of several holds two to {PARTS_MAX} parts."
        ));
    }
    for part in &plan.parts {
        check_one(part, ctx, now_ms)?;
    }
    Ok(plan)
}
