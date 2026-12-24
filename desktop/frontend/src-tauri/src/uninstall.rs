// "Remove app" in Settings — app self-removal. Cleans up everything lpm
// installed outside its own bundle (agent skills, the CLI symlink, Claude and
// Codex hooks, the status line, Open at login), stops running projects, then
// hands off to a detached script that optionally deletes ~/.lpm and moves the
// .app to the Trash once this process has exited. Data removal happens
// post-exit so the shutdown handlers can't recreate files behind it.
//
// On Linux and Windows the app itself belongs to its installer (package
// manager, AppImage file, Windows Apps settings), so "Remove" runs the same
// cleanup, leaves the app and ~/.lpm in place, and says where to finish.
use crate::rt::AppHandle;
use tauri::State;

#[cfg(target_os = "macos")]
fn applescript_escape(s: &str) -> String {
    s.replace('\\', "\\\\").replace('"', "\\\"")
}

/// The detached post-exit script: wait for this pid to die, optionally delete
/// the data dir, then move the .app to the Trash via Finder.
#[cfg(target_os = "macos")]
fn cleanup_script(pid: u32, app_path: &str, data_dir: Option<&str>) -> String {
    let data_rm = data_dir
        .map(|d| format!("rm -rf {}; ", crate::updates::shell_quote(d)))
        .unwrap_or_default();
    let trash = format!(
        "osascript -e {}",
        crate::updates::shell_quote(&format!(
            "tell application \"Finder\" to delete POSIX file \"{}\"",
            applescript_escape(app_path)
        ))
    );
    format!("while kill -0 {pid} 2>/dev/null; do sleep 0.2; done; sleep 0.5; {data_rm}{trash}")
}

/// Returns Err even after a clean sweep: the message is where to finish.
#[cfg(not(target_os = "macos"))]
#[tauri::command(async)]
pub fn uninstall_app(
    app: AppHandle,
    state: State<'_, crate::services::ServiceState>,
    remove_data: bool,
) -> Result<(), String> {
    let _ = remove_data;
    if crate::sys::headless() {
        return Err("Remove this host the way you installed it.".into());
    }
    if crate::updates::current_version() == "dev" {
        return Err("Removing the app isn't available in development builds.".into());
    }
    let _ = crate::services::stop_all(app, state);
    remove_footprint();
    Err(FINISH_REMOVAL.into())
}

/// Everything lpm wrote outside its own install, best effort: the agent hooks
/// and status line, the memory hook, agent skills, the CLI on PATH and the
/// Open at login entry.
#[cfg(not(target_os = "macos"))]
pub fn remove_footprint() {
    let _ = crate::hooks::remove_agent_hooks_for_uninstall();
    let _ = crate::session_memory::remove_for_uninstall();
    let _ = crate::skill_install::remove_agent_skills();
    let _ = crate::cli_install::remove_managed_symlink();
    let _ = crate::loginitem::remove_for_uninstall();
}

#[cfg(windows)]
const FINISH_REMOVAL: &str = "lpm's command line tool, agent skills and hooks are removed. To finish, uninstall lpm in Settings > Apps > Installed apps. Your lpm settings are kept.";

#[cfg(all(unix, not(target_os = "macos")))]
const FINISH_REMOVAL: &str = "lpm's command line tool, agent skills and hooks are removed. To finish, uninstall lpm with your package manager or delete the AppImage. Your settings in ~/.lpm are kept.";

#[cfg(target_os = "macos")]
#[tauri::command(async)]
pub fn uninstall_app(
    app: AppHandle,
    state: State<'_, crate::services::ServiceState>,
    remove_data: bool,
) -> Result<(), String> {
    // No enclosing .app in dev — bail before touching anything.
    if crate::updates::current_version() == "dev" {
        return Err("Removing the app isn't available in development builds.".into());
    }
    let app_path = crate::updates::app_bundle_path()?;

    // Best-effort cleanup: a failed step (e.g. cancelled admin prompt for the
    // CLI symlink) must not leave the user with a half-working install, so the
    // removal proceeds regardless.
    let _ = crate::services::stop_all(app.clone(), state);
    let _ = crate::hooks::remove_agent_hooks_for_uninstall();
    let _ = crate::session_memory::remove_for_uninstall();
    let _ = crate::skill_install::remove_agent_skills();
    let _ = crate::cli_install::remove_managed_symlink();
    let _ = crate::linkhelper_agent::remove_for_uninstall();
    let _ = crate::loginitem::remove_for_uninstall();

    let data_dir = remove_data.then(|| crate::config::lpm_dir());
    let script = cleanup_script(
        std::process::id(),
        &app_path.to_string_lossy(),
        data_dir.as_ref().map(|d| d.to_string_lossy()).as_deref(),
    );
    crate::updates::spawn_detached_bash(&script)?;

    // Resolve the invoke first, then exit through the normal shutdown path so
    // tunnels, forwarders, and peer threads are torn down. The terminal host
    // ends with its terminals: nothing would be left to reach it, its socket
    // gone with the data.
    std::thread::spawn(move || {
        std::thread::sleep(std::time::Duration::from_millis(600));
        crate::termkeep::decide(false);
        crate::termclient::retire();
        app.exit(0);
    });
    Ok(())
}

#[cfg(all(test, target_os = "macos"))]
mod tests {
    use super::*;

    #[test]
    fn script_waits_then_trashes() {
        let s = cleanup_script(123, "/Applications/lpm.app", None);
        assert!(s.starts_with("while kill -0 123 2>/dev/null; do sleep 0.2; done;"));
        assert!(!s.contains("rm -rf"));
        assert!(s.contains(
            r#"'tell application "Finder" to delete POSIX file "/Applications/lpm.app"'"#
        ));
    }

    #[test]
    fn script_removes_data_dir_before_trashing() {
        let s = cleanup_script(1, "/Applications/lpm.app", Some("/Users/x/.lpm"));
        let rm = s.find("rm -rf '/Users/x/.lpm'").expect("data rm present");
        let trash = s.find("osascript").expect("trash present");
        assert!(rm < trash);
    }

    #[test]
    fn applescript_escape_quotes() {
        assert_eq!(applescript_escape(r#"a"b\c"#), r#"a\"b\\c"#);
    }
}
