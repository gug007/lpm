//! The words that ask the AI CLI to sort a sentence: what each kind of plan
//! holds, and everything on this machine a sentence may name.
use super::{TalkAgent, TalkContext, TalkProject};

fn project_line(p: &TalkProject) -> String {
    let mut line = format!("- {}", p.name);
    if !p.label.is_empty() && p.label != p.name {
        line.push_str(&format!(" (shown as \"{}\")", p.label));
    }
    if !p.parent.is_empty() {
        line.push_str(&format!(" (a copy of {})", p.parent));
    }
    if !p.services.is_empty() {
        line.push_str(&format!(". Services: {}", p.services.join(", ")));
    }
    if !p.actions.is_empty() {
        let actions: Vec<String> = p
            .actions
            .iter()
            .map(|a| {
                if a.label.is_empty() || a.label == a.name {
                    a.name.clone()
                } else {
                    format!("{} (\"{}\")", a.name, a.label)
                }
            })
            .collect();
        line.push_str(&format!(". Actions: {}", actions.join(", ")));
    }
    line
}

fn named(value: &str, label: &str) -> String {
    if label.is_empty() || label == value {
        value.to_string()
    } else {
        format!("{value} ({label})")
    }
}

fn agent_line(i: usize, a: &TalkAgent, models: bool) -> String {
    let default = if i == 0 { ", the default" } else { "" };
    let mut line = format!("- {} ({}{default})", a.id, a.label);
    if !models {
        return line;
    }
    let picks: Vec<String> = a
        .models
        .iter()
        .filter(|m| !m.value.is_empty())
        .map(|m| named(&m.value, &m.label))
        .collect();
    if !picks.is_empty() {
        line.push_str(&format!(". Models: {}", picks.join(", ")));
    }
    let mut levels: Vec<String> = Vec::new();
    for e in a
        .models
        .iter()
        .flat_map(|m| &m.efforts)
        .filter(|e| !e.value.is_empty())
    {
        let level = named(&e.value, &e.label);
        if !levels.contains(&level) {
            levels.push(level);
        }
    }
    if !levels.is_empty() {
        line.push_str(&format!(". Effort levels: {}", levels.join(", ")));
    }
    line
}

fn listed(lines: Vec<String>) -> String {
    if lines.is_empty() {
        "(none)".to_string()
    } else {
        lines.join("\n")
    }
}

fn on_screen(ctx: &TalkContext) -> String {
    let mut seen: Vec<String> = Vec::new();
    if let Some(p) = ctx.projects.iter().find(|p| p.name == ctx.focus.project) {
        seen.push(format!(
            "the project {}. \"Here\", \"this project\" and \"it\" mean it.",
            p.name
        ));
    }
    if let Some(t) = ctx.tabs.iter().find(|t| t.key == ctx.focus.tab) {
        seen.push(format!(
            "the agent tab key \"{}\" (\"{}\" in {}). \"This agent\", \"this tab\" and \"it\" (for a message) mean it.",
            t.key, t.label, t.project
        ));
    }
    match seen.is_empty() {
        true => String::new(),
        false => format!("\n\nOn screen now: {}", seen.join(" And ")),
    }
}

fn changing(ctx: &TalkContext) -> String {
    let Some(plan) = &ctx.current else {
        return String::new();
    };
    let more = if ctx.can.parts {
        r#" When it asks for something more as well, reply with "parts": the plan above, then the new one."#
    } else {
        ""
    };
    format!(
        "\n\nThe request changes this plan, made from an earlier request:\n{}\nReply with the whole plan as changed, in the same fields, keeping everything the request doesn't change.{more}",
        super::current::as_answer(plan)
    )
}

