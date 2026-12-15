//! A new server's host key, shown before anyone agrees to trust it.
//!
//! ssh would print the fingerprint at its yes/no question, but the app runs it
//! with no one to answer, so it fails with "Host key verification failed" and
//! nothing else. The fingerprint comes from asking the server directly with
//! `ssh-keyscan`, at the address and port ssh itself would use once the user's
//! own config (`Host` aliases, `HostName`, `Port`) has had its say.

use base64::Engine as _;
use sha2::{Digest, Sha256};

use crate::peertunnel::SshTarget;

#[derive(Debug, Clone, PartialEq)]
pub struct HostKey {
    /// `ED25519`, `ECDSA` or `RSA`, as ssh names them in its own prompt.
    pub kind: String,
    /// `SHA256:…`, the form ssh prints.
    pub fingerprint: String,
}

/// The order ssh prefers host keys in, so the one shown is the one it will
/// check.
const PREFERRED: [&str; 3] = ["ssh-ed25519", "ecdsa-sha2-", "ssh-rsa"];

pub fn scan(target: &SshTarget) -> Option<HostKey> {
    let (host, port) = resolve(target)?;
    let out = crate::osproc::command("ssh-keyscan")
        .args(["-T", "5", "-p", &port.to_string(), &host])
        .stdin(std::process::Stdio::null())
        .output()
        .ok()?;
    pick(&String::from_utf8_lossy(&out.stdout))
}

/// Where ssh would really connect: `ssh -G` prints its settled options without
/// connecting.
fn resolve(target: &SshTarget) -> Option<(String, u16)> {
    let mut cmd = crate::osproc::command("ssh");
    cmd.arg("-G");
    if target.port > 0 {
        cmd.args(["-p", &target.port.to_string()]);
    }
    let out = cmd
        .arg(target.destination())
        .stdin(std::process::Stdio::null())
        .output()
        .ok()?;
    if !out.status.success() {
        return None;
    }
    parse_resolved(&String::from_utf8_lossy(&out.stdout))
}

fn parse_resolved(out: &str) -> Option<(String, u16)> {
    let mut host = None;
    let mut port = 22;
    for line in out.lines() {
        match line.split_once(' ') {
            Some(("hostname", v)) => host = Some(v.trim().to_string()),
            Some(("port", v)) => port = v.trim().parse().unwrap_or(22),
            _ => {}
        }
    }
    host.filter(|h| !h.is_empty()).map(|h| (h, port))
}

fn pick(keyscan: &str) -> Option<HostKey> {
    let keys: Vec<(&str, &str)> = keyscan
        .lines()
        .filter(|l| !l.starts_with('#'))
        .filter_map(|l| {
            let mut parts = l.split_whitespace().skip(1);
            Some((parts.next()?, parts.next()?))
        })
        .collect();
    PREFERRED.iter().find_map(|want| {
        keys.iter()
            .find(|(kind, _)| kind.starts_with(want))
            .and_then(|(kind, blob)| host_key(kind, blob))
    })
}

fn host_key(kind: &str, blob: &str) -> Option<HostKey> {
    let raw = base64::engine::general_purpose::STANDARD
        .decode(blob)
        .ok()?;
    let digest = Sha256::digest(&raw);
    let kind = if kind == "ssh-ed25519" {
        "ED25519"
    } else if kind.starts_with("ecdsa-") {
        "ECDSA"
    } else {
        "RSA"
    };
    Some(HostKey {
        kind: kind.to_string(),
        fingerprint: format!(
            "SHA256:{}",
            base64::engine::general_purpose::STANDARD_NO_PAD.encode(digest)
        ),
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    // GitHub's published ED25519 key and the fingerprint ssh prints for it.
    const GITHUB: &str = "AAAAC3NzaC1lZDI1NTE5AAAAIOMqqnkVzrm0SdG6UOoqKLsabgH5C9okWi0dh2l9GKJl";

    #[test]
    fn the_fingerprint_is_the_one_ssh_prints() {
        let key = host_key("ssh-ed25519", GITHUB).unwrap();
        assert_eq!(key.kind, "ED25519");
        assert_eq!(
            key.fingerprint,
            "SHA256:+DiY3wvvV6TuJJhbpZisF/zLDA0zPMSvHdkr4UvCOqU"
        );
    }

    #[test]
    fn the_key_ssh_prefers_is_the_one_shown() {
        let scanned = format!(
            "# github.com:22 SSH-2.0-x\n\
             github.com ssh-rsa AAAAB3NzaC1yc2EAAAADAQABAAABAQ==\n\
             github.com ssh-ed25519 {GITHUB}\n"
        );
        assert_eq!(pick(&scanned).unwrap().kind, "ED25519");
        assert_eq!(pick("# nothing answered\n"), None);
    }

    #[test]
    fn reads_where_ssh_would_connect() {
        let out = "user deploy\nhostname 10.0.0.5\nport 2222\nidentityfile ~/.ssh/id_ed25519\n";
        assert_eq!(parse_resolved(out), Some(("10.0.0.5".into(), 2222)));
        assert_eq!(parse_resolved("port 22\n"), None);
    }
}
