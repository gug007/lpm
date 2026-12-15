//! Setting up a server from `user@host`, one visible step at a time.
//!
//! Reach the machine, check what it is, download and install lpm, pair, done:
//! each step is reported as it starts and ends, the download with its bytes, so
//! a setup that takes minutes shows where it is. When the server needs
//! something only the user can give — trusting a machine this computer has
//! never seen, a login password, sudo's password — the setup stops and says
//! which, and is run again with the answer. Answers are used for this run only
//! and never stored: a login password is spent adding lpm's own key to the
//! server, which is what every later connection uses.

use serde::{Deserialize, Serialize};
use serde_json::{json, Value};

use crate::peerssh::{self, Installed};
use crate::peersshcheck::System;
use crate::peersshexplain::{self as explain, SudoFailure};
use crate::peersshlogin::reach;
use crate::peertunnel::SshTarget;

pub const PROGRESS_EVENT: &str = "server-setup-progress";

/// What the user has answered so far. Deliberately no Debug: these are
/// passwords.
#[derive(Deserialize, Default, Clone)]
#[serde(rename_all = "camelCase", default)]
pub struct Answers {
    pub password: String,
    pub sudo_password: String,
    pub trust_host: bool,
}

#[derive(Serialize, Clone, Copy, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub enum Step {
    Reach,
    Check,
    Download,
    Install,
    Pair,
    Ready,
}

#[derive(Serialize, Clone, Copy, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub enum State {
    Active,
    Done,
    Skipped,
}

#[derive(Serialize, Clone, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Progress {
    pub step: Step,
    pub state: State,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub detail: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub bytes: Option<u64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub total: Option<u64>,
}

fn progress(step: Step, state: State, detail: Option<String>) -> Progress {
    Progress {
        step,
        state,
        detail,
        bytes: None,
        total: None,
    }
}

/// Something to ask the user before the setup can go on.
#[derive(Serialize, Debug, PartialEq)]
#[serde(
    tag = "kind",
    rename_all = "camelCase",
    rename_all_fields = "camelCase"
)]
pub enum Need {
    TrustHost {
        key_type: Option<String>,
        fingerprint: Option<String>,
    },
    Password {
        retry: bool,
    },
    SudoPassword {
        retry: bool,
    },
}

pub fn needs(need: Need) -> Value {
    json!({ "needs": need })
}

type Report<'a> = &'a dyn Fn(Progress);

pub(crate) enum Flow<T> {
    Go(T),
    Ask(Need),
}

macro_rules! go {
    ($e:expr) => {
        match $e? {
            Flow::Go(v) => v,
            Flow::Ask(need) => return Ok(needs(need)),
        }
    };
}

/// The whole setup. `Ok` is `{ "paired": <peer> }` or `{ "needs": <Need> }`.
///
/// Pairing happens against `127.0.0.1:<forwarded>` because that is the only
/// place the host answers; the entry is then rewritten to name the real
/// machine, since a loopback address means nothing on the next launch.
pub fn add_host(
    hub: &crate::peerclient::PeerClientHub,
    target: &SshTarget,
    alias: &str,
    install: bool,
    answers: &Answers,
    report: Report,
) -> Result<Value, String> {
    if !target.is_set() {
        return Err("no host given".into());
    }
    let host = target.host.trim().to_string();

    report(progress(Step::Reach, State::Active, None));
    let (target, signed_in_with_password) = go!(reach(target, answers));
    report(progress(
        Step::Reach,
        State::Done,
        signed_in_with_password.then(|| {
            "Signed in with your password, which lpm doesn't keep. It added its own key there, \
             so it won't ask again."
                .to_string()
        }),
    ));

    report(progress(Step::Check, State::Active, None));
    let sys = check_system(&target)?;
    let installing = sys.installed == Installed::Nothing;
    if installing && !install {
        return Err("lpm isn't installed on that machine yet".into());
    }
    if installing {
        if let Some(why) = sys.refusal(&host) {
            return Err(why);
        }
    }
    // Reported, not refused: a host without git works and only lacks diffs.
    if !sys.git {
        eprintln!("warning: {}", peerssh::NO_GIT);
    }
    let sudo_password = go!(sudo_password(&target, &sys, installing, answers));
    report(progress(
        Step::Check,
        State::Done,
        Some(check_summary(&sys)),
    ));

    if installing {
        install_lpm(&target, sudo_password.as_deref(), report)?;
    } else {
        let note = Some("Already there".to_string());
        report(progress(Step::Download, State::Skipped, note.clone()));
        report(progress(Step::Install, State::Skipped, note));
    }

    report(progress(Step::Pair, State::Active, None));
    let paired = pair(hub, &target, alias, sys.installed, sudo_password.as_deref())?;
    report(progress(Step::Pair, State::Done, None));
    report(progress(Step::Ready, State::Done, None));
    Ok(json!({ "paired": paired }))
}

