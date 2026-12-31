//! The packages a Start installs before the services run, as lpm cleaned them to free
//! space: which command, since when, and what cleaning them freed. The window shows it
//! above the project until its services start.
use crate::disk::history;
use crate::rt::AppHandle;
use serde::Serialize;
use std::collections::BTreeMap;
use std::path::Path;
use std::sync::{Mutex, MutexGuard, PoisonError};
use tauri::Emitter;

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct Installing {
    /// "pnpm install".
    pub(crate) command: String,
    /// In milliseconds.
    started_at: u64,
    /// Unset when the cleanup is too long ago to be listed.
    #[serde(skip_serializing_if = "Option::is_none")]
    cleaned: Option<Cleaned>,
}

#[derive(Clone, Copy, Debug, PartialEq, Serialize)]
pub(crate) struct Cleaned {
    /// Unix seconds.
    pub at: u64,
    pub freed: u64,
}

static NOW: Mutex<BTreeMap<String, Installing>> = Mutex::new(BTreeMap::new());

fn now() -> MutexGuard<'static, BTreeMap<String, Installing>> {
    NOW.lock().unwrap_or_else(PoisonError::into_inner)
}

/// What `project`'s Start installs now, if anything.
pub(crate) fn of(project: &str) -> Option<Installing> {
    now().get(project).cloned()
}

/// One Start's installs, shown from the first command until this is dropped.
pub(crate) struct Installs<'a> {
    project: String,
    cleaned: Box<dyn Fn() -> Option<Cleaned>>,
    changed: Box<dyn Fn() + 'a>,
}

impl<'a> Installs<'a> {
    pub(crate) fn of(app: &'a AppHandle, project: &str) -> Self {
        Installs {
            project: project.into(),
            cleaned: {
                let project = project.to_string();
                Box::new(move || {
                    history::last_packages(&crate::config::project_display_name(&project))
                })
            },
            changed: Box::new(|| {
                let _ = app.emit("projects-changed", ());
            }),
        }
    }

    pub(crate) fn run(&self, root: &Path, command: &str) -> Result<(), String> {
        self.show(command);
        crate::projects_crud::run_install_command(root, command)
    }

    fn show(&self, command: &str) {
        let installing = Installing {
            command: without_settings(command).into(),
            started_at: crate::gitscratch::now_ms(),
            cleaned: (self.cleaned)(),
        };
        now().insert(self.project.clone(), installing);
        (self.changed)();
    }
}

impl Drop for Installs<'_> {
    fn drop(&mut self) {
        if now().remove(&self.project).is_some() {
            (self.changed)();
        }
    }
}

/// "poetry install" from "POETRY_VIRTUALENVS_IN_PROJECT=true poetry install".
fn without_settings(command: &str) -> &str {
    let mut left = command;
    while let Some((first, rest)) = left.split_once(' ') {
        if !first.contains('=') {
            break;
        }
        left = rest;
    }
    left
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::cell::Cell;

    #[test]
    fn an_install_is_shown_until_the_start_is_over() {
        let told = Cell::new(0);
        let cleaned = Some(Cleaned { at: 5, freed: 7 });
        let installs = Installs {
            project: "start-installs-web".into(),
            cleaned: Box::new(move || cleaned),
            changed: Box::new(|| told.set(told.get() + 1)),
        };
        assert_eq!(of("start-installs-web"), None);
        installs.show("pnpm install");
        installs.show("POETRY_VIRTUALENVS_IN_PROJECT=true poetry install --all-extras");
        let shown = of("start-installs-web").unwrap();
        assert_eq!(shown.command, "poetry install --all-extras");
        assert_eq!(shown.cleaned, cleaned);
        drop(installs);
        assert_eq!(of("start-installs-web"), None);
        assert_eq!(told.get(), 3);
    }

    #[test]
    fn a_start_that_installs_nothing_shows_nothing() {
        let told = Cell::new(0);
        drop(Installs {
            project: "start-installs-api".into(),
            cleaned: Box::new(|| None),
            changed: Box::new(|| told.set(told.get() + 1)),
        });
        assert_eq!(told.get(), 0);
    }
}
