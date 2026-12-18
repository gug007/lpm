//! "Continue on", the other way (see handoff.rs): an agent session on a paired
//! computer comes back to this one, its work through the bring-changes verbs
//! and its conversation as a file, or as the memory written there.
use crate::agent_handoff::HandoffMemory;
use crate::gitbringapply as ga;
use crate::gitbringrun::string_of;
use crate::handoff::{
    local_repo, ByMemory, Job, Moved, CHUNK_TIMEOUT, QUICK_TIMEOUT, WORK_TIMEOUT,
};
use crate::handoffhost::MAX_SESSION_BYTES;
use crate::handoffland::{self, Handed};
use crate::rt::AppHandle;
use base64::engine::general_purpose::STANDARD as B64;
use base64::Engine;
use serde_json::{json, Value};
use std::io::Write;
use tauri::Emitter;
use tempfile::TempPath;

/// Take an agent session from the paired computer `slug`'s project at
/// `source_root` into `project_name` here: a Claude one when `by_memory` is
/// absent. An error means nothing was touched; once the tab's terminal there
/// is stopped the outcome comes back as `Moved`.
#[tauri::command(async)]
pub fn handoff_take(
    app: AppHandle,
    project_name: String,
    terminal_id: String,
    session_id: String,
    slug: String,
    source_root: String,
    by_memory: Option<ByMemory>,
) -> Result<Moved, String> {
    let job = Job::new(&app, &slug, &terminal_id, &session_id)?;
    job.hub.require_git_bring(&slug)?;
    if by_memory.is_some() {
        job.hub.require_handoff_memory(&slug)?;
    }
    let source_root = crate::gitbring::unmark(source_root.trim());
    let root = local_repo(&project_name)?;
    handoffland::ensure_can_take(&project_name, &root)?;

    job.progress("stopping", 0, 0);
    let stopped = job.ask(
        QUICK_TIMEOUT,
        json!({
            "t": "handoffStop",
            "cwd": source_root,
            "terminalId": crate::gitbring::unmark(&terminal_id),
            "sessionId": session_id,
        }),
    )?;
    let carries_on = stopped["carriesOn"].as_bool().unwrap_or(false);

    let taken = take_work(&job, &project_name, &root, source_root).and_then(|branch| {
        let memory = match &by_memory {
            None => {
                take_session(&job, &project_name, &root, source_root, &session_id)?;
                None
            }
            Some(m) => Some(take_memory(
                &job,
                &project_name,
                source_root,
                &session_id,
                m,
            )?),
        };
        Ok((branch, memory))
    });
    let _ = app.emit("projects-changed", ());
    Ok(Moved::from(taken, carries_on))
}

fn take_work(job: &Job, project: &str, root: &str, source_root: &str) -> Result<String, String> {
    job.progress("packing", 0, 0);
    let prepared = job.ask(
        WORK_TIMEOUT,
        json!({ "t": "gitBringPrepare", "cwd": source_root, "have": ga::have_list(root) }),
    )?;
    let transfer_id = string_of(&prepared, "transferId");
    let head = string_of(&prepared, "head");
    let handed = Handed {
        head: &head,
        snapshot: prepared.get("snapshot").and_then(Value::as_str),
        branch: prepared.get("branch").and_then(Value::as_str),
    };
    let landed = download_pack(job, &transfer_id, &prepared).and_then(|pack| {
        job.progress("landing", 0, 0);
        handoffland::land(project, root, Some(&*pack), &handed)
    });
    let _ = job.ask(
        QUICK_TIMEOUT,
        json!({ "t": "gitBringDone", "transferId": transfer_id }),
    );
    let branch = landed?;
    // The other folder still holds what came from it, so sending the session
    // there again may replace it.
    let _ = job.ask(
        QUICK_TIMEOUT,
        json!({ "t": "handoffAnchor", "cwd": source_root, "sha": handed.target() }),
    );
    Ok(branch)
}

fn download_pack(job: &Job, transfer_id: &str, prepared: &Value) -> Result<TempPath, String> {
    let total = prepared.get("bytes").and_then(Value::as_u64).unwrap_or(0);
    let chunk = prepared.get("chunk").and_then(Value::as_u64).unwrap_or(0);
    into_temp_file(|file| {
        let mut received = 0u64;
        while let Some((offset, len)) = ga::next_chunk(received, total, chunk) {
            let reply = job.ask(
                CHUNK_TIMEOUT,
                json!({ "t": "gitBringChunk", "transferId": transfer_id, "offset": offset, "len": len }),
            )?;
            let bytes = B64
                .decode(string_of(&reply, "b64"))
                .map_err(|e| format!("damaged transfer: {e}"))?;
            if bytes.is_empty() {
                return Err(format!("the other {} stopped sending", crate::sys::MACHINE));
            }
            file.write_all(&bytes).map_err(|e| e.to_string())?;
            received += bytes.len() as u64;
            job.progress("receiving", received, total);
        }
        Ok(())
    })
}

fn take_session(
    job: &Job,
    project: &str,
    root: &str,
    source_root: &str,
    session_id: &str,
) -> Result<(), String> {
    let found = job.ask(
        QUICK_TIMEOUT,
        json!({ "t": "handoffSession", "cwd": source_root, "sessionId": session_id }),
    )?;
    let file = into_temp_file(|file| {
        crate::peerread::fetch(
            &job.hub,
            job.slug,
            &string_of(&found, "path"),
            &job.hub.peer_alias(job.slug),
            MAX_SESSION_BYTES,
            |piece| file.write_all(piece).map_err(|e| e.to_string()),
            |done, total| job.progress("receiving", done, total),
        )
    })?;
    handoffland::install_session(project, root, session_id, &file)
}

/// The conversation's session memory, written on the other computer where its
/// transcript is, and put in this project's memory.
fn take_memory(
    job: &Job,
    project: &str,
    source_root: &str,
    session_id: &str,
    m: &ByMemory,
) -> Result<HandoffMemory, String> {
    let written = job.ask(
        QUICK_TIMEOUT,
        json!({
            "t": "handoffMemory",
            "cwd": source_root,
            "provider": m.provider,
            "sessionId": session_id,
            "title": m.title,
            "session": m.session,
            "reason": m.reason,
        }),
    )?;
    crate::agent_handoff::install(
        project,
        &string_of(&written, "name"),
        &string_of(&written, "doc"),
    )
}

/// A temp file `fill` wrote, removed once dropped.
fn into_temp_file(
    fill: impl FnOnce(&mut std::fs::File) -> Result<(), String>,
) -> Result<TempPath, String> {
    let mut file = tempfile::Builder::new()
        .prefix("lpm-handoff-in-")
        .tempfile()
        .map_err(|e| e.to_string())?;
    fill(file.as_file_mut())?;
    file.as_file_mut().flush().map_err(|e| e.to_string())?;
    Ok(file.into_temp_path())
}
