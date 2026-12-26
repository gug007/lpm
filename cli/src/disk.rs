//! `lpm disk` — what can be cleaned up on this computer, as the app's Disk space
//! page lists it, and `lpm disk clean` for what is ticked there as safe. The app
//! looks and deletes, one item at a time, and looks again right before each
//! one goes; this only names the items.

use crate::config::Ctx;
use crate::control;
use crate::disk_text as text;
use crate::error::RunError;
use crate::style::Style;
use crate::util::{now_millis, print_json};
use clap::Subcommand;
use serde::Deserialize;
use serde_json::{json, Value};
use std::io::IsTerminal;

const VERB: &str = "disk";

#[derive(Subcommand)]
pub enum Command {
    #[command(
        about = "Clean what is ticked as safe on the Disk space page",
        long_about = "Clean what is ticked under \"Safe to clean\" on the Disk space page in lpm: \
build files, old test runs, download caches and the lock screen pictures iOS simulators keep, all \
of which come back when they're needed. lpm ticks what wasn't used in the last day; what you \
ticked or unticked there yourself counts here, too. Each build folder counts on its own, and one \
that is in use stays. It lists what goes and asks first; without a terminal it needs --yes. Name \
items to clean only those; a project's name is all of its ticked builds. The rest of what \
`lpm disk` lists is yours to pick, on that page. Stopping it (Ctrl-C) stops after the item it is \
on. Exits 1 when something it was to clean is still there."
    )]
    Clean {
        #[arg(help = "Clean only these: names or ids, as `lpm disk` prints them")]
        items: Vec<String>,
        #[arg(long, short, help = "Don't ask first")]
        yes: bool,
        #[arg(long, help = "Emit a single machine-readable JSON object")]
        json: bool,
    },
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Found {
    pub space: Option<Space>,
    pub groups: Vec<Group>,
    #[serde(default)]
    pub left_alone: Vec<LeftAlone>,
    #[serde(default)]
    pub problems: Vec<Problem>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Space {
    pub free: u64,
    pub total: u64,
    /// At the pace of the last days, when they agree on one.
    pub full_in_days: Option<u64>,
}

#[derive(Deserialize)]
pub struct Group {
    pub name: String,
    /// Everything in it comes back when it's needed.
    pub safe: bool,
    pub bytes: u64,
    pub items: Vec<Item>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Item {
    pub id: String,
    pub name: String,
    /// Which one it is where `name` alone doesn't say: "core/target".
    #[serde(default)]
    pub folder: Option<String>,
    #[serde(default)]
    pub project: Option<String>,
    pub bytes: u64,
    /// Unix seconds.
    #[serde(default)]
    pub used_at: Option<i64>,
    /// `lpm disk clean` takes it.
    #[serde(default)]
    pub tick: bool,
    /// It would, but was unticked on the page.
    #[serde(default)]
    pub unticked: bool,
    #[serde(default)]
    pub note: Option<String>,
    #[serde(default)]
    pub busy: Option<String>,
}

impl Item {
    pub fn title(&self) -> String {
        match &self.folder {
            Some(folder) => format!("{} · {folder}", self.name),
            None => self.name.clone(),
        }
    }
}

#[derive(Deserialize)]
pub struct LeftAlone {
    pub id: String,
    pub name: String,
    pub why: String,
}

#[derive(Deserialize)]
pub struct Problem {
    pub name: String,
    pub problem: String,
}

#[derive(Deserialize)]
pub struct Cleaned {
    pub id: String,
    pub freed: u64,
    #[serde(default)]
    pub problem: Option<String>,
    /// Finished app builds that stay.
    #[serde(default)]
    pub kept: u64,
}

pub fn run(ctx: &Ctx, command: Option<Command>, as_json: bool) -> Result<(), RunError> {
    match command {
        None => show(ctx, as_json),
        Some(Command::Clean { items, yes, json }) => clean(ctx, &items, yes, json),
    }
}

fn style() -> Style {
    Style {
        on: std::io::stdout().is_terminal(),
    }
}

fn show(ctx: &Ctx, as_json: bool) -> Result<(), RunError> {
    let reply = look(ctx, &[], as_json)?;
    if as_json {
        print_json(&reply);
        return Ok(());
    }
    print!("{}", text::list(&style(), &read(&reply)?, now_millis()));
    Ok(())
}

fn look(ctx: &Ctx, items: &[String], quiet: bool) -> Result<Value, RunError> {
    let mut progress = text::Progress::new(quiet);
    progress.starts();
    let request = json!({ "op": "look", "items": items });
    let reply = control::agent_request(ctx, VERB, request, |step| progress.step(step));
    progress.clear();
    let reply = reply?;
    control::agent_ok(&reply, "couldn't check this computer")?;
    Ok(reply)
}

fn read(reply: &Value) -> Result<Found, RunError> {
    Found::deserialize(reply)
        .map_err(|e| RunError::Internal(format!("could not read the app's reply: {e}")))
}

fn clean(ctx: &Ctx, typed: &[String], yes: bool, as_json: bool) -> Result<(), RunError> {
    let can_ask = !as_json && std::io::stdin().is_terminal() && std::io::stderr().is_terminal();
    if !yes && !can_ask {
        return Err(RunError::NotFound(
            "`lpm disk clean` asks first and can't here — see what goes with `lpm disk`, then add --yes"
                .into(),
        ));
    }
    let reply = look(ctx, typed, as_json)?;
    let found = read(&reply)?;
    let picked = pick(&found, typed)?;
    if picked.is_empty() {
        if as_json {
            print_json(&json!({ "ok": true, "freed": 0, "items": [], "space": reply["space"] }));
        } else {
            println!("Nothing to clean. `lpm disk` lists what else takes space.");
        }
        return Ok(());
    }
    if !as_json {
        print!("{}", text::plan(&style(), &picked, now_millis()));
    }
    if !yes && !confirmed() {
        println!("Nothing was cleaned.");
        return Ok(());
    }
    let ids: Vec<&str> = picked.iter().map(|(_, item)| item.id.as_str()).collect();
    let mut progress = text::Progress::new(as_json);
    progress.names = picked
        .iter()
        .map(|(group, item)| (item.id.clone(), text::full_name(group, item)))
        .collect();
    let request = json!({ "op": "clean", "items": ids });
    let done = control::agent_request(ctx, VERB, request, |step| progress.step(step));
    progress.clear();
    let done = done?;
    control::agent_ok(&done, "the cleanup failed")?;
    if as_json {
        print_json(&done);
    } else {
        println!("{}", text::summary(&done));
    }
    still_there(&done)
}

fn still_there(done: &Value) -> Result<(), RunError> {
    let items = done["items"].as_array().map(Vec::as_slice).unwrap_or(&[]);
    match items
        .iter()
        .filter(|item| item["problem"].is_string())
        .count()
    {
        0 => Ok(()),
        n => Err(RunError::Internal(format!(
            "{n} of {} not fully cleaned",
            items.len()
        ))),
    }
}

fn confirmed() -> bool {
    crate::printing::write_to(
        "stderr",
        std::io::stderr(),
        format_args!("Clean them? [y/N] "),
    );
    let mut answer = String::new();
    std::io::stdin().read_line(&mut answer).is_ok() && is_yes(&answer)
}

fn is_yes(answer: &str) -> bool {
    matches!(answer.trim().to_lowercase().as_str(), "y" | "yes")
}

/// What `lpm disk clean` sends off: everything ticked, or only what was typed.
fn pick<'a>(found: &'a Found, typed: &[String]) -> Result<Vec<(&'a Group, &'a Item)>, RunError> {
    let all = || {
        let of = |group: &'a Group| group.items.iter().map(move |item| (group, item));
        found.groups.iter().flat_map(of)
    };
    if typed.is_empty() {
        return Ok(all()
            .filter(|(group, item)| group.safe && item.tick)
            .collect());
    }
    let mut picked: Vec<(&Group, &Item)> = Vec::new();
    for word in typed {
        let mut own: Vec<_> = all().filter(|(_, item)| item.id == *word).collect();
        if own.is_empty() {
            own = all().filter(|(_, item)| is_called(item, word)).collect();
        }
        for one in ticked_of(found, word, &own)? {
            if !picked.iter().any(|(_, item)| item.id == one.1.id) {
                picked.push(one);
            }
        }
    }
    Ok(picked)
}

fn is_called(item: &Item, word: &str) -> bool {
    item.name.eq_ignore_ascii_case(word)
        || item.title().eq_ignore_ascii_case(word)
        || item.project.as_deref() == Some(word)
        || (word.contains('/') && is_in(&item.id, word))
}

/// Whether `id` is part of `whole`, as "build/web/core/target" is of "build/web".
fn is_in(id: &str, whole: &str) -> bool {
    id.strip_prefix(whole)
        .is_some_and(|rest| rest.starts_with('/'))
}

/// "build/web" for each of that project's builds.
fn whole(item: &Item) -> &str {
    let mut slashes = item.id.match_indices('/');
    slashes.nth(1).map_or(&item.id, |(at, _)| &item.id[..at])
}

/// What may go of `own`, all that `word` names: one item, or several that are
/// parts of one, such as the builds of a project.
fn ticked_of<'a>(
    found: &Found,
    word: &str,
    own: &[(&'a Group, &'a Item)],
) -> Result<Vec<(&'a Group, &'a Item)>, RunError> {
    let safe: Vec<_> = own.iter().filter(|(group, _)| group.safe).collect();
    let ticked: Vec<_> = safe.iter().filter(|(_, item)| item.tick).collect();
    if let Some((_, first)) = ticked.first() {
        if ticked.iter().all(|(_, item)| whole(item) == whole(first)) {
            return Ok(ticked.into_iter().map(|one| **one).collect());
        }
        let ids: Vec<&str> = ticked.iter().map(|(_, item)| item.id.as_str()).collect();
        return Err(RunError::NotFound(format!(
            "{word:?} is ambiguous — matches: {}",
            ids.join(", ")
        )));
    }
    if let Some((group, item)) = safe.first() {
        let why = if item.unticked {
            "isn't ticked on the Disk space page in lpm, so it stays. Tick it there to clean it."
        } else {
            "was used in the last day, so lpm leaves it. You can still tick it on the Disk space page in lpm."
        };
        return Err(RunError::Internal(format!(
            "{} {why}",
            text::full_name(group, item)
        )));
    }
    let tail = word.split_once('/').map_or(word, |(_, name)| name);
    let is_left = |left: &&LeftAlone| {
        left.name.eq_ignore_ascii_case(word)
            || left
                .id
                .split_once('/')
                .is_some_and(|(_, name)| name == tail || is_in(tail, name) || is_in(name, tail))
    };
    if let Some(left) = found.left_alone.iter().find(is_left) {
        return Err(RunError::Internal(format!(
            "lpm leaves {} alone: {}",
            left.name, left.why
        )));
    }
    match own.first() {
        Some((group, item)) => Err(RunError::NotFound(format!(
            "`lpm disk clean` can't clean {}: that is yours to decide, on the Disk space page in lpm",
            text::full_name(group, item)
        ))),
        None => Err(RunError::NotFound(format!(
            "nothing to clean is called {word:?} — `lpm disk` lists what there is"
        ))),
    }
}

#[cfg(test)]
#[path = "disk_tests.rs"]
mod tests;
