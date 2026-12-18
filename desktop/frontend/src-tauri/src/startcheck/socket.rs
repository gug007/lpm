use crate::rt::AppHandle;
use crate::socketsrv::parse_options;

/// `check_start <project> [--profile=X]`: what `lpm start` warns about, as JSON.
pub fn cmd_check_start(args: &[String], app: &AppHandle) -> String {
    let (positional, options) = parse_options(args);
    let Some(project) = positional.first() else {
        return "ERROR: usage: check_start <project> [--profile=X]".into();
    };
    let profile = options.get("profile").cloned().unwrap_or_default();
    let found = super::check_start(app.clone(), project.clone(), profile).unwrap_or_default();
    serde_json::to_string(&found).unwrap_or_else(|_| "[]".into())
}
