//! Each copy's own ports in the app: moving a project's resolved services onto
//! them (config.rs to_project_info / spawn_info), what a service starts with,
//! each copy's slot, and the switch on the original. The math is copyports.rs,
//! which the CLI shares.
use crate::config::{self, ServiceFull};
use crate::copyports::{self, Shift};
use serde_norway::Value as Yaml;
use std::collections::{BTreeMap, HashSet};
use std::sync::Mutex;
use std::time::SystemTime;
use tauri::{AppHandle, Emitter};

/// Services whose port the project's own file sets: a copy keeps those where
/// they are, the way it keeps anything else it overrides.
pub(crate) fn pinned(own: &BTreeMap<String, ServiceFull>) -> HashSet<String> {
    own.iter()
        .filter(|(_, svc)| svc.port != 0)
        .map(|(name, _)| name.clone())
        .collect()
}

/// The services that moved: each one's port as the config writes it, and the
/// original's ports mapped to this copy's.
#[derive(Default)]
pub(crate) struct Moved {
    base: BTreeMap<String, i64>,
    ports: BTreeMap<i64, i64>,
}

impl Moved {
    pub(crate) fn base_of(&self, service: &str) -> Option<i64> {
        self.base.get(service).copied()
    }
}

pub(crate) fn move_services(
    shift: Option<Shift>,
    services: &mut BTreeMap<String, ServiceFull>,
    pinned: &HashSet<String>,
) -> Moved {
    let mut moved = Moved::default();
    let Some(shift) = shift.filter(|s| s.offset > 0) else {
        return moved;
    };
    for (name, svc) in services.iter_mut() {
        let to = shift.port(svc.port);
        if pinned.contains(name) || to == svc.port {
            continue;
        }
        moved.base.insert(name.clone(), svc.port);
        moved.ports.insert(svc.port, to);
        svc.port = to;
    }
    moved
}

/// What each service starts with once copies have their own ports: its ports
/// in its env (copyports::launch_env), and a ready check that names one of the
/// original's ports pointed at this copy's. Only the start path asks for this,
/// so the service editor never reads these back into the config.
pub(crate) fn launch(
    shift: Option<Shift>,
    moved: &Moved,
    services: &mut BTreeMap<String, ServiceFull>,
) {
    let Some(shift) = shift else {
        return;
    };
    let ports: BTreeMap<String, i64> = services
        .iter()
        .map(|(name, svc)| (name.clone(), svc.port))
        .collect();
    for svc in services.values_mut() {
        copyports::launch_env(&mut svc.env, Some(svc.port), &ports, &moved.ports, shift);
        if moved.ports.is_empty() {
            continue;
        }
        if let Some(ready) = &svc.ready {
            svc.ready = Some(ready.moved(
                |port| moved.ports.get(&port).copied(),
                |url| copyports::move_url(url, &moved.ports),
            ));
        }
    }
}

/// The phone may send `setCopyPorts`.
pub const PHONE_FEATURE: &str = "copyPorts";

static SLOTS: Mutex<()> = Mutex::new(());

/// Runs `write` with the lowest slot no other copy of `original` holds. Copies
/// are made side by side ("Run in duplicates"), so no other copy can take the
/// same slot until `write` has put it in the new copy's file.
pub(crate) fn with_free_slot<T>(original: &str, write: impl FnOnce(i64) -> T) -> T {
    let _held = SLOTS.lock().unwrap_or_else(|e| e.into_inner());
    write(free_slot(original))
}

fn free_slot(original: &str) -> i64 {
    let copies = config::duplicates_of(original).unwrap_or_default();
    copyports::free_slot(
        copies
            .iter()
            .filter_map(|copy| config::peek_copy_slot(copy)),
    )
}

/// Gives a copy made before it had a slot one, in the order the copies were made.
fn fill_slots(original: &str) {
    let mut copies = config::duplicates_of(original).unwrap_or_default();
    copies.sort_by_key(|copy| made_at(copy));
    for copy in copies {
        let _held = SLOTS.lock().unwrap_or_else(|e| e.into_inner());
        if config::peek_copy_slot(&copy).is_some() {
            continue;
        }
        let slot = free_slot(original);
        let _ = config::edit_project_yaml(&copy, |doc| set_key(doc, "copySlot", Some(slot.into())));
    }
}

fn made_at(name: &str) -> SystemTime {
    std::fs::metadata(config::project_path(name))
        .and_then(|m| m.created().or_else(|_| m.modified()))
        .unwrap_or(SystemTime::UNIX_EPOCH)
}

fn set_key(doc: &mut Yaml, key: &str, value: Option<Yaml>) -> Result<bool, String> {
    let map = doc
        .as_mapping_mut()
        .ok_or_else(|| "The config file isn't valid.".to_string())?;
    if map.get(key) == value.as_ref() {
        return Ok(false);
    }
    match value {
        Some(v) => {
            map.insert(key.into(), v);
        }
        None => {
            map.shift_remove(key);
        }
    }
    Ok(true)
}

/// What `copyPorts` is written as: true for the usual step, else the step.
fn copy_ports_value(step: Option<i64>) -> Result<Option<Yaml>, String> {
    match step {
        None => Ok(None),
        Some(copyports::DEFAULT_STEP) => Ok(Some(Yaml::Bool(true))),
        Some(step) if copyports::step_of(Some(&step.into())).is_some() => Ok(Some(step.into())),
        Some(step) => Err(format!("{step} can't be a step between copies' ports")),
    }
}

/// Gives every copy of a project its own ports (`step` apart), or puts them all
/// back on the original's (None). `name` may be any copy: the choice is the
/// original's. Turning it on numbers the copies made before.
#[tauri::command(async)]
pub fn set_copy_ports(app: AppHandle, name: String, step: Option<i64>) -> Result<(), String> {
    config::validate_name(&name)?;
    let original = config::peek_parent(&name).unwrap_or(name);
    let value = copy_ports_value(step)?;
    let changed = config::edit_project_yaml(&original, |doc| set_key(doc, "copyPorts", value))?;
    if step.is_some() {
        fill_slots(&original);
    }
    if changed {
        let _ = app.emit("projects-changed", ());
    }
    Ok(())
}

#[cfg(test)]
#[path = "copyports_app_tests.rs"]
mod tests;
