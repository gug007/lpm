//! One version of a changed picture, before or after, for a review that shows
//! the pictures themselves. Each is asked for on its own: a picture nobody
//! scrolls to is never read, and a paired computer sends one in a single frame.
use crate::git::{cat_file_size, cat_file_spec_ok, git_command, review_revs, FileDiffRequest};
use crate::gitpaths::blob;
use base64::{engine::general_purpose::STANDARD as B64, Engine as _};
use serde::{Deserialize, Serialize};
use std::io::{BufRead, BufReader, Read, Write};
use std::path::Path;
use std::process::Stdio;

pub(crate) const MAX_BYTES: u64 = 25 * 1024 * 1024;

const LFS_POINTER: &[u8] = b"version https://git-lfs.github.com/spec/";
/// Longer than any Git LFS pointer.
const POINTER_MAX_BYTES: usize = 1024;

#[derive(Deserialize, Clone, Copy, Debug, PartialEq)]
#[serde(rename_all = "lowercase")]
pub enum Side {
    Old,
    New,
}

#[derive(Debug, PartialEq)]
pub(crate) enum Version {
    /// The picture was added, or is gone.
    Absent,
    /// Past the limit; how many bytes it has.
    TooLarge(u64),
    /// Kept in Git LFS, and this computer doesn't have the file itself.
    NotDownloaded,
    Picture(Vec<u8>),
}

#[derive(Serialize, Debug, PartialEq)]
#[serde(rename_all = "camelCase", tag = "state")]
pub enum ImageVersion {
    Absent,
    TooLarge {
        size: u64,
    },
    NotDownloaded,
    #[serde(rename_all = "camelCase")]
    Shown {
        size: u64,
        mime_type: String,
        data: String,
    },
}

/// `side` of the changed picture `file`, as `git_file_diffs` reads the same file
/// for the same `source`, `base` and `head`.
#[tauri::command(async)]
pub fn git_image_version(
    cwd: String,
    file: FileDiffRequest,
    side: Side,
    source: String,
    base: String,
    head: Option<String>,
    max_bytes: u64,
) -> Result<ImageVersion, String> {
    let revs = review_revs(&cwd, &source, base, head)?;
    let max = max_bytes.min(MAX_BYTES);
    Ok(match version(&cwd, &file, side, revs, max)? {
        Version::Absent => ImageVersion::Absent,
        Version::TooLarge(size) => ImageVersion::TooLarge { size },
        Version::NotDownloaded => ImageVersion::NotDownloaded,
        Version::Picture(bytes) => ImageVersion::Shown {
            size: bytes.len() as u64,
            mime_type: crate::notes_cmds::mime_for(Path::new(named(&file, side)), &bytes),
            data: B64.encode(&bytes),
        },
    })
}

/// What the picture is called on `side`.
pub(crate) fn named(file: &FileDiffRequest, side: Side) -> &str {
    match (&file.old_path, side) {
        (Some(was), Side::Old) => was,
        _ => &file.path,
    }
}

/// Without `revs`, what's committed against what's on disk.
pub(crate) fn version(
    cwd: &str,
    file: &FileDiffRequest,
    side: Side,
    revs: Option<(String, String)>,
    max: u64,
) -> Result<Version, String> {
    let was = named(file, Side::Old);
    match (revs, side) {
        (Some((from, _)), Side::Old) => committed(cwd, &blob(&from, was), max),
        (Some((_, to)), Side::New) => committed(cwd, &blob(&to, &file.path), max),
        (None, Side::New) if file.status.as_deref() == Some("deleted") => Ok(Version::Absent),
        (None, Side::New) => on_disk(cwd, &file.path, max),
        (None, Side::Old) => {
            let found = committed(cwd, &blob("HEAD", was), max)?;
            if found != Version::Absent || file.status.as_deref() != Some("renamed") {
                return Ok(found);
            }
            match crate::gitdiscards::rename_sources(cwd, &[&file.path]).first() {
                Some(src) => committed(cwd, &blob("HEAD", src), max),
                None => Ok(Version::Absent),
            }
        }
    }
}

fn on_disk(cwd: &str, path: &str, max: u64) -> Result<Version, String> {
    let bytes = match crate::sshexec::remote_project_for_path(cwd) {
        Some(ssh) => crate::file_download::read_from_host(&ssh, cwd, path, max)?.1,
        None => {
            let file = Path::new(cwd).join(path);
            let size = match std::fs::metadata(&file) {
                Ok(meta) => meta.len(),
                Err(e) if e.kind() == std::io::ErrorKind::NotFound => return Ok(Version::Absent),
                Err(e) => return Err(e.to_string()),
            };
            if size > max {
                return Ok(Version::TooLarge(size));
            }
            std::fs::read(&file).map_err(|e| e.to_string())?
        }
    };
    Ok(match pointed_size(&bytes) {
        Some(_) => Version::NotDownloaded,
        None => Version::Picture(bytes),
    })
}

fn committed(cwd: &str, spec: &str, max: u64) -> Result<Version, String> {
    let found = read_blob(cwd, spec, max)?;
    let Version::Picture(bytes) = &found else {
        return Ok(found);
    };
    match pointed_size(bytes) {
        None => Ok(found),
        Some(size) if size > max => Ok(Version::TooLarge(size)),
        Some(_) => Ok(from_lfs(cwd, spec)),
    }
}

/// The size a Git LFS pointer gives for the file it stands in for.
fn pointed_size(bytes: &[u8]) -> Option<u64> {
    if bytes.len() > POINTER_MAX_BYTES || !bytes.starts_with(LFS_POINTER) {
        return None;
    }
    let size = std::str::from_utf8(bytes)
        .ok()?
        .lines()
        .find_map(|line| line.strip_prefix("size "))?;
    size.trim().parse().ok()
}

/// The file itself, the way a checkout would get it.
fn from_lfs(cwd: &str, spec: &str) -> Version {
    let out = crate::gitorigin::quiet_git_command(cwd, &["cat-file", "--filters", spec])
        .stderr(Stdio::null())
        .output();
    match out {
        Ok(out) if out.status.success() && pointed_size(&out.stdout).is_none() => {
            Version::Picture(out.stdout)
        }
        _ => Version::NotDownloaded,
    }
}

/// Its size comes first, so one past the limit is let go of unread.
fn read_blob(cwd: &str, spec: &str, max: u64) -> Result<Version, String> {
    if !cat_file_spec_ok(spec) {
        return Ok(Version::Absent);
    }
    let mut child = git_command(cwd, &["cat-file", "--batch"], &[])
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::null())
        .spawn()
        .map_err(|e| e.to_string())?;
    let read = (|| {
        let mut stdin = child.stdin.take().ok_or("cat-file stdin unavailable")?;
        writeln!(stdin, "{spec}").map_err(|e| e.to_string())?;
        drop(stdin);
        let mut out = BufReader::new(child.stdout.take().ok_or("cat-file stdout unavailable")?);
        let mut header = String::new();
        out.read_line(&mut header).map_err(|e| e.to_string())?;
        if header.is_empty() {
            return Err("Couldn't read this picture from git.".to_string());
        }
        let Some(size) = cat_file_size(&header) else {
            return Ok(Version::Absent);
        };
        if size as u64 > max {
            return Ok(Version::TooLarge(size as u64));
        }
        let mut bytes = vec![0u8; size];
        out.read_exact(&mut bytes).map_err(|e| e.to_string())?;
        Ok(Version::Picture(bytes))
    })();
    let _ = child.kill();
    let _ = child.wait();
    read
}

#[cfg(test)]
#[path = "gitimages_tests.rs"]
pub(crate) mod tests;
