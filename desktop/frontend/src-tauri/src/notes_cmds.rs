// Notes + vault Tauri commands — port of desktop/notes.go's App methods.
//
// NotesState caches the vault key (one Keychain prompt per session) and an open
// Store+BlobStore per project. open() mirrors Go's lock-release-during-slow-open
// + retry-on-key-change so a large legacy-DB migration can't block other notes
// calls and a mid-open key import can't publish a stale store.
use crate::notes_blobs::BlobStore;
use crate::notes_store::{Attachment, Chat, Message, SearchHit, Store};
use crate::rt::AppHandle;
use crate::{config, vault};
use base64::engine::general_purpose::STANDARD as B64;
use base64::Engine;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::io::{Read, Write};
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};
use tauri::State;
use tauri_plugin_dialog::DialogExt;

const MAX_DROPPED_ATTACHMENT_BYTES: u64 = 100 * 1024 * 1024;

/// Attachment payload from the frontend. `data` is base64 (standard, padded);
/// bytes cross the IPC boundary as a string rather than a JSON byte array.
#[derive(Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct NotesAttachmentInput {
    pub name: String,
    pub mime_type: String,
    pub data: String,
}

impl NotesAttachmentInput {
    pub(crate) fn of(name: String, data: &[u8]) -> Self {
        Self {
            mime_type: mime_for(Path::new(&name), data),
            name,
            data: B64.encode(data),
        }
    }
}

struct NotesBundle {
    store: Store,
    blobs: BlobStore,
}

#[derive(Default)]
pub struct NotesState {
    inner: Mutex<NotesStateInner>,
}

#[derive(Default)]
struct NotesStateInner {
    key: Option<[u8; 32]>,
    stores: HashMap<String, Arc<NotesBundle>>,
}

impl NotesState {
    fn open(&self, project: &str) -> Result<Arc<NotesBundle>, String> {
        config::validate_name(project)?;
        // Retry covers the race where invalidate_key fires while we're opening:
        // we'd otherwise publish a store built with a stale key.
        for _ in 0..3 {
            let key_at_open = {
                let mut g = self.inner.lock().unwrap();
                if let Some(b) = g.stores.get(project) {
                    return Ok(b.clone());
                }
                if g.key.is_none() {
                    g.key = Some(vault::key().map_err(String::from)?);
                }
                g.key.unwrap()
            };

            // Opening runs migrations (seconds on a large legacy DB) — do it
            // outside the lock so an unrelated first-open can't block everyone.
            let dir = config::notes_dir(project);
            let store = Store::open(&dir, &key_at_open)?;
            let blobs = BlobStore::new(store.blobs_dir(), &key_at_open);
            let bundle = Arc::new(NotesBundle { store, blobs });

            let mut g = self.inner.lock().unwrap();
            if let Some(existing) = g.stores.get(project) {
                return Ok(existing.clone()); // another caller won the race
            }
            if g.key != Some(key_at_open) {
                continue; // key invalidated mid-open; rebuild with the fresh key
            }
            g.stores.insert(project.to_string(), bundle.clone());
            return Ok(bundle);
        }
        Err("notes: vault key invalidated repeatedly during open".into())
    }

    /// Drop the cached store and delete the on-disk notes for a removed
    /// project, so a future project reusing the name starts clean.
    pub fn purge(&self, project: &str) {
        self.inner.lock().unwrap().stores.remove(project);
        let _ = config::remove_dir_all_retry(&config::notes_dir(project));
    }

    /// Next access re-fetches from the Keychain; drops cached stores. Called
    /// after a key import.
    fn invalidate_key(&self) {
        let mut g = self.inner.lock().unwrap();
        g.key = None;
        g.stores.clear();
    }
}

// --- best-effort blob GC (failures tolerated; next sweep cleans up) ----------

fn gc_orphan_blobs(b: &NotesBundle, hashes: &[String]) {
    for h in hashes {
        if let Err(e) = b.blobs.delete(h) {
            eprintln!("warning: notes: delete orphan blob {h}: {e}");
        }
    }
}

fn sweep_unreferenced_blobs(b: &NotesBundle) {
    match b.store.all_attachment_hashes() {
        Ok(refs) => {
            if let Err(e) = b.blobs.gc(&refs) {
                eprintln!("warning: notes: blob sweep: {e}");
            }
        }
        Err(e) => eprintln!("warning: notes: list attachment refs: {e}"),
    }
}

