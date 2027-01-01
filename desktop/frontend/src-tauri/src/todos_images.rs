//! A to-do's images. A pasted image, a phone's upload or a screenshot dragged
//! from its thumbnail sits in the temp folder, which lpm clears after a day and
//! macOS sooner, while a to-do can wait for weeks: so each to-do keeps its own
//! copies, and its text points at them.

use crate::config;
use crate::upload::{is_image_path, quote_image_path};
use std::collections::{HashMap, HashSet};
use std::ops::Range;
use std::path::{Path, PathBuf};
use std::time::Duration;

/// How long a deleted to-do's images stay, for its Undo.
const RETENTION: Duration = Duration::from_secs(24 * 60 * 60);

fn root() -> PathBuf {
    config::lpm_dir().join("todos")
}

pub(crate) fn own_dir(root: &Path, id: &str) -> Option<PathBuf> {
    let plain = !id.is_empty() && !id.starts_with('.') && !id.contains(['/', '\\']);
    plain.then(|| root.join(id))
}

/// `text` with each image it names from the temp folder, or from another
/// to-do's (an Undo puts a deleted one back), copied into to-do `id`'s own
/// folder and pointing at the copy. Any other path stays as written: it's a
/// file the owner means, which the agent may be asked to change.
pub fn keep(id: &str, text: &str) -> String {
    keep_in(&root(), &std::env::temp_dir(), id, text)
}

pub(crate) fn keep_in(root: &Path, temp: &Path, id: &str, text: &str) -> String {
    let Some(dir) = own_dir(root, id) else {
        return text.to_string();
    };
    let real = |p: &Path| std::fs::canonicalize(p).unwrap_or_else(|_| p.to_path_buf());
    let (temp, root) = (real(temp), real(root));
    let mut kept: HashMap<String, Option<String>> = HashMap::new();
    let mut out = String::with_capacity(text.len());
    let mut last = 0;
    for (span, path) in image_paths(text) {
        let copy = kept
            .entry(path.clone())
            .or_insert_with(|| copy_in(&dir, &temp, &root, Path::new(&path)))
            .clone();
        if let Some(copy) = copy {
            out.push_str(&text[last..span.start]);
            out.push_str(&quote_image_path(&copy));
            last = span.end;
        }
    }
    out.push_str(&text[last..]);
    out
}

fn copy_in(dir: &Path, temp: &Path, root: &Path, src: &Path) -> Option<String> {
    let src = std::fs::canonicalize(src).ok()?;
    let mine = std::fs::canonicalize(dir).is_ok_and(|d| src.starts_with(d));
    if mine || !(src.starts_with(temp) || src.starts_with(root)) || !src.is_file() {
        return None;
    }
    let bytes = std::fs::read(&src).ok()?;
    std::fs::create_dir_all(dir).ok()?;
    let dest = match copy_of(dir, &bytes) {
        Some(same) => same,
        None => {
            let ext = src.extension().map_or_else(
                || "png".into(),
                |e| e.to_string_lossy().to_ascii_lowercase(),
            );
            let dest = (1..)
                .map(|n| dir.join(format!("image-{n}.{ext}")))
                .find(|p| !p.exists())?;
            std::fs::write(&dest, &bytes).ok()?;
            dest
        }
    };
    Some(dest.to_string_lossy().into_owned())
}

/// The copy the to-do already has of this image, so saving a paste again keeps one.
fn copy_of(dir: &Path, bytes: &[u8]) -> Option<PathBuf> {
    std::fs::read_dir(dir)
        .ok()?
        .flatten()
        .map(|e| e.path())
        .find(|p| {
            p.metadata()
                .is_ok_and(|m| m.is_file() && m.len() == bytes.len() as u64)
                && std::fs::read(p).is_ok_and(|b| b == bytes)
        })
}

/// A deleted to-do's images are kept a while from now, not from when they were
/// added: writing a file inside moves the folder's time, which `sweep` reads.
pub fn release(id: &str) {
    if let Some(dir) = own_dir(&root(), id).filter(|d| d.is_dir()) {
        let _ = std::fs::write(dir.join(".released"), b"");
    }
}

/// Removes the folders of to-dos no longer listed, once they've been left a while.
pub fn sweep(live: &HashSet<String>) {
    sweep_in(&root(), live, RETENTION);
}

pub(crate) fn sweep_in(root: &Path, live: &HashSet<String>, retention: Duration) {
    let Ok(entries) = std::fs::read_dir(root) else {
        return;
    };
    for entry in entries.flatten() {
        if live.contains(entry.file_name().to_string_lossy().as_ref()) {
            continue;
        }
        let stale = entry
            .metadata()
            .and_then(|m| m.modified())
            .ok()
            .and_then(|m| m.elapsed().ok())
            .is_some_and(|age| age >= retention);
        if stale && entry.path().is_dir() {
            let _ = std::fs::remove_dir_all(entry.path());
        }
    }
}

/// Each absolute image path standing on its own in `text`, bare or in the
/// double quotes a paste gives one with spaces (`quote_image_path`): where it
/// sits, and the path. todoImages.ts reads a to-do's text the same way.
pub(crate) fn image_paths(text: &str) -> Vec<(Range<usize>, String)> {
    let mut found = Vec::new();
    let mut at = 0;
    while let Some(start) = text[at..]
        .find(|c: char| !c.is_whitespace())
        .map(|i| at + i)
    {
        let (end, path) = quoted(text, start).unwrap_or_else(|| {
            let end = text[start..]
                .find(char::is_whitespace)
                .map_or(text.len(), |i| start + i);
            (end, text[start..end].to_string())
        });
        if is_image_path(&path) && Path::new(&path).is_absolute() {
            found.push((start..end, path));
        }
        at = end;
    }
    found
}

/// The path in a double-quoted word starting at `start`, and where the word ends.
fn quoted(text: &str, start: usize) -> Option<(usize, String)> {
    let rest = text[start..].strip_prefix('"')?;
    let mut path = String::new();
    let mut chars = rest.char_indices();
    while let Some((i, c)) = chars.next() {
        match c {
            '"' => {
                let end = start + 1 + i + 1;
                let alone = text[end..].chars().next().is_none_or(char::is_whitespace);
                return alone.then_some((end, path));
            }
            '\\' if matches!(rest[i + 1..].chars().next(), Some('"' | '\\')) => {
                path.push(chars.next()?.1);
            }
            '\n' => return None,
            c => path.push(c),
        }
    }
    None
}

#[cfg(test)]
#[path = "todos_images_tests.rs"]
mod tests;
