//! Files of this computer put into a folder of a project on a paired one, from
//! its Files tab. Sent in the pieces any upload takes (peeruploadrun.rs); the
//! host puts the finished file in place (fileput.rs).

use crate::peerclient::PeerClientHub;
use crate::peeruploadrun::{progress, send_in_pieces};
use crate::rt::AppHandle;
use crate::sys::MACHINE;
use crate::upload::basename;
use serde_json::json;
use std::path::Path;
use std::time::Duration;
use tauri::State;

/// The host may have a whole upload to copy onto another disk.
const PUT_TIMEOUT: Duration = Duration::from_secs(120);

/// Send the local file `path` to `rel` under `root`, the host's own path of a
/// project there. A file already there stays unless `replace` is set. `token`
/// stamps every `peer-upload-progress` event of this transfer.
#[tauri::command]
#[allow(clippy::too_many_arguments)]
pub async fn peer_put_file(
    app: AppHandle,
    hub: State<'_, PeerClientHub>,
    slug: String,
    root: String,
    rel: String,
    path: String,
    replace: bool,
    token: String,
) -> Result<(), String> {
    let hub = hub.inner().clone();
    tauri::async_runtime::spawn_blocking(move || {
        let local = crate::config::expand_home(&path);
        let name = basename(&local);
        let meta = std::fs::metadata(&local).map_err(|e| format!("could not read {name}: {e}"))?;
        if meta.is_dir() {
            return Err(format!(
                "{name} is a folder. Upload the files in it instead."
            ));
        }
        if !hub.supports_file_put(&slug) {
            return Err(format!(
                "update lpm on the other {MACHINE} to upload files to it"
            ));
        }
        send_in_pieces(
            &hub,
            &slug,
            Path::new(&local),
            &name,
            json!({ "t": "uploadPut", "root": root, "rel": rel, "replace": replace }),
            PUT_TIMEOUT,
            |sent, total| progress(&app, &token, &name, sent, total),
        )
        .map(drop)
    })
    .await
    .map_err(|e| e.to_string())?
}