/// Decode + store each attachment's bytes, preserving order. On error, blobs
/// written so far stay as orphans until the next delete GCs them (matches Go).
fn stash_attachments(
    b: &NotesBundle,
    inputs: &[NotesAttachmentInput],
) -> Result<Vec<Attachment>, String> {
    let mut out = Vec::with_capacity(inputs.len());
    for input in inputs {
        let raw = B64
            .decode(input.data.as_bytes())
            .map_err(|e| format!("notes: bad base64 for {:?}: {e}", input.name))?;
        let (hash, size) = b
            .blobs
            .put(&raw)
            .map_err(|e| format!("notes: store attachment {:?}: {e}", input.name))?;
        out.push(Attachment {
            hash,
            name: input.name.clone(),
            size,
            mime_type: input.mime_type.clone(),
        });
    }
    Ok(out)
}

// --- commands ----------------------------------------------------------------

#[tauri::command(async)]
pub fn notes_create_chat(
    state: State<'_, NotesState>,
    project: String,
    title: String,
) -> Result<Chat, String> {
    state.open(&project)?.store.create_chat(&title)
}

#[tauri::command(async)]
pub fn notes_list_chats(
    state: State<'_, NotesState>,
    project: String,
) -> Result<Vec<Chat>, String> {
    state.open(&project)?.store.list_chats()
}

#[tauri::command(async)]
pub fn notes_rename_chat(
    state: State<'_, NotesState>,
    project: String,
    chat_id: String,
    title: String,
) -> Result<(), String> {
    state.open(&project)?.store.rename_chat(&chat_id, &title)
}

#[tauri::command(async)]
pub fn notes_set_chat_pinned(
    state: State<'_, NotesState>,
    project: String,
    chat_id: String,
    pinned: bool,
) -> Result<(), String> {
    state
        .open(&project)?
        .store
        .set_chat_pinned(&chat_id, pinned)
}

#[tauri::command(async)]
pub fn notes_delete_chat(
    state: State<'_, NotesState>,
    project: String,
    chat_id: String,
) -> Result<(), String> {
    let b = state.open(&project)?;
    let orphans = b.store.delete_chat(&chat_id)?;
    gc_orphan_blobs(&b, &orphans);
    // Belt-and-suspenders sweep also clears pre-existing orphans (failed
    // AddMessage writes / prior chat-deletes whose blob removal errored).
    sweep_unreferenced_blobs(&b);
    Ok(())
}

#[tauri::command(async)]
pub fn notes_add_message(
    state: State<'_, NotesState>,
    project: String,
    chat_id: String,
    text: String,
    attachments: Vec<NotesAttachmentInput>,
) -> Result<Message, String> {
    let b = state.open(&project)?;
    // Reject up-front so a send to a deleted chat doesn't orphan ~100MB of
    // encrypted blobs before the insert fails.
    if !attachments.is_empty() && !b.store.chat_exists(&chat_id)? {
        return Err("sql: no rows in result set".into());
    }
    let att_meta = stash_attachments(&b, &attachments)?;
    b.store.add_message(&chat_id, &text, &att_meta)
}

#[tauri::command(async)]
pub fn notes_list_messages(
    state: State<'_, NotesState>,
    project: String,
    chat_id: String,
    limit: i64,
    before_id: String,
) -> Result<Vec<Message>, String> {
    state
        .open(&project)?
        .store
        .list_messages(&chat_id, limit, &before_id)
}

#[tauri::command(async)]
pub fn notes_edit_message(
    state: State<'_, NotesState>,
    project: String,
    id: String,
    text: String,
) -> Result<(), String> {
    state.open(&project)?.store.edit_message(&id, &text)
}

#[tauri::command(async)]
pub fn notes_delete_message(
    state: State<'_, NotesState>,
    project: String,
    id: String,
) -> Result<(), String> {
    let b = state.open(&project)?;
    let orphans = b.store.delete_message(&id)?;
    gc_orphan_blobs(&b, &orphans); // no full sweep here (matches Go asymmetry)
    Ok(())
}

#[tauri::command(async)]
pub fn notes_search(
    state: State<'_, NotesState>,
    project: String,
    query: String,
    limit: i64,
) -> Result<Vec<SearchHit>, String> {
    state.open(&project)?.store.search(&query, limit)
}

#[tauri::command(async)]
pub fn notes_read_attachment(
    state: State<'_, NotesState>,
    project: String,
    hash: String,
) -> Result<String, String> {
    let data = state.open(&project)?.blobs.read(&hash)?;
    Ok(B64.encode(data))
}

