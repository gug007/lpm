//! Signing in to a server being set up (peersshsetup.rs): with the keys this
//! computer has, with lpm's own from an earlier setup, or once with a password,
//! which leaves lpm's key there for every connection after.
use crate::peerssh::{ssh_capture, ssh_capture_with, ssh_command_with};
use crate::peersshexplain::{self as explain, SshFailure};
use crate::peersshidentity::SshError;
use crate::peersshsetup::{Answers, Flow, Need};
use crate::peertunnel::SshTarget;
use std::time::Duration;

/// A password login is a handful of round trips. The bound is for a server, or
/// an ssh, that stops answering half way.
const PASSWORD_TIMEOUT: Duration = Duration::from_secs(60);
const TRUST_NEW: &str = "StrictHostKeyChecking=accept-new";

/// Connect, asking to trust the machine or for a password when ssh can't
/// without one. Returns the target every later step uses, which names lpm's
/// key when a password got us in.
pub(crate) fn reach(
    target: &SshTarget,
    answers: &Answers,
) -> Result<Flow<(SshTarget, bool)>, SshError> {
    let trust: &[&str] = if answers.trust_host {
        &[TRUST_NEW]
    } else {
        &[]
    };
    let raw = match ssh_capture_with(target, trust, "true") {
        Ok(_) => return Ok(Flow::Go((target.clone(), false))),
        Err(raw) => raw,
    };
    let failure = explain::classify(&raw);
    if matches!(failure, SshFailure::Refused { .. }) {
        if let Some(keyed) = with_lpm_key(target) {
            if ssh_capture_with(&keyed, trust, "true").is_ok() {
                return Ok(Flow::Go((keyed, false)));
            }
        }
    }
    match failure {
        SshFailure::UnknownHost if !answers.trust_host => {
            let key = crate::sshhostkey::scan(target);
            Ok(Flow::Ask(Need::TrustHost {
                key_type: key.as_ref().map(|k| k.kind.clone()),
                fingerprint: key.map(|k| k.fingerprint),
            }))
        }
        SshFailure::Refused { password: true } if answers.password.is_empty() => {
            Ok(Flow::Ask(Need::Password { retry: false }))
        }
        SshFailure::Refused { password: true } => {
            Ok(sign_in_with_password(target, answers, trust)?)
        }
        failure => Err(SshError::explained(target, &failure, &raw)),
    }
}

/// A server set up with a password before already holds lpm's key.
fn with_lpm_key(target: &SshTarget) -> Option<SshTarget> {
    let key = crate::sshkey::path();
    (target.key.trim().is_empty() && key.is_file()).then(|| keyed(target))
}

fn keyed(target: &SshTarget) -> SshTarget {
    SshTarget {
        key: crate::sshkey::path().to_string_lossy().into_owned(),
        ..target.clone()
    }
}

/// Sign in once with the password, adding lpm's key while in, then prove the
/// key works on its own — the forward and every update will depend on it.
fn sign_in_with_password(
    target: &SshTarget,
    answers: &Answers,
    trust: &[&str],
) -> Result<Flow<(SshTarget, bool)>, String> {
    let line = crate::sshkey::ensure()?;
    let mut first = vec![
        "BatchMode=no",
        "NumberOfPasswordPrompts=1",
        "PreferredAuthentications=keyboard-interactive,password",
    ];
    first.extend_from_slice(trust);
    let mut cmd = ssh_command_with(target, &first, &crate::sshkey::authorize_command(&line));
    crate::sshaskpass::use_password(&mut cmd, &answers.password)?;
    let host = target.host.trim();
    if let Err(raw) = crate::peersshrun::run(
        cmd,
        None,
        PASSWORD_TIMEOUT,
        "signing in with the password failed",
        &format!("{host} stopped answering while lpm signed in"),
    ) {
        let (raw, asked) = crate::sshaskpass::split(&raw);
        return match explain::classify(&raw) {
            SshFailure::Refused { .. } if asked.answered && asked.declined.is_none() => {
                Ok(Flow::Ask(Need::Password { retry: true }))
            }
            SshFailure::Refused { .. } => Err(explain::password_not_offered(
                target,
                asked.declined.as_deref(),
            )),
            failure => Err(explain::plain_words(target, &failure, &raw)),
        };
    }
    let keyed = keyed(target);
    if ssh_capture(&keyed, "true").is_err() {
        return Err(format!(
            "{host} took lpm's key but still won't sign in with it. Its SSH server may keep keys \
             somewhere other than ~/.ssh/authorized_keys, or refuse them entirely."
        ));
    }
    Ok(Flow::Go((keyed, true)))
}
