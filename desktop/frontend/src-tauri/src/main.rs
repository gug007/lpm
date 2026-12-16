// Prevents an extra console window on Windows in release — harmless on macOS.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    lpm_desktop_lib::answer_askpass_if_asked();
    lpm_desktop_lib::forget_inherited_tab();
    lpm_desktop_lib::raise_open_file_limit();
    // The session daemon is this same binary under a flag, so it can never
    // drift from the app's idea of the protocol and there is no second
    // executable to install or sign. It has to be decided here, before any of
    // the app starts: the daemon forks itself into its own session, and fork in
    // a process that has already spawned threads copies only the caller.
    match std::env::args().nth(1).as_deref() {
        Some(lpm_desktop_lib::DAEMON_ARG) => lpm_desktop_lib::run_session_daemon(),
        // Terminal tabs, kept running across quits and updates the same way.
        Some(lpm_desktop_lib::TERMINAL_HOST_ARG) => lpm_desktop_lib::run_terminal_host(),
        // lpm Link's login helper: answers a paired phone while lpm is closed.
        Some(lpm_desktop_lib::LINK_HELPER_ARG) => lpm_desktop_lib::run_link_helper(),
        // Uninstall's "stop everything on this machine", which needs no app and
        // no CLI — the binary being removed can end its own work.
        Some(lpm_desktop_lib::STOP_SESSIONS_ARG) => {
            #[cfg(windows)]
            attach_parent_console();
            lpm_desktop_lib::stop_sessions_and_exit()
        }
        #[cfg(windows)]
        Some(lpm_desktop_lib::REMOVE_AGENT_HOOKS_ARG) => {
            lpm_desktop_lib::remove_agent_hooks_and_exit()
        }
        #[cfg(windows)]
        Some(lpm_desktop_lib::UNINSTALL_ARG) => lpm_desktop_lib::uninstall_and_exit(),
        _ => {}
    }
    lpm_desktop_lib::run();
}

// A windows-subsystem exe starts without a console, so the failure line would
// never reach the uninstaller's terminal; borrow the caller's console instead.
#[cfg(windows)]
fn attach_parent_console() {
    use windows_sys::Win32::System::Console::{AttachConsole, ATTACH_PARENT_PROCESS};
    unsafe {
        AttachConsole(ATTACH_PARENT_PROCESS);
    }
}
