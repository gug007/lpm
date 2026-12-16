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
            News::Banner { title, body } => banners.push((needs_you, title, body, item.standing)),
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
    banners.sort_by_key(|(needs_you, ..)| !needs_you);
    Release {
        banner: summary(banners),
        sound,
    }
}

type Banner = (bool, String, String, Option<Standing>);

fn summary(mut banners: Vec<Banner>) -> Option<Summary> {
    if banners.len() < 2 {
        let (_, title, body, standing) = banners.pop()?;
        return Some(Summary {
            title,
            lines: body.lines().map(str::to_string).collect(),
            standing,
        });
    }
    let mut lines: Vec<String> = banners
        .iter()
        .take(NAMED)
        .map(|(_, title, body, _)| named(title, body))
        .collect();
    if banners.len() > NAMED {
        lines.push(format!("and {} more", banners.len() - NAMED));
    }
    Some(Summary {
        title: format!("{} notifications from quiet hours", banners.len()),
        lines,
        standing: None,
    })
}

fn named(title: &str, body: &str) -> String {
    let line = match body.lines().map(str::trim).find(|l| !l.is_empty()) {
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
