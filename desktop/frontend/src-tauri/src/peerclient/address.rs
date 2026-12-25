//! A server reached over SSH that moved to another address.
//!
//! The new address is tried before the old one is let go: a typing mistake or a
//! server that isn't up yet leaves the entry as it was. Its name, its pairing
//! and the certificate it was paired with stay, so another machine answering
//! there is told apart from the one that moved.
use super::{dial_pinned, emit_state_changed, PeerClientHub};
use crate::peer::{self, PeerEntry};
use crate::peersshidentity::Identity;
use crate::peersshlogin::reach;
use crate::peersshsetup::{needs, Answers, Flow};
use crate::peertunnel::SshTarget;
use serde_json::{json, Value};
use std::time::Duration;
use tauri::State;

const LPM_WAIT: Duration = Duration::from_secs(5);
const ANOTHER_LPM: &str = "another lpm answered";

/// Where the entry's SSH goes, as the person would type it: lpm's own key is
/// found again without being named.
pub(super) fn typed_target(ssh: &SshTarget) -> Option<SshTarget> {
    ssh.is_set().then(|| {
        let own_key = ssh.key == crate::sshkey::path().to_string_lossy();
        SshTarget {
            key: if own_key {
                String::new()
            } else {
                ssh.key.clone()
            },
            ..ssh.clone()
        }
    })
}

/// Who answers behind a new address, once SSH got in.
#[derive(Debug, PartialEq)]
enum Behind {
    /// The lpm paired with, or one paired before certificates were kept.
    Same,
    Another,
    /// No lpm: it may only be stopped, or this may be the wrong server.
    Nobody,
}

/// What trying an address came to: `target` to save, `needs` to ask, or
/// `identity` when SSH refused the machine that answered. `silent` says no lpm
/// answered at `target`, so saving it is for the person to decide.
fn check(entry: &PeerEntry, target: &SshTarget, answers: &Answers) -> Result<Value, String> {
    let target = match reach(target, answers) {
        Ok(Flow::Go((target, _))) => target,
        Ok(Flow::Ask(need)) => return Ok(needs(need)),
        Err(e) => {
            return match e.identity {
                Some(identity @ Identity::Changed { .. }) => Ok(json!({ "identity": identity })),
                _ => Err(e.words),
            }
        }
    };
    let behind = if target == entry.ssh {
        Behind::Same
    } else {
        who_answers(entry, &target)
    };
    if behind == Behind::Another {
        return Err(format!(
            "The lpm at {} isn't the one this computer paired with. If you reinstalled the \
             server, add it again as a Linux host. If you didn't, check the address.",
            target.host.trim()
        ));
    }
    Ok(json!({ "target": target, "silent": behind == Behind::Nobody }))
}

fn who_answers(entry: &PeerEntry, target: &SshTarget) -> Behind {
    let Ok((tunnel, port)) = crate::peerssh::open_pairing_tunnel(target, entry.port) else {
        return Behind::Nobody;
    };
    let answer = match entry.tls_fp.as_deref() {
        Some(fp) => dial_pinned("127.0.0.1", port, fp, Some(LPM_WAIT), ANOTHER_LPM).map(drop),
        None => Ok(()),
    };
    tunnel.stop();
    behind(answer)
}

fn behind(answer: Result<(), String>) -> Behind {
    match answer {
        Ok(()) => Behind::Same,
        Err(e) if e == ANOTHER_LPM => Behind::Another,
        Err(_) => Behind::Nobody,
    }
}

/// Save where a server is reached now. A paused one stays paused.
fn save(cfg: &mut peer::PeerConfig, slug: &str, target: &SshTarget) -> Result<bool, String> {
    let entry = cfg
        .peers
        .iter_mut()
        .find(|p| p.slug == slug && p.ssh.is_set())
        .ok_or("that server is no longer connected over SSH")?;
    entry.ssh = target.clone();
    entry.host = target.host.trim().to_string();
    Ok(entry.enabled)
}

#[tauri::command]
pub async fn peer_check_ssh_address(
    hub: State<'_, PeerClientHub>,
    slug: String,
    target: SshTarget,
    answers: Answers,
) -> Result<Value, String> {
    let entry = hub
        .peer_entry(&slug)
        .filter(|p| p.ssh.is_set())
        .ok_or("that server is no longer connected over SSH")?;
    if !target.is_set() {
        return Err("no host given".into());
    }
    tauri::async_runtime::spawn_blocking(move || check(&entry, &target, &answers))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn peer_set_ssh_address(
    hub: State<'_, PeerClientHub>,
    slug: String,
    target: SshTarget,
) -> Result<Value, String> {
    if !target.is_set() {
        return Err("no host given".into());
    }
    let enabled = {
        // On disk first, so an address that couldn't be saved isn't used either.
        let mut cfg = hub.inner.config.lock().unwrap();
        let mut next = cfg.clone();
        let enabled = save(&mut next, &slug, &target)?;
        peer::save_config(&next)?;
        *cfg = next;
        enabled
    };
    if enabled {
        hub.stop_conn(&slug, "reconnecting");
        hub.start_conn(&slug);
    }
    emit_state_changed(&hub);
    Ok(hub.peers_state())
}

#[cfg(test)]
#[path = "address_tests.rs"]
mod tests;