#[tauri::command]
pub async fn notes_save_attachment(
    app: AppHandle,
    state: State<'_, NotesState>,
    project: String,
    hash: String,
    name: String,
) -> Result<String, String> {
    let Some(dir) = pick_attachment_folder(app).await? else {
        return Ok(String::new());
    };
    let data = state.open(&project)?.blobs.read(&hash)?;
    write_attachment(&dir, &name, &data)
}

/// An attachment of a note on a paired machine, saved on this one: its bytes
/// (base64) came from there, and the folder is picked here, where the person is.
#[tauri::command]
pub async fn notes_save_attachment_data(
    app: AppHandle,
    name: String,
    data: String,
) -> Result<String, String> {
    let data = B64.decode(data.as_bytes()).map_err(|e| e.to_string())?;
    let Some(dir) = pick_attachment_folder(app).await? else {
        return Ok(String::new());
    };
    write_attachment(&dir, &name, &data)
}

/// Folder picker (native save dialog is flaky on newer macOS). None = cancel.
async fn pick_attachment_folder(app: AppHandle) -> Result<Option<PathBuf>, String> {
    crate::files::pick_path(app, |app| {
        app.dialog()
            .file()
            .set_title("Save attachment to folder")
            .blocking_pick_folder()
    })
    .await
}

fn write_attachment(dir: &Path, name: &str, data: &[u8]) -> Result<String, String> {
    // file_name() strips any path components in `name` (traversal guard); a
    // name from another Mac this platform can't hold is made legal.
    let base = Path::new(name)
        .file_name()
        .map(|s| crate::fsname::portable(&s.to_string_lossy()))
        .unwrap_or_else(|| name.to_string());
    let (path, mut file) = create_beside(dir, &base).map_err(|e| e.to_string())?;
    file.write_all(data).map_err(|e| e.to_string())?;
    Ok(path.to_string_lossy().into_owned())
}

/// A new file in `dir` called `name`, or `notes 2.txt` and onwards when that is
/// taken: whatever is already there isn't ours to replace.
pub(crate) fn create_beside(dir: &Path, name: &str) -> std::io::Result<(PathBuf, std::fs::File)> {
    let named = Path::new(name);
    let stem = named.file_stem().unwrap_or_default().to_string_lossy();
    let ext = named
        .extension()
        .map(|e| format!(".{}", e.to_string_lossy()))
        .unwrap_or_default();
    let mut path = dir.join(name);
    let mut n = 2;
    loop {
        let made = std::fs::OpenOptions::new()
            .write(true)
            .create_new(true)
            .open(&path);
        match made {
            Ok(file) => return Ok((path, file)),
            Err(_) if path.symlink_metadata().is_ok() => {}
            Err(e) => return Err(e),
        }
        path = dir.join(format!("{stem} {n}{ext}"));
        n += 1;
    }
}

/// A file on a paired machine is read from here (peerread.rs), so its size
/// isn't held to one frame of the peer connection.
#[tauri::command]
pub async fn notes_read_file_as_input(
    hub: State<'_, crate::peerclient::PeerClientHub>,
    path: String,
    max_bytes: Option<u64>,
) -> Result<NotesAttachmentInput, String> {
    let hub = hub.inner().clone();
    tauri::async_runtime::spawn_blocking(move || {
        let cap = max_bytes
            .unwrap_or(MAX_DROPPED_ATTACHMENT_BYTES)
            .min(MAX_DROPPED_ATTACHMENT_BYTES);
        match crate::mediapeer::split_peer_path(&path) {
            Some((slug, host_path)) => {
                let (name, data) = crate::peerread::read_whole(&hub, slug, host_path, cap)?;
                Ok(NotesAttachmentInput::of(name, &data))
            }
            None => read_file_as_input(&path, cap),
        }
    })
    .await
    .map_err(|e| e.to_string())?
}

fn read_file_as_input(path: &str, cap: u64) -> Result<NotesAttachmentInput, String> {
    let expanded = config::expand_home(path);
    let p = Path::new(&expanded);
    let meta = std::fs::metadata(p).map_err(|e| e.to_string())?;
    let name = p
        .file_name()
        .map(|s| s.to_string_lossy().into_owned())
        .unwrap_or_default();
    if meta.is_dir() {
        return Err(format!("{name} is a directory"));
    }
    if meta.len() > cap {
        return Err(format!("{name} exceeds {}MB limit", cap / (1024 * 1024)));
    }
    let data = read_file_capped(p, cap)?;
    Ok(NotesAttachmentInput::of(name, &data))
}