fn check_system(target: &SshTarget) -> Result<System, String> {
    crate::peersshcheck::check(target)
        .map_err(|raw| explain::plain_words(target, &explain::classify(&raw), &raw))
}

fn check_summary(sys: &System) -> String {
    let summary = sys.summary();
    let already = match sys.installed {
        Installed::Nothing => return summary,
        Installed::Host => "lpm is already installed",
        Installed::Desktop => "lpm's desktop app is there",
    };
    if summary.is_empty() {
        already.to_string()
    } else {
        format!("{summary} · {already}")
    }
}

/// sudo's password, when this setup goes through sudo and sudo wants one. The
/// login password is tried first when there is one: on most servers it is the
/// same password, and asking twice for it would be the opposite of "once".
fn sudo_password(
    target: &SshTarget,
    sys: &System,
    installing: bool,
    answers: &Answers,
) -> Result<Flow<Option<String>>, String> {
    if !sys.needs_root(installing) || sys.sudo_free {
        return Ok(Flow::Go(None));
    }
    if !sys.sudo {
        return Err(crate::peersshcheck::no_sudo(target.host.trim()));
    }
    let typed = !answers.sudo_password.is_empty();
    let candidate = if typed {
        &answers.sudo_password
    } else {
        &answers.password
    };
    if candidate.is_empty() {
        return Ok(Flow::Ask(Need::SudoPassword { retry: false }));
    }
    match verify_sudo(target, candidate) {
        Ok(()) => Ok(Flow::Go(Some(candidate.clone()))),
        Err(raw) => match explain::classify_sudo(&raw) {
            Some(SudoFailure::WrongPassword | SudoFailure::NeedsPassword) => {
                Ok(Flow::Ask(Need::SudoPassword { retry: typed }))
            }
            Some(failure) => Err(explain::sudo_words(target, &failure)),
            None => Err(raw),
        },
    }
}

/// `-k` so a cached sudo can't vouch for a wrong password.
fn verify_sudo(target: &SshTarget, password: &str) -> Result<(), String> {
    let script = "IFS= read -r p; printf '%s\\n' \"$p\" | sudo -S -p '' -k true";
    let command = format!("sh -c {}", crate::config::shell_quote(script));
    peerssh::ssh_capture_input(target, &command, Some(&format!("{password}\n"))).map(|_| ())
}

fn install_lpm(
    target: &SshTarget,
    sudo_password: Option<&str>,
    report: Report,
) -> Result<(), String> {
    report(Progress {
        bytes: Some(0),
        ..progress(Step::Download, State::Active, None)
    });
    let mut downloaded = false;
    let mut on_line = |line: &str| match parse_line(line) {
        Some(Line::Bytes(bytes, total)) if !downloaded => report(Progress {
            bytes: Some(bytes),
            total: (total > 0).then_some(total),
            ..progress(Step::Download, State::Active, None)
        }),
        Some(Line::Installing) => {
            downloaded = true;
            report(progress(Step::Download, State::Done, None));
            report(progress(Step::Install, State::Active, None));
        }
        Some(Line::Phase(phase)) => {
            report(progress(
                Step::Install,
                State::Active,
                Some(phase.to_string()),
            ));
        }
        _ => {}
    };
    peerssh::install_with(target, sudo_password, &mut on_line)
        .map_err(|e| explain::install_words(target, explain::sudo_explained(target, e)))?;
    report(progress(Step::Install, State::Done, None));
    Ok(())
}

