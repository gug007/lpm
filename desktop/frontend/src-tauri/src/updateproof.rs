//! Whether a download is the release lpm published. Each file a release is
//! installed from without a person choosing it has a `.sig` beside it, made by
//! the release workflow (scripts/sign-release-file.sh): the version, the file's
//! name and its SHA-256, signed with a key only that workflow holds. So a file
//! swapped on the release page is refused, and so is an older release passed off
//! as a new one.
//!
//! A Mac update proves itself with lpm's Apple signature instead (updatebundle.rs).
use crate::updatejob::JobGuard;
use base64::{engine::general_purpose::STANDARD, Engine};
use std::path::Path;

const KEYS: &str = include_str!("../release-keys.txt");
const FIRST_LINE: &str = "lpm-release-1";
const SUFFIX: &str = ".sig";

/// What a release's `.sig` vouches for.
#[derive(Clone, Debug, PartialEq)]
pub(crate) struct Proof {
    pub(crate) version: String,
    pub(crate) file: String,
    pub(crate) sha256: String,
}

/// Whether this build knows a key to check releases with. One without installs
/// them unchecked.
pub(crate) fn required() -> bool {
    !keys(KEYS).is_empty()
}

fn keys(text: &str) -> Vec<Vec<u8>> {
    text.lines()
        .map(str::trim)
        .filter(|line| !line.is_empty() && !line.starts_with('#'))
        .filter_map(|line| STANDARD.decode(line).ok())
        .collect()
}

/// The proof in a `.sig`, once one of `keys` has signed it.
fn read(text: &str, keys: &[Vec<u8>]) -> Option<Proof> {
    let (signed, signature) = text.trim_end().rsplit_once("\nsignature ")?;
    let signed = format!("{signed}\n");
    let signature = STANDARD.decode(signature).ok()?;
    let by = |key: &Vec<u8>| {
        use aws_lc_rs::signature::{UnparsedPublicKey, ED25519};
        UnparsedPublicKey::new(&ED25519, key)
            .verify(signed.as_bytes(), &signature)
            .is_ok()
    };
    if !keys.iter().any(by) {
        return None;
    }
    let mut lines = signed.lines();
    if lines.next() != Some(FIRST_LINE) {
        return None;
    }
    let mut field = |name: &str| {
        let value = lines.next()?.strip_prefix(name)?.strip_prefix(' ')?;
        Some(value.to_string())
    };
    let proof = Proof {
        version: field("version")?,
        file: field("file")?,
        sha256: field("sha256")?,
    };
    let plain = |c: char| c.is_ascii_digit() || c == '.';
    let hex = proof.sha256.len() == 64 && proof.sha256.chars().all(|c| c.is_ascii_hexdigit());
    (proof.version.chars().all(plain) && hex && lines.next().is_none()).then_some(proof)
}

const UNSIGNED: &str =
    "That lpm release isn't signed, so lpm can't tell it's genuine and didn't install it. Try again later, or download lpm from lpm.cx.";
const NOT_OURS: &str =
    "That download isn't the lpm release it should be, so lpm didn't install it. Try again later, or download lpm from lpm.cx.";

/// The proof beside the release file at `url`. Blocking, so only from a plain
/// thread (`run_off_worker`).
pub(crate) fn fetch(url: &str) -> Result<Proof, String> {
    fetch_with(url, &keys(KEYS))
}

fn fetch_with(url: &str, keys: &[Vec<u8>]) -> Result<Proof, String> {
    let resp = crate::updatechannel::send(&format!("{url}{SUFFIX}"), true)?;
    let status = resp.status();
    if status.as_u16() == 404 {
        return Err(UNSIGNED.into());
    }
    if !status.is_success() {
        return Err(format!(
            "couldn't check the release's signature: GitHub returned status {}",
            status.as_u16()
        ));
    }
    let text = resp
        .text()
        .map_err(|e| format!("couldn't check the release's signature: {e}"))?;
    let proof = read(&text, keys).ok_or(NOT_OURS)?;
    match url.rsplit('/').next() == Some(&proof.file) {
        true => Ok(proof),
        false => Err(NOT_OURS.into()),
    }
}

/// Refuses `file`, downloaded from `url`, unless it is lpm `version` as lpm
/// released it.
#[cfg_attr(not(windows), allow(dead_code))]
pub(crate) fn check(
    job: &mut JobGuard,
    url: &str,
    version: &str,
    file: &Path,
) -> Result<(), String> {
    if !required() {
        return Ok(());
    }
    let (url, version, file) = (url.to_string(), version.to_string(), file.to_path_buf());
    job.run(move || check_with(&url, &version, &file, &keys(KEYS)))
}

fn check_with(url: &str, version: &str, file: &Path, keys: &[Vec<u8>]) -> Result<(), String> {
    let proof = fetch_with(url, keys)?;
    let sha256 = crate::hostfilesave::sha256_file(file)
        .map_err(|e| format!("couldn't read the update: {e}"))?;
    if proof.version == version && proof.sha256.eq_ignore_ascii_case(&sha256) {
        Ok(())
    } else {
        Err(NOT_OURS.into())
    }
}

#[cfg(test)]
#[path = "updateproof_tests.rs"]
mod tests;
