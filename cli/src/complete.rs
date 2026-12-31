//! What may come next after the words typed so far, for the shells' completion
//! scripts: `lpm __complete -- <words…>`, the last one being the word at the
//! cursor. One per line, a tab before what it is. Commands and flags are read off
//! clap; names come from the config files, so it works while the app is closed.

use crate::config::{self, Ctx, ResolvedProject};
use clap::{Arg, ArgAction, Command, ValueHint};
use std::collections::HashMap;
use std::process::ExitCode;

/// Exit code for a word that is a file: the shell completes those itself.
const FILES: u8 = 3;

#[derive(Clone, Copy, Debug, PartialEq)]
enum Kind {
    Project,
    /// Only the archived ones.
    Archived,
    Service,
    Profile,
    Action,
    File,
    /// A path from its first `/`, `.` or `~` on.
    ProjectOrFile,
}

/// Arguments that name something of the user's, by their command. `*` is any.
const NAMED: &[(&str, &str, Kind)] = &[
    ("unarchive", "name", Kind::Archived),
    ("*", "project", Kind::Project),
    ("*", "projects", Kind::Project),
    ("project", "name", Kind::Project),
    ("ports", "what", Kind::Project),
    ("status", "name", Kind::Project),
    ("start", "name", Kind::Project),
    ("stop", "name", Kind::Project),
    ("restart", "name", Kind::Project),
    ("wait", "name", Kind::Project),
    ("duplicate", "name", Kind::Project),
    ("worktree", "name", Kind::Project),
    ("archive", "name", Kind::Project),
    ("remove", "names", Kind::Project),
    ("auto-pull", "name", Kind::Project),
    ("config validate", "target", Kind::ProjectOrFile),
    ("logs", "service", Kind::Service),
    ("service", "service", Kind::Service),
    ("wait", "service", Kind::Service),
    ("automations add", "services", Kind::Service),
    ("automations edit", "services", Kind::Service),
    ("start", "profile", Kind::Profile),
    ("restart", "profile", Kind::Profile),
    ("run", "action", Kind::Action),
    ("refresh-label", "action", Kind::Action),
    ("duplicate", "run", Kind::Action),
    ("worktree", "run", Kind::Action),
    ("automations add", "action", Kind::Action),
    ("automations edit", "action", Kind::Action),
    ("cp", "src", Kind::File),
    ("cp", "dst", Kind::File),
    ("exec", "bring", Kind::File),
    ("exec", "command", Kind::File),
];

#[derive(Debug, PartialEq)]
struct Offer {
    value: String,
    about: String,
}

impl Offer {
    fn new(value: impl Into<String>, about: impl Into<String>) -> Self {
        let about: String = about.into();
        Offer {
            value: value.into(),
            about: about.split_whitespace().collect::<Vec<_>>().join(" "),
        }
    }
}

#[derive(Debug, PartialEq)]
enum Next {
    Offers(Vec<Offer>),
    Files,
}

pub fn run(ctx: &Ctx, words: &[String]) -> ExitCode {
    let mut command = crate::command();
    command.build();
    match next(ctx, &command, words) {
        Next::Files => ExitCode::from(FILES),
        Next::Offers(offers) => {
            for Offer { value, about } in offers {
                match about.is_empty() {
                    true => println!("{value}"),
                    false => println!("{value}\t{about}"),
                }
            }
            ExitCode::SUCCESS
        }
    }
}

/// Where the words before the cursor lead.
struct Typed<'a> {
    command: &'a Command,
    path: String,
    /// The flag whose value comes next.
    waiting: Option<&'a Arg>,
    /// Set after `--`: everything from here is a value.
    only_values: bool,
    positionals: usize,
    given: HashMap<String, String>,
}

impl<'a> Typed<'a> {
    fn walk(root: &'a Command, words: &[String]) -> Self {
        let mut at = Typed {
            command: root,
            path: String::new(),
            waiting: None,
            only_values: false,
            positionals: 0,
            given: HashMap::new(),
        };
        for word in words {
            at.take(word);
        }
        at
    }

