// Downloads Phonon's model and voices into lpm's own folder, each file checked
// against the one lpm was tested with.
use super::voices::{self, VOICES};
use crate::updates::run_off_worker;
use sha2::{Digest, Sha256};
use std::io::{Read, Write};
use std::path::{Path, PathBuf};
use std::time::Duration;

const CONNECT: Duration = Duration::from_secs(30);
// How long the server may send nothing. It starts again with every part that
// arrives, so a slow connection still gets there.
const SILENT: Duration = Duration::from_secs(60);

const MODEL: &str =
    "https://huggingface.co/gradium/phonon-31m-en/resolve/92741c5b07d085ff840e26fea8ce43110b87852f";
const VOICE: &str = "https://huggingface.co/gradium/phonon-voices/resolve/48cc4f312168a83651a71485b58640f09ad4bc36/voices";

// How long the last step is tried for. Windows won't move a folder while a
// virus scanner still reads the files just written to it.
const MOVES: u32 = 30;
const BETWEEN_TRIES: Duration = Duration::from_millis(100);

struct File {
    url: String,
    /// Where it goes in Phonon's folder.
    place: PathBuf,
    size: u64,
    sha256: &'static str,
}

fn files() -> Vec<File> {
    let model = |name: &str, size, sha256| File {
        url: format!("{MODEL}/{name}"),
        place: name.into(),
        size,
        sha256,
    };
    let mut all = vec![
        model(
            "config.json",
            4_634,
            "b5d0f88353638370d94035b7d73d7d6577c0554d78f8d7ecfd40490aae39ae85",
        ),
        model(
            "tokenizer.json",
            277_967,
            "691a00068fa7b989f2f3e5ae5daa2d1a5bb319f2d5360deafcfb19a8bb6e7936",
        ),
        model(
            "model.q8.gguf",
            64_512_352,
            "a7d9aad2cd6dc66473f24a08bc6d2939030ef4d751ef82349361fbef3272dbae",
        ),
    ];
    all.extend(VOICES.iter().map(|voice| File {
        url: format!("{VOICE}/{}.safetensors", voice.id),
        place: voice_place(voice),
        size: voices::SIZE,
        sha256: voice.sha256,
    }));
    all
}

pub(super) fn voice_place(voice: &voices::Voice) -> PathBuf {
    Path::new("voices").join(format!("{}.safetensors", voice.name))
}

pub(super) fn dir() -> PathBuf {
    crate::config::lpm_dir().join("phonon")
}

pub(super) fn installed() -> bool {
    whole(&dir(), &files())
}

fn whole(dir: &Path, files: &[File]) -> bool {
    files.iter().all(|file| {
        std::fs::metadata(dir.join(&file.place))
            .is_ok_and(|meta| meta.is_file() && meta.len() == file.size)
    })
}

/// Waits until no other install or removal is under way, in this lpm or another
/// with the same data. Others wait until the file is dropped.
fn our_turn(lock: &Path) -> Result<std::fs::File, String> {
    let failed = |e: std::io::Error| format!("open {}: {e}", lock.display());
    if let Some(folder) = lock.parent() {
        std::fs::create_dir_all(folder).map_err(failed)?;
    }
    let file = std::fs::File::create(lock).map_err(failed)?;
    while let Ok(false) = crate::fsperm::try_lock_exclusive(&file) {
        std::thread::sleep(BETWEEN_TRIES);
    }
    Ok(file)
}

fn lock() -> PathBuf {
    crate::config::lpm_dir().join("phonon.lock")
}

/// Calls `tell` with each percent of the download.
pub(super) fn install(tell: impl Fn(u8) + Send + 'static) -> Result<(), String> {
    let _ours = our_turn(&lock())?;
    // A request that waited for another's install finds Phonon there.
    if installed() {
        return Ok(());
    }
    let landing = crate::config::lpm_dir().join("phonon-download");
    let _ = std::fs::remove_dir_all(&landing);
    let to = landing.clone();
    let done = run_off_worker(move || download(&to, tell)).and_then(|()| {
        let dir = dir();
        move_in(&landing, &dir, MOVES).map_err(|e| format!("put Phonon in {}: {e}", dir.display()))
    });
    let _ = std::fs::remove_dir_all(&landing);
    done
}

fn move_in(from: &Path, to: &Path, tries: u32) -> std::io::Result<()> {
    for _ in 1..tries {
        let _ = std::fs::remove_dir_all(to);
        if std::fs::rename(from, to).is_ok() {
            return Ok(());
        }
        std::thread::sleep(BETWEEN_TRIES);
    }
    let _ = std::fs::remove_dir_all(to);
    std::fs::rename(from, to)
}

pub(super) fn uninstall() -> Result<(), String> {
    let _ours = our_turn(&lock())?;
    match std::fs::remove_dir_all(dir()) {
        Err(e) if e.kind() != std::io::ErrorKind::NotFound => {
            Err(format!("remove {}: {e}", dir().display()))
        }
        _ => Ok(()),
    }
}

