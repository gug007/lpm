//! A server whose SSH identity isn't the one this computer saved for it, or
//! has none saved here.
//!
//! ssh refuses both, and only the person can tell a reinstalled server from
//! someone in between. So what is handed on is what to check and the command
//! that forgets the old identity, never a way to accept the new one.
use crate::peersshexplain::SshFailure;
use crate::peertunnel::SshTarget;
use serde::Serialize;
use std::path::Path;

#[derive(Serialize, Clone, Debug, PartialEq)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum Identity {
    /// Another one than was saved. `command` removes the saved one when run on
    /// this computer; `None` when it can't be written safely.
    Changed { command: Option<String> },
    /// None is saved, as once that command ran.
    Unknown,
}

/// Why ssh didn't get in, and what is wrong with the server's identity when
/// that is why.
#[derive(Default, Clone, Debug)]
pub struct SshError {
    pub words: String,
    pub identity: Option<Identity>,
}

impl SshError {
    pub fn explained(target: &SshTarget, failure: &SshFailure, stderr: &str) -> Self {
        SshError {
            words: crate::peersshexplain::plain_words(target, failure, stderr),
            identity: refused(target, failure, stderr),
        }
    }
}

impl From<String> for SshError {
    fn from(words: String) -> Self {
        SshError {
            words,
            identity: None,
        }
    }
}

impl From<&str> for SshError {
    fn from(words: &str) -> Self {
        words.to_string().into()
    }
}

impl From<SshError> for String {
    fn from(e: SshError) -> Self {
        e.words
    }
}

pub fn refused(target: &SshTarget, failure: &SshFailure, stderr: &str) -> Option<Identity> {
    match failure {
        SshFailure::ChangedHost => Some(Identity::Changed {
            command: forget_command(target, stderr),
        }),
        SshFailure::UnknownHost => Some(Identity::Unknown),
        _ => None,
    }
}

/// `ssh-keygen -R` for the entry ssh refused, in the file it found it in.
pub fn forget_command(target: &SshTarget, stderr: &str) -> Option<String> {
    let usual = crate::config::expand_home("~/.ssh/known_hosts");
    let mut command = String::from("ssh-keygen");
    if let Some(file) = offending_file(stderr).filter(|f| !same_path(f, &usual)) {
        command.push_str(&format!(" -f {}", word(file)?));
    }
    command.push_str(&format!(" -R {}", word(&saved_name(target, stderr))?));
    Some(command)
}

/// The name ssh saved the server under, by its own account: a `HostName` or a
/// `Port` in the person's SSH config makes it another than the one typed here.
/// Older versions put the key's type first ("ECDSA host key for").
fn saved_name(target: &SshTarget, stderr: &str) -> String {
    stderr
        .split("ost key for ")
        .skip(1)
        .find_map(|rest| rest.split_once(" has changed"))
        .map(|(name, _)| name)
        .filter(|name| {
            !name.is_empty()
                && name
                    .chars()
                    .all(|c| c.is_ascii_alphanumeric() || "[]:.-_%".contains(c))
        })
        .map_or_else(|| typed_name(target), str::to_string)
}

fn typed_name(target: &SshTarget) -> String {
    let host = target.host.trim();
    match target.port {
        0 | 22 => host.to_string(),
        port => format!("[{host}]:{port}"),
    }
}

/// `/home/me/.ssh/known_hosts` out of `Offending ED25519 key in /home/me/.ssh/known_hosts:12`.
fn offending_file(stderr: &str) -> Option<&str> {
    stderr.lines().find_map(|line| {
        let rest = line.trim().strip_prefix("Offending ")?;
        let (file, at) = rest.split_once(" key in ")?.1.rsplit_once(':')?;
        at.chars().all(|c| c.is_ascii_digit()).then_some(file)
    })
}

fn same_path(a: &str, b: &str) -> bool {
    Path::new(a).components().eq(Path::new(b).components())
}

/// `text` as one word of a command pasted into a terminal on this computer.
fn word(text: &str) -> Option<String> {
    if text.is_empty() || text.starts_with('-') || text.chars().any(char::is_control) {
        return None;
    }
    if text
        .chars()
        .all(|c| c.is_ascii_alphanumeric() || "._-:/".contains(c))
    {
        return Some(text.to_string());
    }
    quoted(text, cfg!(windows))
}

/// Double quotes are the only ones cmd, PowerShell and Git Bash all read, and
/// what one of them expands inside them can't be written for all three.
fn quoted(text: &str, windows: bool) -> Option<String> {
    if !windows {
        return Some(crate::config::shell_quote(text));
    }
    let expands = text.contains(['"', '$', '`', '!']) || text.matches('%').count() > 1;
    (!expands && !text.ends_with('\\')).then(|| format!("\"{text}\""))
}

#[cfg(test)]
#[path = "peersshidentity_tests.rs"]
mod tests;