    fn take(&mut self, word: &str) {
        if let Some(flag) = self.waiting.take() {
            self.give(flag, word);
        } else if self.only_values {
            self.positional(word);
        } else if word == "--" {
            self.only_values = true;
        } else if let Some(long) = word.strip_prefix("--") {
            let (name, value) = match long.split_once('=') {
                Some((name, value)) => (name, Some(value)),
                None => (long, None),
            };
            if let Some(flag) = self.long(name) {
                match value {
                    Some(value) => self.give(flag, value),
                    None => self.flag(flag),
                }
            }
        } else if word.len() > 1 && word.starts_with('-') {
            self.short(&word[1..]);
        } else if let Some(sub) = self.subcommand(word) {
            self.command = sub;
            let gap = if self.path.is_empty() { "" } else { " " };
            self.path = format!("{}{gap}{}", self.path, sub.get_name());
            self.positionals = 0;
        } else {
            self.positional(word);
        }
    }

    fn subcommand(&self, word: &str) -> Option<&'a Command> {
        (self.positionals == 0).then(|| self.command.find_subcommand(word))?
    }

    fn long(&self, name: &str) -> Option<&'a Arg> {
        self.command.get_arguments().find(|arg| {
            arg.get_long() == Some(name)
                || arg
                    .get_all_aliases()
                    .is_some_and(|other| other.contains(&name))
        })
    }

    /// `-n5`, `-n 5` or `-fn 5`.
    fn short(&mut self, letters: &str) {
        for (at, letter) in letters.char_indices() {
            let flag = self
                .command
                .get_arguments()
                .find(|arg| arg.get_short() == Some(letter));
            let Some(flag) = flag else { return };
            if flag.get_action().takes_values() {
                match &letters[at + letter.len_utf8()..] {
                    "" => self.flag(flag),
                    value => self.give(flag, value),
                }
                return;
            }
            self.flag(flag);
        }
    }

    fn flag(&mut self, flag: &'a Arg) {
        if flag.get_action().takes_values() {
            self.waiting = Some(flag);
        } else {
            self.give(flag, "");
        }
    }

    fn give(&mut self, arg: &Arg, value: &str) {
        self.given
            .insert(arg.get_id().to_string(), value.to_string());
    }

    fn positional(&mut self, word: &str) {
        if let Some(arg) = self.next_positional() {
            self.give(arg, word);
        }
        self.positionals += 1;
    }

    /// The last one takes the rest when it takes several.
    fn next_positional(&self) -> Option<&'a Arg> {
        let all: Vec<&Arg> = self.command.get_positionals().collect();
        all.get(self.positionals).copied().or_else(|| {
            all.last().copied().filter(|last| {
                last.get_num_args().is_some_and(|n| n.max_values() > 1)
                    || matches!(last.get_action(), ArgAction::Append)
            })
        })
    }

    fn kind(&self, arg: &Arg) -> Option<Kind> {
        let id = arg.get_id().as_str();
        NAMED
            .iter()
            .find(|(path, name, _)| *name == id && (*path == "*" || *path == self.path))
            .map(|(_, _, kind)| *kind)
    }

    /// The project the command is about: the one typed, or the one this runs in.
    fn project(&self, ctx: &Ctx) -> Option<ResolvedProject> {
        let named = ["project", "name"].iter().find_map(|id| {
            let of_project = NAMED.iter().any(|(path, name, kind)| {
                name == id && *kind == Kind::Project && (*path == "*" || *path == self.path)
            });
            self.given.get(*id).filter(|_| of_project)
        });
        let name = crate::error::resolve_run_target(ctx, named.map(String::as_str)).ok()?;
        config::resolve_project(ctx, &name).ok()
    }
}

fn next(ctx: &Ctx, root: &Command, words: &[String]) -> Next {
    let (word, before) = match words.split_last() {
        Some((word, before)) => (word.as_str(), before),
        None => ("", &[][..]),
    };
    let at = Typed::walk(root, before);
    if let Some(flag) = at.waiting {
        return starting(values(ctx, &at, flag), word);
    }
    if !at.only_values && word.starts_with('-') {
        if let Some((name, value)) = word.strip_prefix("--").and_then(|w| w.split_once('=')) {
            let found = at.long(name).map(|flag| values(ctx, &at, flag));
            return starting(found.unwrap_or(Next::Offers(Vec::new())), value);
        }
        return starting(Next::Offers(flags(&at)), word);
    }
    let mut offers = Vec::new();
    if at.positionals == 0 && !at.only_values {
        offers.extend(subcommands(at.command));
    }
    let next = at.next_positional();
    let is_path = word.contains(['/', '\\']) || word.starts_with(['.', '~']);
    if is_path && next.and_then(|arg| at.kind(arg)) == Some(Kind::ProjectOrFile) {
        return Next::Files;
    }
    match next.map(|arg| values(ctx, &at, arg)) {
        Some(Next::Files) if offers.is_empty() => return Next::Files,
        Some(Next::Offers(more)) => offers.extend(more),
        _ => {}
    }
    starting(Next::Offers(offers), word)
}

