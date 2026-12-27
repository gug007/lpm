//! What quiet hours kept back. The file is the only copy, written as each thing
//! is held, so quitting or a crash overnight loses none of it.
use serde::{Deserialize, Serialize};
use std::path::Path;

/// How many held banners the summary names before it counts the rest.
const NAMED: usize = 3;
const NAMED_CHARS: usize = 90;

/// The agent status a banner or sound reported. Once the tab shows something
/// else, or was looked at, that news is over.
#[derive(Serialize, Deserialize, Clone, PartialEq, Debug)]
pub struct Standing {
    pub project: String,
    pub pane: String,
    pub value: String,
    /// The tab is on a paired computer, where this one can't see what it shows
    /// now: only later news from it says this is over.
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub elsewhere: bool,
}

impl Standing {
    /// None for a session outside any tab, whose news can't be followed.
    pub fn of(project: &str, pane: &str, value: &str) -> Option<Self> {
        (!pane.is_empty()).then(|| Self {
            project: project.to_string(),
            pane: pane.to_string(),
            value: value.to_string(),
            elsewhere: false,
        })
    }

    /// The same for a tab on a paired computer, `project` named as it is here.
    pub fn on_paired(project: &str, pane: &str, value: &str) -> Option<Self> {
        Self::of(project, pane, value).map(|standing| Self {
            elsewhere: true,
            ..standing
        })
    }
}

#[derive(Serialize, Deserialize, Clone, PartialEq, Debug)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum News {
    Banner {
        title: String,
        body: String,
    },
    /// A sound as Settings or the project names it, and the event it is for.
    Sound {
        spec: String,
        event: String,
    },
}

#[derive(Serialize, Deserialize, Clone, PartialEq, Debug)]
pub struct Held {
    #[serde(flatten)]
    pub news: News,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub standing: Option<Standing>,
    /// The project of an agent's banner, as this computer names it. It outlives
    /// `standing`, which a restart ends.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub project: Option<String>,
}

/// One held banner as the main window lists it.
#[derive(Serialize, Clone, PartialEq, Debug)]
pub struct Item {
    pub title: String,
    pub text: String,
    /// Absent on news that isn't an agent's.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub project: Option<String>,
    /// The agent's tab; absent once it can't be told from another's.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub pane: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub value: Option<String>,
    /// The tab is on a paired computer, with an id of its own there.
    #[serde(skip)]
    pub elsewhere: bool,
}

impl Held {
    fn is_banner(&self) -> bool {
        matches!(self.news, News::Banner { .. })
    }

    /// Later news of the same kind from the same tab.
    fn replaces(&self, earlier: &Held) -> bool {
        self.is_banner() == earlier.is_banner()
            && matches!((&self.standing, &earlier.standing), (Some(a), Some(b))
                if a.project == b.project && a.pane == b.pane)
    }

    fn needs_you(&self) -> bool {
        self.standing
            .as_ref()
            .is_some_and(|s| s.value == crate::status::STATUS_WAITING)
    }
}

pub fn add(held: &mut Vec<Held>, news: Held) {
    held.retain(|earlier| !news.replaces(earlier));
    held.push(news);
}

pub fn read(path: &Path) -> Vec<Held> {
    std::fs::read(path)
        .ok()
        .and_then(|bytes| serde_json::from_slice(&bytes).ok())
        .unwrap_or_default()
}

pub fn write(path: &Path, held: &[Held]) -> std::io::Result<()> {
    if held.is_empty() {
        return match std::fs::remove_file(path) {
            Err(e) if e.kind() != std::io::ErrorKind::NotFound => Err(e),
            _ => Ok(()),
        };
    }
    if let Some(dir) = path.parent() {
        std::fs::create_dir_all(dir)?;
    }
    let bytes = serde_json::to_vec(held)?;
    crate::fsatomic::write(path, &bytes, crate::fsatomic::Mode::Exact(0o600))
}

