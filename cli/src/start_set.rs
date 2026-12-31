//! Which services a start brings up, and which profile a running project is on.

use crate::config::{Ctx, ResolvedProject};
use crate::sessions::Pane;
use serde::Deserialize;
use std::collections::{BTreeMap, BTreeSet};

/// What to start, in the words of the app's `start_project`.
#[derive(Debug, PartialEq)]
pub enum Pick {
    /// What a start without a profile takes.
    Default,
    Profile(String),
    Services(Vec<String>),
}

impl Pick {
    pub fn of(profile: Option<&str>) -> Self {
        profile.map_or(Pick::Default, |name| Pick::Profile(name.to_string()))
    }

    pub fn profile(&self) -> Option<&str> {
        match self {
            Pick::Profile(name) => Some(name),
            _ => None,
        }
    }

    /// The services it starts, those they depend on included.
    pub fn services(&self, project: &ResolvedProject) -> BTreeSet<String> {
        let all = || project.services.iter().map(|s| s.name.clone()).collect();
        let named = |name: &str| project.profiles.get(name).cloned().unwrap_or_else(all);
        let mut left = match self {
            Pick::Default => named("default"),
            Pick::Profile(name) => named(name),
            Pick::Services(names) => names.clone(),
        };
        let mut picked = BTreeSet::new();
        while let Some(name) = left.pop() {
            let service = project.services.iter().find(|s| s.name == name);
            if let Some(service) = service.filter(|_| !picked.contains(&name)) {
                left.extend(service.depends_on.iter().cloned());
                picked.insert(name);
            }
        }
        picked
    }
}

/// The services a session has, by how they stand.
#[derive(Debug, Default, PartialEq)]
pub struct Up {
    /// Running, or held back until one they depend on is ready.
    pub running: BTreeSet<String>,
    /// Their command ended, or was stopped in place.
    pub ended: BTreeSet<String>,
}

impl Up {
    pub fn of(panes: &[Pane]) -> Self {
        let (ended, running) = panes
            .iter()
            .filter(|pane| !pane.service.is_empty())
            .partition::<Vec<&Pane>, _>(|pane| pane.ended && pane.has_run());
        let names =
            |panes: Vec<&Pane>| panes.into_iter().map(|pane| pane.service.clone()).collect();
        Up {
            running: names(running),
            ended: names(ended),
        }
    }

    pub fn all(&self) -> BTreeSet<String> {
        self.running.union(&self.ended).cloned().collect()
    }
}

/// The profile each project last started with, as the app keeps it.
#[derive(Deserialize, Default)]
struct Last {
    #[serde(default)]
    name: String,
}

fn last_profile(ctx: &Ctx, project: &str) -> Option<String> {
    let text = std::fs::read_to_string(ctx.lpm_dir.join("last-profiles.json")).ok()?;
    let mut all: BTreeMap<String, Last> = serde_json::from_str(&text).ok()?;
    all.remove(project).map(|last| last.name)
}

/// What brings `up` back: the profile the project last started with when that is
/// what runs, else a profile with the same services, else those services.
pub fn ran_with(ctx: &Ctx, project: &ResolvedProject, up: &Up) -> Pick {
    let runs = up.all();
    let last = last_profile(ctx, &project.file_name)
        .filter(|name| project.profiles.contains_key(name))
        .map(Pick::Profile);
    last.into_iter()
        .chain([Pick::Default])
        .chain(project.profiles.keys().cloned().map(Pick::Profile))
        .find(|pick| pick.services(project) == runs)
        .unwrap_or_else(|| Pick::Services(runs.into_iter().collect()))
}

#[cfg(test)]
pub mod tests {
    use super::*;
    use serde_json::json;

    const SHOP: &str = "root: /x\nservices:\n  web:\n    cmd: a\n    port: 24000\n    dependsOn: [api]\n  api:\n    cmd: b\n    port: 24010\n  worker: c\nprofiles:\n  backend: [api, worker]\n  front: [web]\n  site: [web, api]\n";

    pub fn shop() -> (tempfile::TempDir, Ctx, ResolvedProject) {
        let dir = tempfile::tempdir().unwrap();
        let ctx = Ctx {
            lpm_dir: dir.path().to_path_buf(),
            socket_override: None,
        };
        std::fs::create_dir_all(ctx.projects_dir()).unwrap();
        std::fs::write(ctx.project_path("shop"), SHOP).unwrap();
        let project = crate::config::resolve_project(&ctx, "shop").unwrap();
        (dir, ctx, project)
    }

    pub fn names(names: &[&str]) -> BTreeSet<String> {
        names.iter().map(|name| name.to_string()).collect()
    }

    #[test]
    fn a_start_takes_the_profiles_services_and_what_they_depend_on() {
        let (_dir, _ctx, shop) = shop();
        assert_eq!(
            Pick::Default.services(&shop),
            names(&["api", "web", "worker"])
        );
        assert_eq!(
            Pick::of(Some("front")).services(&shop),
            names(&["api", "web"])
        );
        assert_eq!(
            Pick::Services(vec!["worker".into()]).services(&shop),
            names(&["worker"])
        );
    }

    #[test]
    fn a_restart_finds_the_profile_that_runs() {
        let (dir, ctx, shop) = shop();
        let runs = |services: &[&str]| {
            let up = Up {
                running: names(services),
                ended: BTreeSet::new(),
            };
            ran_with(&ctx, &shop, &up)
        };
        assert_eq!(runs(&["api", "web", "worker"]), Pick::Default);
        assert_eq!(runs(&["api", "worker"]), Pick::Profile("backend".into()));
        assert_eq!(runs(&["worker"]), Pick::Services(vec!["worker".into()]));

        assert_eq!(runs(&["api", "web"]), Pick::Profile("front".into()));
        let last = json!({"shop": {"name": "site", "services": ["web", "api"]}});
        std::fs::write(dir.path().join("last-profiles.json"), last.to_string()).unwrap();
        assert_eq!(runs(&["api", "web"]), Pick::Profile("site".into()));
        assert_eq!(runs(&["api", "worker"]), Pick::Profile("backend".into()));
    }

    #[test]
    fn a_service_held_back_for_another_has_not_ended() {
        let panes: Vec<Pane> = serde_json::from_value(json!([
            {"id": "%1", "service": "api", "started": 5},
            {"id": "%2", "service": "web", "ended": true},
            {"id": "%3", "service": "worker", "ended": true, "code": 1, "started": 5},
            {"id": "%4", "service": "mail", "ended": true, "started": 5},
            {"id": "%5"},
        ]))
        .unwrap();
        let up = Up::of(&panes);
        assert_eq!(up.running, names(&["api", "web"]));
        assert_eq!(up.ended, names(&["mail", "worker"]));
    }
}
