//! What `lpm project` prints for a person: every service, terminal and action of
//! one project on a line of its own.

use crate::agent_rows::{by_urgency, Columns, PAUSED};
use crate::config::{ResolvedAction, ResolvedProject, ResolvedService};
use crate::config_problem::Problem;
use crate::service::service_status;
use crate::sessions::{self, Pane};
use crate::statussock::StatusEntry;
use crate::style::{status_text, Style};
use crate::util::{now_millis, shorten_home, span};
use std::path::Path;

/// A project with what is running in it.
pub struct Shown<'a> {
    pub project: &'a ResolvedProject,
    pub running: bool,
    pub panes: &'a [Pane],
    /// None when the app isn't there to say.
    pub agents: Option<&'a [StatusEntry]>,
    pub problem: Option<&'a Problem>,
    /// Its profiles, in the order the config lists them.
    pub profiles: &'a [(String, Vec<String>)],
}

/// `cols`: how wide the terminal is, None for output that isn't cut.
pub fn render(s: &Style, shown: &Shown, cols: Option<usize>) -> String {
    let p = shown.project;
    let mut o = header(s, shown);

    let services = service_lines(s, shown, cols);
    section(s, &mut o, "Services", &services);
    section(
        s,
        &mut o,
        "Profiles",
        &profile_lines(s, &p.file_name, shown.profiles),
    );
    for (title, entries) in [("Terminals", &p.terminals), ("Actions", &p.actions)] {
        let mut lines = String::new();
        for entry in entries {
            action_line(s, &mut lines, entry, 1, "");
        }
        section(s, &mut o, title, &lines);
    }
    section(s, &mut o, "Agent status", &agent_lines(s, shown.agents));
    o
}

fn section(s: &Style, o: &mut String, title: &str, lines: &str) {
    if !lines.is_empty() {
        o.push_str(&format!("\n{}\n{lines}", s.bold(title)));
    }
}

fn header(s: &Style, shown: &Shown) -> String {
    let p = shown.project;
    let title = if p.label.is_empty() || p.label == p.file_name {
        p.file_name.clone()
    } else {
        format!("{} ({})", p.label, p.file_name)
    };
    let mut parts = vec![s.bold(&title)];
    parts.extend(p.work_status.as_ref().map(|status| status.shown(s)));
    parts.push(if shown.running {
        s.green("running")
    } else {
        s.dim("stopped")
    });
    let mut o = format!("{}\n", parts.join("  "));
    if let Some(note) = p.work_status.as_ref().and_then(|status| status.note()) {
        o.push_str(&format!("  {note}\n"));
    }

    let root = if p.display_root.is_empty() {
        "—".to_string()
    } else {
        shorten_home(&p.display_root)
    };
    let mut facts = vec![root];
    match (p.parent_name.is_empty(), p.worktree) {
        (false, true) => facts.push(format!("worktree of {}", p.parent_name)),
        (false, false) => facts.push(format!("copy of {}", p.parent_name)),
        (true, true) => facts.push("worktree".into()),
        (true, false) => {}
    }
    if p.is_remote {
        facts.push("remote".into());
    }
    if p.session != p.file_name {
        facts.push(format!("session {}", p.session));
    }
    o.push_str(&format!("  {}\n", s.dim(&facts.join(" · "))));
    if let Some(problem) = shown.problem {
        o.push_str(&format!(
            "  {}\n  {}\n",
            problem.shown(s),
            s.dim(&problem.file())
        ));
    }
    o
}

/// How a service stands: its mark, and the words beside it.
enum State {
    Up(String),
    Exited(String),
    Stopped,
}

fn state(shown: &Shown, service: &ResolvedService, now: i64) -> State {
    let pane = shown.panes.iter().find(|pane| pane.service == service.name);
    if let Some(ended) = pane.filter(|pane| pane.ended) {
        return match ended.code {
            Some(code) => State::Exited(sessions::exit_text(Some(code))),
            None => State::Stopped,
        };
    }
    let started = sessions::started_services(shown.panes);
    let started = sessions::started(started.as_ref(), &service.name);
    if !service_status(service.port, shown.running, started).running {
        return State::Stopped;
    }
    State::Up(match pane.map_or(0, |pane| pane.started) {
        0 => "running".into(),
        since => format!("up {}", span(now - since)),
    })
}

fn widest<'a>(texts: impl Iterator<Item = &'a str>) -> usize {
    texts.map(|text| text.chars().count()).max().unwrap_or(0)
}