/// What goes out when quiet hours end: one banner and one sound at most.
#[derive(PartialEq, Debug, Default)]
pub struct Release {
    pub banner: Option<Summary>,
    pub sound: Option<(String, String)>,
}

#[derive(PartialEq, Debug)]
pub struct Summary {
    pub title: String,
    pub lines: Vec<String>,
    /// The status a banner on its own reports, so it is taken back like any
    /// other once that is over.
    pub standing: Option<Standing>,
    /// Every banner on its own, those that need you first, then those that
    /// failed, then the rest, the latest first in each.
    pub items: Vec<Item>,
}

/// Puts what was held into one release, leaving out agent news `over` says has
/// passed. One banner goes out as it was; more become a summary, those that
/// need you first and then the latest.
pub fn release(held: Vec<Held>, over: impl Fn(&Standing) -> bool) -> Release {
    let mut banners = Vec::new();
    let mut sound: Option<(String, String)> = None;
    for item in held.into_iter().rev() {
        if item.standing.as_ref().is_some_and(&over) {
            continue;
        }
        let needs_you = item.needs_you();
        match item.news {
            News::Banner { title, body } => banners.push(HeldBanner {
                needs_you,
                title,
                body,
                standing: item.standing,
                project: item.project,
            }),
            News::Sound { spec, event } => {
                if sound
                    .as_ref()
                    .is_none_or(|(_, loudest)| urgency(&event) > urgency(loudest))
                {
                    sound = Some((spec, event));
                }
            }
        }
    }
    banners.sort_by_key(|banner| !banner.needs_you);
    Release {
        banner: summary(banners),
        sound,
    }
}

struct HeldBanner {
    needs_you: bool,
    title: String,
    body: String,
    standing: Option<Standing>,
    project: Option<String>,
}

impl HeldBanner {
    fn item(&self) -> Item {
        let standing = self.standing.as_ref();
        Item {
            title: self.title.clone(),
            text: happened(&self.body)
                .map(|line| line.trim_end_matches('.').to_string())
                .unwrap_or_default(),
            project: self.project.clone(),
            pane: standing.map(|s| s.pane.clone()),
            value: standing.map(|s| s.value.clone()),
            elsewhere: standing.is_some_and(|s| s.elsewhere),
        }
    }
}

/// What a banner says happened: its body's first line.
fn happened(body: &str) -> Option<&str> {
    body.lines().map(str::trim).find(|line| !line.is_empty())
}

fn summary(mut banners: Vec<HeldBanner>) -> Option<Summary> {
    let mut items: Vec<Item> = banners.iter().map(HeldBanner::item).collect();
    items.sort_by_key(|item| match item.value.as_deref() {
        Some(crate::status::STATUS_WAITING) => 0,
        Some(crate::status::STATUS_ERROR) => 1,
        _ => 2,
    });
    if banners.len() < 2 {
        let banner = banners.pop()?;
        return Some(Summary {
            title: banner.title,
            lines: banner.body.lines().map(str::to_string).collect(),
            standing: banner.standing,
            items,
        });
    }
    let mut lines: Vec<String> = banners
        .iter()
        .take(NAMED)
        .map(|banner| named(&banner.title, &banner.body))
        .collect();
    if banners.len() > NAMED {
        lines.push(format!("and {} more", banners.len() - NAMED));
    }
    Some(Summary {
        title: format!("{} notifications from quiet hours", banners.len()),
        lines,
        standing: None,
        items,
    })
}

fn named(title: &str, body: &str) -> String {
    let line = match happened(body) {
        Some(line) => format!("{title}: {line}"),
        None => title.to_string(),
    };
    crate::action_exec::clip(&line, NAMED_CHARS)
}

fn urgency(event: &str) -> u8 {
    match event {
        "waiting" => 2,
        "error" => 1,
        _ => 0,
    }
}

#[cfg(test)]
#[path = "held_tests.rs"]
mod tests;
