// "Use My Chrome" on a request whose site turned the agent browser away, as
// Google does: the project moves to the person's own Chrome, where the site
// opens for them. Chrome needs the lpm extension for that. Without it the card
// keeps waiting while they add it.
use super::approval::{self, Decision, From};
use crate::agentbrowser;
use crate::rt::AppHandle;

pub(super) const SET_UP: &str =
    "Add the lpm extension to your Chrome, then press Use My Chrome again.";

/// True once the site is open in the person's Chrome, false when the extension
/// has to be added first.
#[tauri::command(async)]
pub fn signin_my_chrome(app: AppHandle, id: String) -> Result<bool, String> {
    let req = approval::own_requests()
        .into_iter()
        .find(|r| r.id == id && r.turned_away)
        .ok_or("that request is gone")?;
    if !agentbrowser::chrome_connected()? {
        approval::decide(&app, &id, Decision::SettingUpChrome, From::Mac)?;
        return Ok(false);
    }
    agentbrowser::act(&req.project, "use", "", "my-chrome")?;
    crate::logins::commands::changed(&app, &req.project);
    approval::decide(&app, &id, Decision::MyChrome, From::Mac)?;
    Ok(true)
}
