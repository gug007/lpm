//! Files fetched for a video's setup, and what is taken out of an archive.
use std::io::Read;
use std::path::{Component, Path, PathBuf};
use std::time::Duration;

const WAIT: Duration = Duration::from_secs(10 * 60);
const RETRIES: usize = 2;

pub(super) fn fetch(url: &str) -> Result<Vec<u8>, String> {
    let client = crate::lpm_skill_sources::github_client()?;
    let get = || {
        let answer = client.get(url).timeout(WAIT).send()?.error_for_status()?;
        answer.bytes()
    };
    (0..RETRIES)
        .fold(get(), |got, _| got.or_else(|_| get()))
        .map(|bytes| bytes.to_vec())
        .map_err(|e| format!("Couldn't download {url}: {e}"))
}

/// Unpacks a `.tar.gz`: each entry goes where `place` puts its path, and one it
/// puts nowhere is left out. Files keep their mode and time; a folder is only
/// made where there is none, since one that's there, or a link to it, is the user's.
pub(super) fn unpack(
    archive: impl Read,
    place: impl Fn(&Path) -> Option<PathBuf>,
) -> Result<(), String> {
    let mut archive = tar::Archive::new(flate2::read::GzDecoder::new(archive));
    for entry in archive.entries().map_err(|e| e.to_string())? {
        let mut entry = entry.map_err(|e| e.to_string())?;
        if entry.header().entry_type().is_dir() {
            continue;
        }
        let path = entry.path().map_err(|e| e.to_string())?.into_owned();
        let plain = path.components().all(|c| matches!(c, Component::Normal(_)));
        let Some(to) = place(&path).filter(|_| plain) else {
            continue;
        };
        if let Some(parent) = to.parent() {
            std::fs::create_dir_all(parent).map_err(|e| e.to_string())?;
        }
        entry
            .unpack(&to)
            .map_err(|e| format!("Couldn't write {}: {e}", to.display()))?;
    }
    Ok(())
}

#[cfg(test)]
pub(super) mod tests {
    use super::*;

    /// A `.tar.gz` of `files`, each as its path, text and time.
    pub fn packed(files: &[(&str, &str)], at: u64) -> Vec<u8> {
        let gz = flate2::write::GzEncoder::new(Vec::new(), flate2::Compression::fast());
        let mut tar = tar::Builder::new(gz);
        for (path, text) in files {
            let mut header = tar::Header::new_gnu();
            header.set_size(text.len() as u64);
            header.set_mode(0o755);
            header.set_mtime(at);
            tar.append_data(&mut header, path, text.as_bytes()).unwrap();
        }
        tar.into_inner().unwrap().finish().unwrap()
    }

    #[test]
    fn only_what_has_a_place_is_unpacked_with_its_time() {
        let dir = tempfile::tempdir().unwrap();
        let archive = packed(&[("top/keep/a.txt", "a"), ("top/other.txt", "b")], 1_000);
        unpack(archive.as_slice(), |path| {
            Some(dir.path().join(path.strip_prefix("top/keep").ok()?))
        })
        .unwrap();
        let kept: Vec<_> = std::fs::read_dir(dir.path()).unwrap().flatten().collect();
        assert_eq!(kept.len(), 1);
        assert_eq!(std::fs::read_to_string(kept[0].path()).unwrap(), "a");
        let time = kept[0].metadata().unwrap().modified().unwrap();
        assert_eq!(time, std::time::UNIX_EPOCH + Duration::from_secs(1_000));
    }

    #[test]
    fn a_cut_archive_is_an_error() {
        let archive = packed(&[("a.txt", &"long ".repeat(2_000))], 1_000);
        let dir = tempfile::tempdir().unwrap();
        let cut = &archive[..archive.len() / 2];
        assert!(unpack(cut, |path| Some(dir.path().join(path))).is_err());
    }
}