fn service_lines(s: &Style, shown: &Shown, cols: Option<usize>) -> String {
    let now = now_millis();
    let rows: Vec<(&ResolvedService, String, State, String)> = shown
        .project
        .services
        .iter()
        .map(|service| {
            let port = match service.port {
                port if port > 0 => format!(":{port}"),
                _ => String::new(),
            };
            let state = state(shown, service, now);
            let said = match &state {
                State::Up(text) | State::Exited(text) => text.clone(),
                State::Stopped if shown.running => "stopped".into(),
                State::Stopped => String::new(),
            };
            (service, port, state, said)
        })
        .collect();
    let names = widest(rows.iter().map(|(service, ..)| service.name.as_str()));
    let ports = widest(rows.iter().map(|(_, port, ..)| port.as_str()));
    let states = widest(rows.iter().map(|(.., said)| said.as_str()));

    let mut o = String::new();
    for (service, port, state, said) in &rows {
        let said = format!("{said:<states$}");
        let (mark, said) = match state {
            State::Up(_) => (s.green("●"), said),
            State::Exited(_) => (s.red("○"), s.red(&said)),
            State::Stopped => (s.dim("○"), s.dim(&said)),
        };
        let mut line = format!("  {mark} {}", s.bold(&format!("{:<names$}", service.name)));
        let mut used = 4 + names;
        if ports > 0 {
            line.push_str(&format!("  {}", s.dim(&format!("{port:<ports$}"))));
            used += 2 + ports;
        }
        if states > 0 {
            line.push_str(&format!("  {said}"));
            used += 2 + states;
        }
        let about = about(service, &shown.project.root);
        let left = cols.map(|cols| cols.saturating_sub(used + 2 + about.chars().count()));
        let command = one_line(&service.cmd, left);
        if !command.is_empty() {
            line.push_str(&format!("  {command}"));
        }
        if !about.is_empty() {
            line.push_str(&s.dim(&about));
        }
        o.push_str(&format!("{line}\n"));
    }
    o
}

/// What sets a service apart from the others: a folder of its own, relative to
/// the project's, and a restart after a crash.
fn about(service: &ResolvedService, root: &str) -> String {
    let mut o = String::new();
    let folder = Path::new(&service.cwd);
    let folder = folder.strip_prefix(root).unwrap_or(folder);
    let folder = folder.strip_prefix(".").unwrap_or(folder).to_string_lossy();
    if !folder.is_empty() {
        o.push_str(&format!("  · in {}", shorten_home(&folder)));
    }
    if service.restart_on_crash {
        o.push_str("  · restarts on crash");
    }
    o
}

/// The least of a command worth showing: below it the line wraps instead.
const LEAST: usize = 12;

/// `command` on one line, cut to `room` characters.
fn one_line(command: &str, room: Option<usize>) -> String {
    let mut lines = command
        .lines()
        .map(str::trim)
        .filter(|line| !line.is_empty());
    let first = lines.next().unwrap_or_default();
    let more = lines.next().is_some();
    let room = room.unwrap_or(usize::MAX).max(LEAST);
    if !more && first.chars().count() <= room {
        return first.to_string();
    }
    let kept: String = first.chars().take(room - 1).collect();
    format!("{}…", kept.trim_end())
}

fn profile_lines(s: &Style, project: &str, profiles: &[(String, Vec<String>)]) -> String {
    let names = widest(profiles.iter().map(|(name, _)| name.as_str()));
    let project = crate::near::quoted(project);
    profiles
        .iter()
        .map(|(name, services)| {
            // A start without a profile takes this one.
            let flag = match name.as_str() {
                "default" => String::new(),
                name => format!(" --profile {}", crate::near::quoted(name)),
            };
            format!(
                "  {}  {}  {}\n",
                s.bold(&format!("{name:<names$}")),
                services.join(", "),
                s.dim(&format!("· lpm start {project}{flag}"))
            )
        })
        .collect()
}

fn agent_lines(s: &Style, agents: Option<&[StatusEntry]>) -> String {
    let now = now_millis();
    let Some(entries) = agents else {
        return format!("  {}\n", s.dim("app not running — no live status"));
    };
    let columns = Columns::of(entries.iter());
    let badge = |value: &str, text: &str| match value {
        "Running" => s.cyan(&format!("● {text}")),
        "Done" | "Waiting" | "Error" | PAUSED => status_text(s, value, &format!("● {text}")),
        _ => format!("  {text}"),
    };
    by_urgency(entries)
        .into_iter()
        .map(|e| columns.row(s, e, now, badge))
        .collect()
}

fn action_line(s: &Style, o: &mut String, a: &ResolvedAction, depth: usize, prefix: &str) {
    let indent = "  ".repeat(depth);
    let id = if prefix.is_empty() {
        a.name.clone()
    } else {
        format!("{prefix}:{}", a.name)
    };
    let mut meta: Vec<String> = Vec::new();
    if !a.kind.is_empty() {
        meta.push(a.kind.clone());
    }
    if !a.display.is_empty() {
        meta.push(a.display.clone());
    }
    if let Some(pos) = a.position {
        meta.push(format!("pos {}", trim_float(pos)));
    }
    if !a.ports.is_empty() {
        meta.push(format!(
            "port {}",
            a.ports
                .iter()
                .map(|p| p.to_string())
                .collect::<Vec<_>>()
                .join(",")
        ));
    }
    let head = if a.emoji.is_empty() {
        a.label.clone()
    } else {
        format!("{} {}", a.emoji, a.label)
    };
    let meta_str = if meta.is_empty() {
        String::new()
    } else {
        format!("  {}", s.dim(&format!("({})", meta.join(", "))))
    };
    o.push_str(&format!(
        "{}{}{}  {}\n",
        indent,
        s.bold(&head),
        meta_str,
        s.dim(&format!("· run: {id}"))
    ));
    if !a.cmd.is_empty() {
        o.push_str(&format!("{}  {} {}\n", indent, s.dim("cmd"), a.cmd));
    }
    for c in &a.children {
        action_line(s, o, c, depth + 1, &id);
    }
}

fn trim_float(f: f64) -> String {
    if f.fract() == 0.0 {
        format!("{}", f as i64)
    } else {
        format!("{f}")
    }
}

#[cfg(test)]
#[path = "project_text_tests.rs"]
mod tests;
