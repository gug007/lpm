// Whether Kokoro's model and a voice are already downloaded. Hugging Face is
// asked about each file on every load even then, which delays the first sound
// by about a second, and by much more on a poor connection.
use std::ffi::OsString;
use std::path::{Path, PathBuf};

const REPO: &str = "models--hexgrad--Kokoro-82M";
const MODEL: [&str; 2] = ["config.json", "kokoro-v1_0.pth"];

pub(super) fn downloaded(voice: &str) -> bool {
    hub(|key| std::env::var_os(key), dirs::home_dir()).is_some_and(|hub| has(&hub, voice))
}

/// Where Hugging Face keeps its downloads, as its own library works it out. A
/// place read wrongly has no voice in it, and Kokoro then asks as before.
fn hub(env: impl Fn(&str) -> Option<OsString>, home: Option<PathBuf>) -> Option<PathBuf> {
    if let Some(hub) = env("HF_HUB_CACHE").or_else(|| env("HUGGINGFACE_HUB_CACHE")) {
        return Some(hub.into());
    }
    let hf = match env("HF_HOME") {
        Some(hf) => PathBuf::from(hf),
        None => env("XDG_CACHE_HOME")
            .map(PathBuf::from)
            .or_else(|| home.map(|h| h.join(".cache")))?
            .join("huggingface"),
    };
    Some(hf.join("hub"))
}

fn has(hub: &Path, voice: &str) -> bool {
    let repo = hub.join(REPO);
    let Ok(revision) = std::fs::read_to_string(repo.join("refs/main")) else {
        return false;
    };
    let snapshot = repo.join("snapshots").join(revision.trim());
    MODEL.iter().all(|file| snapshot.join(file).is_file())
        && snapshot.join(format!("voices/{voice}.pt")).is_file()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_a_voice_with_its_model_counts() {
        let dir = tempfile::tempdir().unwrap();
        assert!(!has(dir.path(), "af_heart"));
        let repo = dir.path().join(REPO);
        let snapshot = repo.join("snapshots/abc123");
        std::fs::create_dir_all(snapshot.join("voices")).unwrap();
        std::fs::create_dir_all(repo.join("refs")).unwrap();
        std::fs::write(repo.join("refs/main"), "abc123\n").unwrap();
        std::fs::write(snapshot.join("config.json"), "{}").unwrap();
        std::fs::write(snapshot.join("voices/af_heart.pt"), "").unwrap();
        assert!(!has(dir.path(), "af_heart"));
        std::fs::write(snapshot.join("kokoro-v1_0.pth"), "").unwrap();
        assert!(has(dir.path(), "af_heart"));
        assert!(!has(dir.path(), "am_adam"));
    }

    #[test]
    fn the_hub_is_where_hugging_face_looks() {
        let at = |set: &[(&str, &str)]| {
            let set: Vec<(String, OsString)> =
                set.iter().map(|(k, v)| (k.to_string(), v.into())).collect();
            hub(
                move |key| set.iter().find(|(k, _)| k == key).map(|(_, v)| v.clone()),
                Some("/home/me".into()),
            )
            .unwrap()
        };
        assert_eq!(at(&[]), Path::new("/home/me/.cache/huggingface/hub"));
        assert_eq!(
            at(&[("XDG_CACHE_HOME", "/c")]),
            Path::new("/c/huggingface/hub")
        );
        assert_eq!(
            at(&[("XDG_CACHE_HOME", "/c"), ("HF_HOME", "/hf")]),
            Path::new("/hf/hub")
        );
        assert_eq!(
            at(&[("HF_HOME", "/hf"), ("HF_HUB_CACHE", "/h")]),
            Path::new("/h")
        );
    }
}