pub(super) fn instruction(ctx: &TalkContext, now: chrono::NaiveDateTime) -> String {
    let can = ctx.can;
    let project_lines: Vec<String> = ctx.projects.iter().map(project_line).collect();
    let agent_lines: Vec<String> = ctx
        .agents
        .iter()
        .enumerate()
        .map(|(i, a)| agent_line(i, a, can.model))
        .collect();
    let mut kinds = vec![r#"- "agent": start a new agent with a task in a project."#.to_string()];
    let mut cannot = vec!["deleting", "settings"];
    if can.send {
        kinds.push(r#"- "send": give a task or a message to an agent already open in a tab, when the request points at one ("tell the saas-app agent", "the agent fixing checkout")."#.into());
    } else {
        cannot.push("talking to an agent already open");
    }
    if can.steps {
        kinds.push(r#"- "steps": start, stop or restart a project's services, or run one of its actions, in the order asked."#.into());
    } else {
        cannot.push("starting or stopping services or running actions");
    }
    if !can.when {
        cannot.push("doing it later or on a schedule");
    }
    if can.todo {
        let day = if can.day {
            r#" Asking to be reminded on a day ("remind me Monday to bump the SDK") is a to-do with that "day", not an agent at a time."#
        } else {
            ""
        };
        kinds.push(format!(r#"- "todo": save a to-do for later, when the request asks to add a to-do, note something down or remember it for later ("add a to-do for saas-app: retry the webhook").{day}"#));
    } else {
        cannot.push("saving to-dos");
    }
    if can.parts {
        kinds.push(r#"- "parts": two to four of the kinds above, in the order asked, only when the request asks for several different things ("restart the api, then have Claude fix the flaky test", "stop the worker and tell the checkout agent to retry"). Never for one thing."#.into());
    } else {
        cannot.push("several things at once");
    }
    if can.answer {
        kinds.push(r#"- "question": the request asks what is going on and asks for nothing to be done ("what's running?", "is the checkout agent done?", "what's on my to-do list?")."#.into());
    } else {
        cannot.push("questions about what is going on");
    }
    let model_fields = if can.model {
        r#"
- "model": the value of one of that agent's models when the request names one ("on Opus", "with GPT-6 Sol"), otherwise "".
- "effort": one of that agent's effort levels when the request names one ("on high", "max effort"), otherwise ""."#
    } else {
        ""
    };
    let mut fields = vec![format!(
        r#"Fields for "agent":
- "project": the exact name of one project from the list, or null when none fits or more than one fits equally.
- "candidates": the project names that could be meant when "project" is null; otherwise [].
- "where": "copy" when the request asks for a duplicate or a separate copy of the project, "worktree" when it asks for a git worktree, otherwise "here".
- "agent": the id of one agent from the list; the default when none is named.{model_fields}
- "prompt": the task for the agent, in the speaker's words, without the parts that say which project, copy, agent, model or when. Do not solve, expand or look anything up.
- "label": for "copy" and "worktree", two or three plain words that name the task; otherwise ""."#
    )];
    if can.todo {
        fields[0].push_str(
            r#"
- "todo": the id of one saved to-do from the list when the request asks to run or start a saved to-do ("run the Stripe one with Codex"; "run the next one" is the first listed), otherwise null. With a to-do, "prompt" may be "" and "project" null: the to-do says both."#,
        );
        let day = if can.day {
            r#"
- "day": the date "YYYY-MM-DD" when the request says a later day it should come up on ("Monday", "next week" is next Monday), otherwise ""."#
        } else {
            ""
        };
        fields.push(format!(
            r#"Fields for "todo":
- "project": the exact name of one project from the list, or null when the request names none (it waits in the Inbox).
- "title": five to eight plain words that name the task, like a short commit message.
- "prompt": the task in the speaker's words, without the parts that say it's a to-do, which project or which day.{day}"#
        ));
    }
    if can.send {
        fields.push(
            r#"Fields for "send":
- "tab": the key of one tab from the list of open agent tabs.
- "prompt": the message for that agent, in the speaker's words, without the part that points at the tab or says when."#
                .into(),
        );
    }
    if can.steps {
        fields.push(
            r#"Fields for "steps":
- "steps": a list of {"do": "start" | "stop" | "restart" | "action", "project": the exact name of one project, "services": the names of that project's services the request names, or [] for all of them, "action": for "action", the exact name of one of that project's actions, otherwise ""}."#
                .into(),
        );
    }
    if can.parts {
        fields.push(
            r#"Fields for "parts":
- "parts": a list of objects, each with its own "kind" (any of the kinds above but "parts" and "question") and that kind's fields."#
                .into(),
        );
    }
    if can.answer {
        fields.push(
            r#"Fields for "question":
- "about": "services" for what's running, "agents" for what the open agents are doing, "todos" for the to-do list.
- "project": the exact name of the project it asks about, or null.
- "tab": the key of the open agent tab it asks about, or null."#
                .into(),
        );
    }
    if can.when {
        let done = if can.send {
            r#", "done" (for "send" only) when it should wait until the agent finishes what it is doing,"#
        } else {
            ","
        };
        fields.push(format!(
            r#"Timing, for "agent"{also}:
- "when": "now"{done} or "at" when the request says a time or a day ("tonight", "at 9", "tomorrow morning", "every Monday").
- "at": for "at", the local date and time as "YYYY-MM-DD HH:MM". With no hour said, "morning" is 09:00, "afternoon" 14:00, "evening" 19:00 and "tonight" 22:00.
- "repeat": for "agent" only, "daily", "weekdays" or "weekly" when it should happen again on a schedule; otherwise ""."#,
            also = if can.send { r#" and "send""# } else { "" },
        ));
    }
    let tabs = if can.wants_tabs() {
        let lines: Vec<String> = ctx
            .tabs
            .iter()
            .map(|t| {
                format!(
                    "- key \"{}\": \"{}\", {} in {}",
                    t.key, t.label, t.agent, t.project
                )
            })
            .collect();
        format!("\n\nOpen agent tabs:\n{}", listed(lines))
    } else {
        String::new()
    };
    let todos = if can.todo {
        let lines: Vec<String> = ctx
            .todos
            .iter()
            .map(|t| {
                let place = if t.project.is_empty() {
                    "the Inbox".to_string()
                } else {
                    t.project.clone()
                };
                format!("- id \"{}\": \"{}\", in {place}", t.id, t.title())
            })
            .collect();
        format!(
            "\n\nSaved to-dos, in the order they're to be done:\n{}",
            listed(lines)
        )
    } else {
        String::new()
    };
    format!(
        r#"You turn one spoken request into a plan for lpm, an app that runs AI coding agents and the services of local projects. The request was dictated, so a project, tab, service, action, agent or model name may be misheard: match it to the closest name below. Reply with one JSON object and nothing else. Do not run tools.

"kind" says what the plan does:
{kinds}

{fields}

- "unsupported": null, or one short sentence when the request asks for anything else ({cannot}).

Now: {now}

Projects:
{projects}{tabs}{todos}

Agents:
{agents}{on_screen}{changing}"#,
        kinds = kinds.join("\n"),
        fields = fields.join("\n\n"),
        cannot = cannot.join(", "),
        now = now.format("%Y-%m-%d %H:%M, %A"),
        projects = project_lines.join("\n"),
        agents = agent_lines.join("\n"),
        on_screen = on_screen(ctx),
        changing = changing(ctx),
    )
}
