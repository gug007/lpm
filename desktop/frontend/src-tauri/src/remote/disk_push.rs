//! What automatic cleanup freed, and that this computer's disk is getting full,
//! on the phones that want to know. Cleaning stays on the computer.
use super::{mac_alert, RemoteHub};
use crate::rt::AppHandle;
use tauri::Manager;

/// One for both, so what was freed takes the place of the disk being full.
const KEY: &str = "disk";

fn cleaned_title(machine: &str, title: &str) -> String {
    format!("{title} on {machine}")
}

fn low_words(machine: &str, said: &str, could_go: &str) -> (String, String) {
    (
        format!("{machine} is low on disk space"),
        format!(
            "{said} Open Disk space there to clean up about {could_go} that comes back by itself."
        ),
    )
}

/// `title` and `body` as this computer's own banner has them.
pub(crate) fn push_disk_cleaned(app: &AppHandle, title: &str, body: &str) {
    let title = cleaned_title(&crate::sys::machine_name(), title);
    send(app, &title, body);
}

/// `said` is how much is free, when that runs out and what grew.
pub(crate) fn push_disk_low(app: &AppHandle, said: &str, could_go: &str) {
    let (title, body) = low_words(&crate::sys::machine_name(), said, could_go);
    send(app, &title, &body);
}

fn send(app: &AppHandle, title: &str, body: &str) {
    let Some(hub) = app.try_state::<RemoteHub>() else {
        return;
    };
    mac_alert::send(
        hub.inner(),
        KEY,
        |device| device.push_disk,
        |server_id, ts| mac_alert::words(server_id, KEY, title, body, ts),
    );
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn both_say_which_computer_it_is() {
        assert_eq!(
            cleaned_title("Studio", "Freed 12.4 GB"),
            "Freed 12.4 GB on Studio"
        );
        let (title, body) = low_words("Studio", "21 GB is free.", "45 GB");
        assert_eq!(title, "Studio is low on disk space");
        assert_eq!(
            body,
            "21 GB is free. Open Disk space there to clean up about 45 GB that comes back by itself."
        );
    }
}
