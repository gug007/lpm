// "Never for billing.stripe.com" on a sign-in request: this project's agents,
// its copies' included, are turned down for that site at once, with no card,
// until the person lifts it on the Browser & sign-ins page.
use super::{commands, sites};
use crate::rt::AppHandle;
use crate::session_memory_scope::valid_owner;

pub fn holds(project: &str, site: &str) -> bool {
    valid_owner(project).is_some_and(|owner| {
        let sites = sites::read(&owner);
        sites.iter().any(|s| s.site == site && s.never)
    })
}

pub fn set(project: &str, site: &str, never: bool) {
    if let Some(owner) = valid_owner(project) {
        sites::change(&owner, site, never, |s| s.never = never);
    }
}

/// "Let agents ask again" on the site's row.
#[tauri::command(async)]
pub fn site_ask_again(app: AppHandle, project: String, site: String) {
    set(&project, &site, false);
    commands::changed(&app, &project);
}

#[cfg(test)]
#[path = "never_tests.rs"]
mod tests;
