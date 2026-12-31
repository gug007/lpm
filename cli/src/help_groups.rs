//! `lpm --help`: the commands grouped by what someone wants to do, the everyday
//! ones first. clap lists them in one run, so the groups are part of the template.

use clap::Command;

/// The widest a line of help gets, however wide the window.
const WIDEST: usize = 100;
const INDENT: &str = "  ";

/// clap adds this one by itself.
const HELP: (&str, &str) = (
    "help",
    "Print this message or the help of the given subcommand(s)",
);

const GROUPS: &[(&str, &[&str])] = &[
    (
        "See what's going on",
        &[
            "list",
            "status",
            "project",
            "logs",
            "ports",
            "connections",
            "disk",
        ],
    ),
    (
        "Run a project",
        &["start", "stop", "restart", "service", "run", "wait"],
    ),
    (
        "Work in copies",
        &[
            "duplicate",
            "worktree",
            "remove",
            "rename",
            "archive",
            "unarchive",
            "about",
            "work-status",
        ],
    ),
    (
        "Agents and tabs",
        &[
            "focus",
            "send",
            "when-done",
            "close",
            "browser",
            "signin",
            "generate",
            "awake",
        ],
    ),
    ("Automations and to-dos", &["automations", "todo"]),
    ("Computers and phones", &["pair", "mobile", "exec", "cp"]),
    (
        "Set up lpm",
        &[
            "config",
            "skills",
            "auto-pull",
            "completions",
            "update",
            "help",
        ],
    ),
    (
        "For scripts and hooks",
        &["set-status", "clear-status", "refresh-label", "ask"],
    ),
];

pub fn grouped(command: Command) -> Command {
    let width = crate::term::width()
        .or_else(|| std::env::var("COLUMNS").ok()?.parse().ok())
        .map_or(WIDEST, |width| width.min(WIDEST));
    let template = format!(
        "{{before-help}}{{about-with-newline}}\n{{usage-heading}} {{usage}}\n\n{}\n{}\n{{options}}{{after-help}}",
        listed(&command, width),
        heading("Options"),
    );
    command.max_term_width(WIDEST).help_template(template)
}

fn heading(title: &str) -> String {
    format!("\x1b[1m\x1b[4m{title}:\x1b[0m")
}

fn listed(command: &Command, width: usize) -> String {
    let names = || GROUPS.iter().flat_map(|(_, names)| names.iter());
    let longest = names().map(|name| name.len()).max().unwrap_or(0);
    let mut out = String::new();
    for (title, names) in GROUPS {
        out.push_str(&heading(title));
        out.push('\n');
        for name in *names {
            let about = described(command, name);
            let column = INDENT.len() * 2 + longest;
            let lines = wrapped(&about, width.saturating_sub(column));
            out.push_str(&format!(
                "{INDENT}\x1b[1m{name}\x1b[0m{:pad$}{INDENT}{}\n",
                "",
                lines.join(&format!("\n{:column$}", "")),
                pad = longest - name.len(),
            ));
        }
        out.push('\n');
    }
    out.pop();
    out
}

/// What a command does, and its other names, as clap words them.
fn described(command: &Command, name: &str) -> String {
    let Some(found) = command.find_subcommand(name) else {
        return if name == HELP.0 {
            HELP.1.into()
        } else {
            String::new()
        };
    };
    let about = found
        .get_about()
        .map(ToString::to_string)
        .unwrap_or_default();
    let aliases: Vec<&str> = found.get_visible_aliases().collect();
    match aliases.len() {
        0 => about,
        1 => format!("{about} [alias: {}]", aliases[0]),
        _ => format!("{about} [aliases: {}]", aliases.join(", ")),
    }
}

/// `text` in lines of at most `width`, broken between words. A window too narrow
/// for the column gets one word to a line.
fn wrapped(text: &str, width: usize) -> Vec<String> {
    let mut lines: Vec<String> = Vec::new();
    for word in text.split_whitespace() {
        match lines.last_mut() {
            Some(line) if line.chars().count() + 1 + word.chars().count() <= width => {
                line.push(' ');
                line.push_str(word);
            }
            _ => lines.push(word.to_string()),
        }
    }
    lines
}

#[cfg(test)]
#[path = "help_groups_tests.rs"]
mod tests;