#[derive(Debug, PartialEq)]
enum Line {
    Bytes(u64, u64),
    Installing,
    Phase(&'static str),
}

fn parse_line(line: &str) -> Option<Line> {
    let line = line.trim();
    if let Some(rest) = line.strip_prefix(peerssh::BYTES_MARK) {
        let (bytes, total) = rest.split_once(':')?;
        return Some(Line::Bytes(
            bytes.trim().parse().ok()?,
            total.trim().parse().unwrap_or(0),
        ));
    }
    if line.strip_prefix(peerssh::STEP_MARK) == Some("install") {
        return Some(Line::Installing);
    }
    installer_phase(line).map(Line::Phase)
}

/// The installer's own `==>` headings, in the words the setup shows. Matched by
/// how they start, so a heading reworded in install.sh costs the detail line,
/// never the install.
fn installer_phase(line: &str) -> Option<&'static str> {
    let heading = line.strip_prefix("==> ")?;
    [
        (
            "Installing runtime dependencies",
            "Installing the system libraries lpm needs",
        ),
        ("Installing binaries", "Copying lpm into place"),
        (
            "Installing systemd units",
            "Setting lpm to start with the server",
        ),
        (
            "Installing the supervisor",
            "Setting lpm to start with the server",
        ),
        ("Restarting lpm", "Starting lpm"),
        ("Starting lpm", "Starting lpm"),
        ("Waiting for lpm", "Waiting for lpm to start"),
    ]
    .into_iter()
    .find(|(starts, _)| heading.starts_with(starts))
    .map(|(_, shown)| shown)
}

/// Ask the host for an invite, wait for it to listen, and consume the invite
/// over a short-lived forward, then record the peer as reached over SSH so its
/// connection brings its own tunnel up from then on.
fn pair(
    hub: &crate::peerclient::PeerClientHub,
    target: &SshTarget,
    alias: &str,
    installed: Installed,
    sudo_password: Option<&str>,
) -> Result<Value, String> {
    let invite = peerssh::request_invite(target, installed, sudo_password)
        .map_err(|e| peerssh::explain_unreachable_app(target, installed, e))?;
    peerssh::ensure_hosting(target, invite.port, sudo_password)?;
    let (tunnel, local) = peerssh::open_pairing_tunnel(target, invite.port)?;
    let paired = crate::peerclient::add_peer_blocking(
        hub,
        vec!["127.0.0.1".to_string()],
        local,
        invite.code.clone(),
        alias.to_string(),
        invite.fp.clone(),
    );
    // Stopped either way, so a failed pairing leaves no ssh behind; the peer's
    // own supervised tunnel replaces it.
    tunnel.stop();
    let paired = paired?;
    let slug = paired
        .get("slug")
        .and_then(Value::as_str)
        .ok_or_else(|| "the host paired but did not say which slug it assigned".to_string())?
        .to_string();
    hub.set_peer_ssh(&slug, target, invite.port)?;
    Ok(paired)
}

/// A host update or removal that sudo stopped for want of a password becomes a
/// question for the user; anything else is the job's own result.
pub fn host_job(
    target: &SshTarget,
    sudo_password: Option<&str>,
    result: Result<(), String>,
) -> Result<Value, String> {
    let Err(err) = result else {
        return Ok(Value::Null);
    };
    match explain::classify_sudo(&err) {
        Some(SudoFailure::NeedsPassword) => Ok(needs(Need::SudoPassword { retry: false })),
        Some(SudoFailure::WrongPassword) => Ok(needs(Need::SudoPassword {
            retry: sudo_password.is_some(),
        })),
        _ => Err(explain::sudo_explained(target, err)),
    }
}

#[cfg(test)]
#[path = "peersshsetup_tests.rs"]
mod tests;
