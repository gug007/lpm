//! A "steps" plan read from the AI CLI's answer: services started, stopped or
//! restarted and actions run, each matched to what its project has.
use super::reply::{match_project, text_of};
use super::{TalkKind, TalkPlan, TalkProject, TalkStep, TalkVerb};
use serde_json::Value;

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
            cmd: action.cmd.clone(),
            page: action.page,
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
        cmd: String::new(),
        page: false,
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

pub(super) fn steps_plan(v: &Value, projects: &[TalkProject]) -> Result<TalkPlan, String> {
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
