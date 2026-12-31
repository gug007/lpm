//! What was cleaned up, when, and by whom: the page keeps the list under the last
//! cleanup. A cleanup is noted as it goes, so one that's cut short is there, too.
use super::saved::Saved;
use super::{auto, Group};
use crate::start_installs::Cleaned;
use serde::{Deserialize, Serialize};

const MOST: usize = 50;
/// Seconds.
const TOGETHER: u64 = 120;
static PAST: Saved<Vec<Past>> = Saved::new("disk-history.json", "earlier cleanups");

#[derive(Clone, Copy, Debug, Default, Deserialize, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub(super) enum By {
    /// On the page.
    #[default]
    You,
    /// By itself.
    Lpm,
    /// With `lpm disk clean`, which agents run, too.
    Command,
    /// From lpm Link (phone.rs).
    Phone,
}

/// By the name the page knows the group by: it has one of its own, for the
/// finished copies.
#[derive(Clone, Debug, Deserialize, PartialEq, Serialize)]
pub struct Gone {
    pub(super) group: String,
    pub(super) name: String,
    pub(super) freed: u64,
}

#[derive(Clone, Debug, Default, Deserialize, PartialEq, Serialize)]
pub struct Past {
    /// When it started, in Unix seconds.
    pub(super) at: u64,
    #[serde(default)]
    pub(super) by: By,
    pub(super) cleaned: Vec<Gone>,
}

impl Gone {
    pub(super) fn new(group: Group, name: &str, freed: u64) -> Self {
        Gone {
            group: group.id(),
            name: name.into(),
            freed,
        }
    }
}

/// With `one` in it, the latest first. It takes the place of what was noted about
/// the same cleanup so far: the one that started at the same time.
fn with(mut all: Vec<Past>, mut one: Past) -> Vec<Past> {
    one.cleaned.retain(|gone| gone.freed > 0);
    all.retain(|past| (past.at, past.by) != (one.at, one.by));
    if !one.cleaned.is_empty() {
        all.push(one);
    }
    all.sort_by_key(|past| std::cmp::Reverse(past.at));
    all.truncate(MOST);
    all
}

pub(super) fn note(one: Past) -> Result<(), String> {
    PAST.change(|all| Ok(with(all?, one)))
}

/// With what `by` took at `now` in it. What goes in one go is one cleanup, though
/// it's told of thing by thing.
fn with_more(mut all: Vec<Past>, now: u64, by: By, gone: Vec<Gone>) -> Vec<Past> {
    let same = all
        .iter()
        .position(|past| past.by == by && now.saturating_sub(past.at) < TOGETHER);
    let mut one = match same {
        Some(at) => all.remove(at),
        None => Past {
            at: now,
            by,
            cleaned: Vec::new(),
        },
    };
    one.cleaned.extend(gone);
    with(all, one)
}

/// Remembers what went outside the page's own cleanups.
pub(super) fn add(by: By, gone: Vec<Gone>) {
    let _ = PAST.change(|all| Ok(with_more(all?, auto::now(), by, gone)));
}

/// When packages of the project that is called `name` last went, and what that freed.
pub(crate) fn last_packages(name: &str) -> Option<Cleaned> {
    PAST.load().ok().and_then(|all| packages_in(&all, name))
}

fn packages_in(all: &[Past], name: &str) -> Option<Cleaned> {
    all.iter().find_map(|past| {
        let own = |gone: &&Gone| gone.group == Group::Packages.id() && gone.name == name;
        let freed = past.cleaned.iter().filter(own).map(|gone| gone.freed).sum();
        (freed > 0).then_some(Cleaned { at: past.at, freed })
    })
}

/// A run folder of `project` went to make room for another run, or lost its builds.
pub(crate) fn note_run(project: &str, freed: u64) {
    add(By::Lpm, vec![Gone::new(Group::Runs, project, freed)]);
}

/// What a cleanup on the page took so far.
#[tauri::command(async)]
pub fn disk_note(at: u64, cleaned: Vec<Gone>) -> Result<(), String> {
    note(Past {
        at,
        by: By::You,
        cleaned,
    })
}

/// The cleanups here, the latest first, with the last automatic ones from before
/// there was a list.
#[tauri::command(async)]
pub fn disk_history() -> Result<Vec<Past>, String> {
    let all = PAST.load()?;
    let is_known = |one: &Past| all.iter().any(|p| (p.at, p.by) == (one.at, one.by));
    let older: Vec<Past> = auto::past()
        .into_iter()
        .filter(|one| !is_known(one))
        .collect();
    Ok(older.into_iter().fold(all, with))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn past(at: u64, by: By, freed: &[u64]) -> Past {
        let gone = |freed: &u64| Gone {
            group: "build".into(),
            name: "web".into(),
            freed: *freed,
        };
        Past {
            at,
            by,
            cleaned: freed.iter().map(gone).collect(),
        }
    }

    #[test]
    fn a_cleanup_is_one_entry_however_often_it_is_noted() {
        let all = with(Vec::new(), past(10, By::You, &[5]));
        let all = with(all, past(20, By::Lpm, &[7]));
        let all = with(all, past(10, By::You, &[5, 0, 6]));
        assert_eq!(all, [past(20, By::Lpm, &[7]), past(10, By::You, &[5, 6])]);
    }

    #[test]
    fn one_that_freed_nothing_is_not_listed_and_old_ones_drop_out() {
        assert!(with(Vec::new(), past(1, By::You, &[0])).is_empty());
        let many = (0..80).fold(Vec::new(), |all, at| with(all, past(at, By::You, &[1])));
        assert_eq!(many.len(), MOST);
        assert_eq!(many[0].at, 79);
    }

    #[test]
    fn the_last_time_packages_went_is_found_by_the_projects_name() {
        let gone = |group: &str, name: &str, freed| Gone {
            group: group.into(),
            name: name.into(),
            freed,
        };
        let one = |at, cleaned| Past {
            at,
            by: By::You,
            cleaned,
        };
        let all = [
            one(30, vec![gone("build", "web", 9), gone("packages", "api", 8)]),
            one(20, vec![gone("packages", "web", 5), gone("packages", "web", 2)]),
            one(10, vec![gone("packages", "web", 4)]),
        ];
        let found = packages_in(&all, "web").unwrap();
        assert_eq!((found.at, found.freed), (20, 7));
        assert!(packages_in(&all, "docs").is_none());
    }

    #[test]
    fn what_goes_in_one_go_is_one_cleanup() {
        let gone = |freed| past(0, By::You, &[freed]).cleaned;
        let all = with_more(Vec::new(), 1000, By::Lpm, gone(1));
        let all = with_more(all, 1000, By::You, gone(2));
        let all = with_more(all, 1001, By::Lpm, gone(3));
        let all = with_more(all, 5000, By::Lpm, gone(4));
        assert_eq!(
            all,
            [
                past(5000, By::Lpm, &[4]),
                past(1000, By::You, &[2]),
                past(1000, By::Lpm, &[1, 3]),
            ]
        );
    }

    #[test]
    fn reads_an_entry_that_does_not_say_who() {
        let said = r#"[{"at":3,"cleaned":[{"group":"copies","name":"web-2","freed":9}]}]"#;
        let all: Vec<Past> = serde_json::from_str(said).unwrap();
        assert_eq!(all[0].by, By::You);
        assert_eq!(serde_json::to_value(By::Command).unwrap(), "command");
    }
}
