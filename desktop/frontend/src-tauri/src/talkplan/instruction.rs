//! The words that ask the AI CLI to sort a sentence: what each kind of plan
//! holds, and everything on this machine a sentence may name.
use super::{TalkContext, TalkProject};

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

pub(super) fn instruction(ctx: &TalkContext, now: chrono::NaiveDateTime) -> String {
    let can = ctx.can;
    let project_lines: Vec<String> = ctx.projects.iter().map(project_line).collect();
    let agent_lines: Vec<String> = ctx
        .agents
        .iter()
        .enumerate()
        .map(|(i, a)| {
            let default = if i == 0 { ", the default" } else { "" };
            format!("- {} ({}{default})", a.id, a.label)
        })
        .collect();
    let mut kinds = vec![r#"- "agent": start a new agent with a task in a project."#.to_string()];
    let mut cannot = vec!["deleting", "settings", "several projects or agents at once"];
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
        kinds.push(r#"- "todo": save a to-do for later, when the request asks to add a to-do, note something down or remember it for later, without naming a time ("add a to-do for saas-app: retry the webhook")."#.into());
    } else {
        cannot.push("saving to-dos");
    }
    let mut fields = vec![
        r#"Fields for "agent":
- "project": the exact name of one project from the list, or null when none fits or more than one fits equally.
- "candidates": the project names that could be meant when "project" is null; otherwise [].
- "where": "copy" when the request asks for a duplicate or a separate copy of the project, "worktree" when it asks for a git worktree, otherwise "here".
- "agent": the id of one agent from the list; the default when none is named.
- "prompt": the task for the agent, in the speaker's words, without the parts that say which project, copy, agent or when. Do not solve, expand or look anything up.
- "label": for "copy" and "worktree", two or three plain words that name the task; otherwise ""."#
            .to_string(),
    ];
    if can.todo {
        fields[0].push_str(
            r#"
- "todo": the id of one saved to-do from the list when the request asks to run or start a saved to-do ("run the Stripe one with Codex"; "run the next one" is the first listed), otherwise null. With a to-do, "prompt" may be "" and "project" null: the to-do says both."#,
        );
        fields.push(
            r#"Fields for "todo":
- "project": the exact name of one project from the list, or null when the request names none (it waits in the Inbox).
- "title": five to eight plain words that name the task, like a short commit message.
- "prompt": the task in the speaker's words, without the parts that say it's a to-do or which project."#
                .into(),
        );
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
    let tabs = if can.send {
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
        let listed = if lines.is_empty() {
            "(none)".to_string()
        } else {
            lines.join("\n")
        };
        format!("\n\nOpen agent tabs:\n{listed}")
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
        let listed = if lines.is_empty() {
            "(none)".to_string()
        } else {
            lines.join("\n")
        };
        format!("\n\nSaved to-dos, in the order they're to be done:\n{listed}")
    } else {
        String::new()
    };
    format!(
        r#"You turn one spoken request into a plan for lpm, an app that runs AI coding agents and the services of local projects. The request was dictated, so a project, tab, service, action or agent name may be misheard: match it to the closest name below. Reply with one JSON object and nothing else. Do not run tools.

"kind" says what the plan does:
{kinds}

{fields}

- "unsupported": null, or one short sentence when the request asks for anything else ({cannot}).

Now: {now}

Projects:
{projects}{tabs}{todos}

Agents:
{agents}"#,
        kinds = kinds.join("\n"),
        fields = fields.join("\n\n"),
        cannot = cannot.join(", "),
        now = now.format("%Y-%m-%d %H:%M, %A"),
        projects = project_lines.join("\n"),
        agents = agent_lines.join("\n"),
    )
}