fn download(landing: &Path, tell: impl Fn(u8)) -> Result<(), String> {
    let client = reqwest::blocking::Client::builder()
        .connect_timeout(CONNECT)
        .timeout(SILENT)
        .user_agent("lpm")
        .build()
        .map_err(|e| e.to_string())?;
    let files = files();
    let total: u64 = files.iter().map(|file| file.size).sum();
    let (mut arrived, mut told) = (0, None);
    for file in &files {
        let from = client
            .get(&file.url)
            .send()
            .and_then(|answer| answer.error_for_status())
            .map_err(|e| format!("download Phonon: {e}"))?;
        save(from, &landing.join(&file.place), file, |bytes| {
            arrived += bytes;
            let percent = percent(arrived, total);
            if told != Some(percent) {
                told = Some(percent);
                tell(percent);
            }
        })?;
    }
    Ok(())
}

/// The last percent waits for the end.
fn percent(arrived: u64, total: u64) -> u8 {
    (arrived * 100 / total.max(1)).min(99) as u8
}

fn save(
    from: impl Read,
    to: &Path,
    file: &File,
    mut arrived: impl FnMut(u64),
) -> Result<(), String> {
    let failed = |e: std::io::Error| format!("save {}: {e}", to.display());
    if let Some(folder) = to.parent() {
        std::fs::create_dir_all(folder).map_err(failed)?;
    }
    let mut out = std::fs::File::create(to).map_err(failed)?;
    // One byte past its size is enough to tell it's another file.
    let mut from = from.take(file.size + 1);
    let mut hash = Sha256::new();
    let mut part = vec![0; 64 * 1024];
    loop {
        let read = from
            .read(&mut part)
            .map_err(|e| format!("download Phonon: {e}"))?;
        if read == 0 {
            break;
        }
        hash.update(&part[..read]);
        out.write_all(&part[..read]).map_err(failed)?;
        arrived(read as u64);
    }
    if hex::encode(hash.finalize()) != file.sha256 {
        return Err(format!(
            "{} didn't arrive whole. Try again.",
            file.place.display()
        ));
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    const ABC: &str = "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad";

    fn file(size: u64) -> File {
        File {
            url: String::new(),
            place: "voices/A.safetensors".into(),
            size,
            sha256: ABC,
        }
    }

    #[test]
    fn a_file_is_kept_only_when_it_is_the_one_expected() {
        let dir = tempfile::tempdir().unwrap();
        let to = dir.path().join("voices/A.safetensors");
        let mut arrived = 0;
        save(&b"abc"[..], &to, &file(3), |bytes| arrived += bytes).unwrap();
        assert_eq!(arrived, 3);
        assert!(whole(dir.path(), &[file(3)]));
        for other in [&b"abd"[..], b"ab", b"abcd"] {
            assert!(save(other, &to, &file(3), |_| {}).is_err());
        }
    }

    #[test]
    fn half_an_install_is_none() {
        let dir = tempfile::tempdir().unwrap();
        assert!(!whole(dir.path(), &[file(3)]));
        std::fs::create_dir(dir.path().join("voices")).unwrap();
        std::fs::write(dir.path().join("voices/A.safetensors"), "ab").unwrap();
        assert!(!whole(dir.path(), &[file(3)]));
    }

    #[test]
    fn a_new_install_takes_the_place_of_a_broken_one() {
        let dir = tempfile::tempdir().unwrap();
        let (from, to) = (dir.path().join("new"), dir.path().join("phonon"));
        for (folder, file) in [(&from, "whole"), (&to, "half")] {
            std::fs::create_dir(folder).unwrap();
            std::fs::write(folder.join(file), "").unwrap();
        }
        move_in(&from, &to, 2).unwrap();
        assert!(to.join("whole").exists() && !to.join("half").exists() && !from.exists());
        assert!(move_in(&from, &to, 2).is_err());
    }

    #[test]
    fn a_second_install_waits_for_the_first() {
        let dir = tempfile::tempdir().unwrap();
        let lock = dir.path().join("lpm/phonon.lock");
        let first = our_turn(&lock).unwrap();
        let (tell, told) = std::sync::mpsc::channel();
        let second = std::thread::spawn(move || tell.send(our_turn(&lock).is_ok()));
        assert!(told.recv_timeout(Duration::from_millis(300)).is_err());
        drop(first);
        assert_eq!(told.recv_timeout(Duration::from_secs(5)), Ok(true));
        second.join().unwrap().unwrap();
    }

    #[test]
    fn every_file_has_a_place_and_a_checksum_of_its_own() {
        let files = files();
        let distinct = |of: fn(&File) -> String| {
            files
                .iter()
                .map(of)
                .collect::<std::collections::HashSet<_>>()
                .len()
        };
        assert_eq!(distinct(|f| f.place.display().to_string()), files.len());
        assert_eq!(distinct(|f| f.sha256.to_string()), files.len());
        assert!(files.iter().all(|f| f.sha256.len() == 64));
    }

    #[test]
    fn the_end_is_never_told_early() {
        assert_eq!(percent(0, 10), 0);
        assert_eq!(percent(5, 10), 50);
        assert_eq!(percent(10, 10), 99);
    }
}