#[tauri::command]
pub async fn vault_export_key(
    app: AppHandle,
    _state: State<'_, NotesState>,
    passphrase: String,
) -> Result<String, String> {
    let Some(dir) = crate::files::pick_path(app, |app| {
        app.dialog()
            .file()
            .set_title("Choose folder for lpm vault key")
            .blocking_pick_folder()
    })
    .await?
    else {
        return Ok(String::new());
    };
    let data = vault::export_key(&passphrase)?;
    let host = config::sanitize_host(&config::hostname_or_mac());
    let ts = chrono::Local::now().format("%Y%m%d-%H%M%S");
    let path = dir.join(format!("lpm-vault-{host}-{ts}.json"));
    std::fs::write(&path, data.as_bytes()).map_err(|e| e.to_string())?;
    let _ = crate::fsperm::set_mode(&path, 0o600);
    Ok(path.to_string_lossy().into_owned())
}

/// False when no file was picked, so nothing was restored.
#[tauri::command]
pub async fn vault_import_key(
    app: AppHandle,
    state: State<'_, NotesState>,
    passphrase: String,
) -> Result<bool, String> {
    let Some(path) = crate::files::pick_path(app, |app| {
        app.dialog()
            .file()
            .add_filter("JSON", &["json"])
            .set_title("Import lpm vault key")
            .blocking_pick_file()
    })
    .await?
    else {
        return Ok(false);
    };
    let data = std::fs::read(&path).map_err(|e| e.to_string())?;
    vault::import_key(&passphrase, &data)?;
    state.invalidate_key();
    Ok(true)
}

// --- helpers -----------------------------------------------------------------

/// Reads at most `cap` bytes; errors if the file grew past cap between stat and
/// read (TOCTOU) rather than returning a silently truncated payload.
fn read_file_capped(path: &Path, cap: u64) -> Result<Vec<u8>, String> {
    let f = std::fs::File::open(path).map_err(|e| e.to_string())?;
    let mut data = Vec::new();
    f.take(cap + 1)
        .read_to_end(&mut data)
        .map_err(|e| e.to_string())?;
    if data.len() as u64 > cap {
        let name = path
            .file_name()
            .map(|s| s.to_string_lossy().into_owned())
            .unwrap_or_default();
        return Err(format!("{name} exceeds {cap} byte limit"));
    }
    Ok(data)
}

/// MIME from extension; falls back to a small magic-byte sniff, else octet-stream.
pub(crate) fn mime_for(path: &Path, data: &[u8]) -> String {
    if let Some(m) = mime_guess::from_path(path).first() {
        return m.essence_str().to_string();
    }
    sniff_mime(data)
}

fn sniff_mime(data: &[u8]) -> String {
    let head = &data[..data.len().min(512)];
    let starts = |sig: &[u8]| head.starts_with(sig);
    if starts(b"\x89PNG\r\n\x1a\n") {
        "image/png"
    } else if starts(b"\xff\xd8\xff") {
        "image/jpeg"
    } else if starts(b"GIF87a") || starts(b"GIF89a") {
        "image/gif"
    } else if head.len() >= 12 && &head[0..4] == b"RIFF" && &head[8..12] == b"WEBP" {
        "image/webp"
    } else if starts(b"%PDF-") {
        "application/pdf"
    } else if std::str::from_utf8(head).is_ok() {
        "text/plain; charset=utf-8"
    } else {
        "application/octet-stream"
    }
    .to_string()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn an_attachment_lands_in_the_picked_folder_under_its_own_name() {
        let dir = tempfile::tempdir().unwrap();
        let path = write_attachment(dir.path(), "../../etc/notes.txt", b"hi").unwrap();
        assert_eq!(Path::new(&path), dir.path().join("notes.txt"));
        assert_eq!(std::fs::read(&path).unwrap(), b"hi");
    }

    #[test]
    fn saving_an_attachment_never_replaces_a_file_already_there() {
        let dir = tempfile::tempdir().unwrap();
        std::fs::write(dir.path().join("plan.txt"), "mine").unwrap();
        std::fs::create_dir(dir.path().join("plan 2.txt")).unwrap();
        for (name, saved) in [
            ("plan.txt", "plan 3.txt"),
            ("plan.txt", "plan 4.txt"),
            (".env", ".env"),
            (".env", ".env 2"),
        ] {
            let path = write_attachment(dir.path(), name, b"note").unwrap();
            assert_eq!(Path::new(&path), dir.path().join(saved));
            assert_eq!(std::fs::read(&path).unwrap(), b"note");
        }
        assert_eq!(std::fs::read(dir.path().join("plan.txt")).unwrap(), b"mine");
    }
}