fn starting(next: Next, word: &str) -> Next {
    match next {
        Next::Offers(mut offers) => {
            offers.retain(|offer| offer.value.starts_with(word));
            Next::Offers(offers)
        }
        Next::Files => Next::Files,
    }
}

fn subcommands(command: &Command) -> Vec<Offer> {
    command
        .get_subcommands()
        .filter(|sub| !sub.is_hide_set())
        .map(|sub| Offer::new(sub.get_name(), first_sentence(sub.get_about())))
        .collect()
}

fn flags(at: &Typed) -> Vec<Offer> {
    at.command
        .get_arguments()
        .filter(|arg| !arg.is_positional() && !arg.is_hide_set())
        .filter(|arg| {
            matches!(arg.get_action(), ArgAction::Append)
                || !at.given.contains_key(arg.get_id().as_str())
        })
        .filter_map(|arg| {
            let long = arg.get_long()?;
            Some(Offer::new(
                format!("--{long}"),
                first_sentence(arg.get_help()),
            ))
        })
        .collect()
}

/// Enough to tell one from the next, on one line of the terminal.
fn first_sentence(text: Option<&clap::builder::StyledStr>) -> String {
    let text = text.map(ToString::to_string).unwrap_or_default();
    let end = text.find(". ").unwrap_or(text.len());
    text[..end].to_string()
}

fn values(ctx: &Ctx, at: &Typed, arg: &Arg) -> Next {
    let possible = arg.get_possible_values();
    if arg.get_action().takes_values() && !possible.is_empty() {
        let offers = possible.iter().filter(|value| !value.is_hide_set());
        return Next::Offers(
            offers
                .map(|value| Offer::new(value.get_name(), first_sentence(value.get_help())))
                .collect(),
        );
    }
    let offers = match at.kind(arg) {
        Some(Kind::Project | Kind::ProjectOrFile) => projects(ctx, false),
        Some(Kind::Archived) => projects(ctx, true),
        Some(Kind::Service) => at.project(ctx).map(|p| services(&p)).unwrap_or_default(),
        Some(Kind::Profile) => at.project(ctx).map(|p| profiles(&p)).unwrap_or_default(),
        Some(Kind::Action) => at.project(ctx).map(|p| actions(&p)).unwrap_or_default(),
        Some(Kind::File) => return Next::Files,
        None => {
            let paths = [ValueHint::AnyPath, ValueHint::FilePath, ValueHint::DirPath];
            if paths.contains(&arg.get_value_hint()) {
                return Next::Files;
            }
            Vec::new()
        }
    };
    Next::Offers(offers)
}

fn projects(ctx: &Ctx, archived: bool) -> Vec<Offer> {
    let away = crate::archive::archived(ctx);
    config::project_names(ctx)
        .into_iter()
        .filter(|name| away.contains(name) == archived)
        .map(|name| Offer::new(name, ""))
        .collect()
}

fn services(project: &ResolvedProject) -> Vec<Offer> {
    let port = |port: i64| match port {
        0 => String::new(),
        port => format!("port {port}"),
    };
    project
        .services
        .iter()
        .map(|service| Offer::new(&service.name, port(service.port)))
        .collect()
}

fn profiles(project: &ResolvedProject) -> Vec<Offer> {
    project
        .profiles
        .iter()
        .map(|(name, services)| Offer::new(name, services.join(", ")))
        .collect()
}

fn actions(project: &ResolvedProject) -> Vec<Offer> {
    crate::run::collect_run_targets(project)
        .into_iter()
        .map(|target| {
            let label = if target.label == target.id {
                String::new()
            } else {
                target.label
            };
            Offer::new(target.id, label)
        })
        .collect()
}

#[cfg(test)]
#[path = "complete_tests.rs"]
mod tests;
