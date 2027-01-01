//! Starts that leave some services off: what runs on their ports already is left
//! alone, and the services that need them start next to it.
use crate::config;
use crate::rt::AppHandle;
use crate::services::{do_set_service_running, do_start_with_services, ServiceState};
use tauri::State;

/// Starts `services`, or the profile's with none named, except `left_out`.
#[tauri::command(async)]
pub fn start_without(
    app: AppHandle,
    state: State<'_, ServiceState>,
    name: String,
    profile: String,
    services: Vec<String>,
    left_out: Vec<String>,
) -> Result<(), String> {
    let op = state.op_lock(&name);
    let _op = op.lock().unwrap();
    let info = config::spawn_info(&name)?;
    if services.is_empty() {
        let all: Vec<String> = info.services.keys().cloned().collect();
        let picked = config::services_for_profile(&info.profiles, &all, &profile);
        do_start_with_services(
            &app,
            &state,
            &name,
            kept(picked, &left_out, &name)?,
            &left_out,
        )?;
        crate::lastprofile::remember(&name, &profile, &info.profiles);
        return Ok(());
    }
    let services = kept(services, &left_out, &name)?;
    if !crate::sessions::session_exists(&info.session) {
        return do_start_with_services(&app, &state, &name, services, &left_out);
    }
    for service in &services {
        do_set_service_running(&app, &state, &name, service, true, &left_out)?;
    }
    Ok(())
}

fn kept(
    mut services: Vec<String>,
    left_out: &[String],
    project: &str,
) -> Result<Vec<String>, String> {
    services.retain(|s| !left_out.contains(s));
    if services.is_empty() {
        return Err(format!("no other services to start in {project:?}"));
    }
    Ok(services)
}

/// Starts exactly these services again, without the ones they need that were off.
pub(crate) fn start_again(
    app: &AppHandle,
    state: State<'_, ServiceState>,
    name: String,
    services: Vec<String>,
) -> Result<(), String> {
    let info = config::spawn_info(&name)?;
    let off = info
        .services
        .keys()
        .filter(|s| !services.contains(s))
        .cloned()
        .collect();
    start_without(app.clone(), state, name, String::new(), services, off)
}
