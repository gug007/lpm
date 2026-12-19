// The desktop's screenshot portal (xdg-desktop-portal), which GNOME, KDE and
// the wlroots desktops each answer with their own screenshot tool, on X11 and
// Wayland alike. It saves the shot where the desktop keeps them; a copy goes
// with the report.
use std::collections::HashMap;
use std::path::{Path, PathBuf};

use zbus::blocking::{Connection, Proxy};
use zbus::zvariant::{OwnedObjectPath, OwnedValue, Value};

const DESKTOP: &str = "org.freedesktop.portal.Desktop";
const PORTAL: &str = "/org/freedesktop/portal/desktop";

fn failed(e: zbus::Error) -> String {
    format!("Couldn't ask the desktop for a screenshot ({e}). Attach one with A file… instead.")
}

pub(super) fn capture(path: &Path) -> Result<(), String> {
    let bus = Connection::session().map_err(failed)?;
    let token = format!("lpm{}", uuid::Uuid::new_v4().simple());
    let sender = bus
        .unique_name()
        .map(|n| n.trim_start_matches(':').replace('.', "_"))
        .ok_or("Couldn't ask the desktop for a screenshot. Attach one with A file… instead.")?;
    // The answer comes as a signal on a request of our own naming, so it's
    // listened for before asking: a quick answer is never missed.
    let request = Proxy::new(
        &bus,
        DESKTOP,
        format!("{PORTAL}/request/{sender}/{token}"),
        "org.freedesktop.portal.Request",
    )
    .map_err(failed)?;
    let mut answers = request.receive_signal("Response").map_err(failed)?;
    let screenshot =
        Proxy::new(&bus, DESKTOP, PORTAL, "org.freedesktop.portal.Screenshot").map_err(failed)?;
    let options = HashMap::from([
        ("handle_token", Value::from(token.as_str())),
        ("interactive", Value::from(true)),
    ]);
    let _: OwnedObjectPath = screenshot
        .call("Screenshot", &("", options))
        .map_err(failed)?;
    let answer = answers
        .next()
        .ok_or("The desktop never answered the screenshot request.")?;
    let (code, results): (u32, HashMap<String, OwnedValue>) =
        answer.body().deserialize().map_err(failed)?;
    if code != 0 {
        return Ok(());
    }
    let saved = results
        .get("uri")
        .and_then(|uri| <&str>::try_from(&**uri).ok())
        .and_then(file_path)
        .ok_or("The desktop's screenshot came back without a file.")?;
    std::fs::copy(&saved, path)
        .map(|_| ())
        .map_err(|e| format!("Couldn't copy the screenshot: {e}"))
}

fn file_path(uri: &str) -> Option<PathBuf> {
    reqwest::Url::parse(uri).ok()?.to_file_path().ok()
}
