use crate::config;
use crate::notifychannels::{self, NotificationChannel, NotificationEvent};
use crate::quiethours::Standing;
use crate::rt::AppHandle;
use crate::status::{now_millis, StatusEntry};
use serde_json::Value;
use std::path::PathBuf;
use tauri::Emitter;
use tauri_plugin_dialog::DialogExt;

/// Carries a status transition to the machines paired with this one, so a host
/// with nobody at it can still be heard. Forwarded verbatim to authed peers
/// (`peer::FORWARDED_EVENTS`); the payload is a `StatusSound` object, and every
/// reader also accepts the bare status value older hosts sent.
pub const STATUS_SOUND_EVENT: &str = "status-sound";

/// What a paired Mac needs to chime and post a banner for a host's agent: the
/// status value plus what the host's own banner says about it — the names it
/// shows for the project and the tab, how long the turn took, the start of the
/// answer — so the banner reads the same as it would on the host's own screen.
#[derive(serde::Serialize, serde::Deserialize, Clone, Debug, PartialEq, Default)]
pub struct StatusSound {
    pub value: String,
    #[serde(default)]
    pub project: String,
    #[serde(default)]
    pub terminal: String,
    #[serde(rename = "elapsedMs", default, skip_serializing_if = "Option::is_none")]
    pub elapsed_ms: Option<u64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub answer: Option<String>,
    /// The project's own name on the machine it runs on, and the one it was
    /// duplicated from, so a Mac it is handed to can find its setting for the
    /// project (projectnotify.rs). Empty from a host from before them.
    #[serde(
        rename = "projectId",
        default,
        skip_serializing_if = "String::is_empty"
    )]
    pub project_id: String,
    #[serde(
        rename = "originalId",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    pub original_id: Option<String>,
    /// The tab on the machine it runs in, so a Mac in quiet hours can tell its
    /// later news from another tab's.
    #[serde(rename = "paneId", default, skip_serializing_if = "String::is_empty")]
    pub pane_id: String,
}

/// A `StatusSound` value: news that a turn is still paused (pausedturn.rs),
/// told like a finish, under the same switches, but never as one. Not a status
/// value — the entry stays Running — so a Mac or phone from before it says
/// nothing, or names it as is.
pub const PAUSED_NEWS: &str = "Paused";

impl StatusSound {
    /// Reads either payload shape: the object above, or the bare value string
    /// a host from before names rode along still emits.
    pub fn from_payload(payload: &serde_json::Value) -> Option<Self> {
        if let Some(value) = payload.as_str() {
            return Some(Self {
                value: value.to_string(),
                ..Self::default()
            });
        }
        serde_json::from_value(payload.clone()).ok()
    }

    /// A transition as this machine tells it, all but the answer, which
    /// waits on the transcript (statusbanner.rs).
    pub fn of(app: &AppHandle, project: &str, entry: &StatusEntry) -> Self {
        Self {
            value: entry.value.clone(),
            project: config::project_display_name(project),
            terminal: crate::remote::terminal_label(app, &entry.pane_id).unwrap_or_default(),
            elapsed_ms: entry.turn_elapsed_ms(now_millis()),
            answer: None,
            ..Self::default()
        }
    }

    /// This news, naming the project and tab it is about as this machine knows them.
    pub fn addressed(mut self, project: &str, pane_id: &str) -> Self {
        self.pane_id = pane_id.to_string();
        self.project_id = project.to_string();
        self.original_id = config::peek_parent(project);
        self
    }
}

#[cfg(target_os = "macos")]
const SOUND_EXTS: &[&str] = &["aiff"];
#[cfg(all(unix, not(target_os = "macos")))]
const SOUND_EXTS: &[&str] = &["oga", "ogg", "wav"];
#[cfg(windows)]
const SOUND_EXTS: &[&str] = &["wav"];

#[cfg(target_os = "macos")]
const PICKABLE_AUDIO: &[&str] = &["wav", "aiff", "aif", "mp3", "m4a", "aac", "caf", "flac"];
#[cfg(all(unix, not(target_os = "macos")))]
const PICKABLE_AUDIO: &[&str] = &["wav", "oga", "ogg", "flac", "aiff", "aif", "mp3"];
// PlaySound reads WAV only.
#[cfg(windows)]
const PICKABLE_AUDIO: &[&str] = &["wav"];

fn sounds_dir() -> PathBuf {
    #[cfg(target_os = "macos")]
    {
        PathBuf::from("/System/Library/Sounds")
    }
    #[cfg(all(unix, not(target_os = "macos")))]
    {
        PathBuf::from("/usr/share/sounds/freedesktop/stereo")
    }
    #[cfg(windows)]
    {
        std::env::var_os("SystemRoot")
            .map(PathBuf::from)
            .unwrap_or_else(|| PathBuf::from(r"C:\Windows"))
            .join("Media")
    }
}

fn system_sound(name: &str) -> Option<PathBuf> {
    let dir = sounds_dir();
    SOUND_EXTS
        .iter()
        .map(|ext| dir.join(format!("{name}.{ext}")))
        .find(|p| p.is_file())
}

// Generated by assets/sounds/generate.py.
const CHIME_DONE: &[u8] = include_bytes!("../assets/sounds/done.wav");
const CHIME_WAITING: &[u8] = include_bytes!("../assets/sounds/waiting.wav");
const CHIME_ERROR: &[u8] = include_bytes!("../assets/sounds/error.wav");

/// The sets a project can sound with instead of Settings' sounds, each with
/// its finished, needs-you and error chimes.
const SOUND_SETS: &[(&str, [&[u8]; 3])] = &[
    (
        "bell",
        [
            include_bytes!("../assets/sounds/bell/done.wav"),
            include_bytes!("../assets/sounds/bell/waiting.wav"),
            include_bytes!("../assets/sounds/bell/error.wav"),
        ],
    ),
    (
        "marimba",
        [
            include_bytes!("../assets/sounds/marimba/done.wav"),
            include_bytes!("../assets/sounds/marimba/waiting.wav"),
            include_bytes!("../assets/sounds/marimba/error.wav"),
        ],
    ),
    (
        "soft",
        [
            include_bytes!("../assets/sounds/soft/done.wav"),
            include_bytes!("../assets/sounds/soft/waiting.wav"),
            include_bytes!("../assets/sounds/soft/error.wav"),
        ],
    ),
];

/// How a sound spec names one of the sets: `lpm:bell`. The colon keeps it apart
/// from a system sound's name, which is_safe_name never lets have one.
const SET_PREFIX: &str = "lpm:";

fn is_sound_set(name: &str) -> bool {
    SOUND_SETS.iter().any(|(set, _)| *set == name)
}

/// Whether `spec` names a sound a project can have in place of Settings': one
/// of the sets, a system sound or an audio file, as play_spec plays them.
pub fn is_sound_spec(spec: &str) -> bool {
    match spec.strip_prefix(SET_PREFIX) {
        Some(set) => is_sound_set(set),
        None => std::path::Path::new(spec).is_absolute() || is_safe_name(spec),
    }
}

/// The setting that picks an agent event's sound, and its built-in chime.
fn sound_of(event: NotificationEvent) -> Option<(&'static str, &'static str)> {
    match event {
        NotificationEvent::AgentDone => Some(("doneSound", "done")),
        NotificationEvent::AgentWaiting => Some(("waitingSound", "waiting")),
        NotificationEvent::AgentError => Some(("errorSound", "error")),
        _ => None,
    }
}

/// A status transition worth hearing, announced wherever someone can hear it.
///
/// On a Mac or any other desktop that's a chime right here. A headless Linux host
/// has no one at it and no audio stack to assume, so instead it hands the
/// transition to the Macs paired with it, which play it where the person actually
/// is. Those Macs apply their own sound settings to it, which is the right owner
/// of that choice: it's their speaker. `sound` is the project's own.
pub fn announce_status(
    app: &AppHandle,
    event: NotificationEvent,
    settings: &Value,
    sound: Option<&str>,
    standing: Option<Standing>,
    ran_ms: Option<u64>,
    news: &dyn Fn() -> StatusSound,
) {
    if cfg!(target_os = "macos") || !crate::sys::headless() {
        play_event_sound(event, settings, sound, standing, ran_ms);
    } else {
        let _ = app.emit(STATUS_SOUND_EVENT, news());
    }
}

/// The sound for an agent event, when the user wants that event heard: the
/// project's own when it has one (a set's chime for the event, or one sound for
/// them all), else Settings' sound for the event. In quiet hours it waits for
/// their end, when it plays if what it reports, `standing`, still holds.
/// `ran_ms` is how long the turn ran, where that is known.
pub fn play_event_sound(
    event: NotificationEvent,
    settings: &Value,
    sound: Option<&str>,
    standing: Option<Standing>,
    ran_ms: Option<u64>,
) {
    let Some((key, chime)) = sound_of(event) else {
        return;
    };
    if !notifychannels::enabled_in(settings, event, NotificationChannel::Sound)
        || too_quick(event, settings, ran_ms)
    {
        return;
    }
    let spec = sound.unwrap_or_else(|| {
        settings
            .get(key)
            .and_then(|v| v.as_str())
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .unwrap_or("chime")
    });
    if is_silent(spec) || crate::quiethours::keep_sound(spec, chime, standing) {
        return;
    }
    play_spec(spec, chime);
}

/// The setting for how many seconds a turn runs before its finish is worth a
/// sound. Unset, every finish is.
pub const DONE_AFTER_KEY: &str = "doneSoundAfter";
pub const DONE_AFTER: &[u64] = &[30, 60, 300];

/// Whether a turn that finished after `ran_ms` was too short to be heard. One
/// nobody saw start is heard.
fn too_quick(event: NotificationEvent, settings: &Value, ran_ms: Option<u64>) -> bool {
    let after = settings.get(DONE_AFTER_KEY).and_then(Value::as_u64);
    event == NotificationEvent::AgentDone
        && matches!((after, ran_ms), (Some(after), Some(ran)) if ran < after * 1000)
}

fn is_silent(spec: &str) -> bool {
    spec.eq_ignore_ascii_case("none")
}

pub(crate) fn play_spec(spec: &str, event: &str) {
    if is_silent(spec) {
        return;
    }
    let path = match resolve(spec) {
        Sound::File(path) => Some(path),
        Sound::Chime(set) => chime_path(set, event),
    };
    if let Some(path) = path {
        play_file(&path);
    }
}

#[derive(Debug, PartialEq)]
enum Sound<'a> {
    File(PathBuf),
    /// lpm's own, of the set named or the default one.
    Chime(Option<&'a str>),
}

/// What a sound spec plays. A sound that's no longer there, such as a file
/// moved since it was picked, gives way to the default chime: the setting still
/// asks to be told.
fn resolve(spec: &str) -> Sound<'_> {
    if let Some(set) = spec.strip_prefix(SET_PREFIX) {
        return Sound::Chime(Some(set).filter(|set| is_sound_set(set)));
    }
    let file = if std::path::Path::new(spec).is_absolute() {
        Some(PathBuf::from(spec)).filter(|p| p.is_file())
    } else if is_safe_name(spec) && !spec.eq_ignore_ascii_case("chime") {
        system_sound(spec)
    } else {
        None
    };
    file.map_or(Sound::Chime(None), Sound::File)
}

#[cfg(target_os = "macos")]
fn play_file(path: &std::path::Path) {
    if let Ok(mut child) = std::process::Command::new("afplay").arg(path).spawn() {
        std::thread::spawn(move || {
            let _ = child.wait();
        });
    }
}

/// Chimes are for the machine a person is sitting at: a headless host's go to
/// the paired Mac and phone instead, so it plays nothing. A desktop plays
/// through whichever player its audio stack ships.
#[cfg(all(unix, not(target_os = "macos")))]
fn play_file(path: &std::path::Path) {
    use std::process::Stdio;
    const PLAYERS: &[(&str, &[&str])] = &[
        ("paplay", &[]),
        ("pw-play", &[]),
        ("canberra-gtk-play", &["-f"]),
        ("aplay", &["-q"]),
    ];
    static PLAYER: std::sync::OnceLock<Option<usize>> = std::sync::OnceLock::new();
    if crate::sys::headless() {
        return;
    }
    let Some(i) =
        *PLAYER.get_or_init(|| PLAYERS.iter().position(|(bin, _)| crate::sys::which(bin)))
    else {
        return;
    };
    let (bin, args) = PLAYERS[i];
    if bin == "aplay" && path.extension().and_then(|e| e.to_str()) != Some("wav") {
        return;
    }
    let spawned = std::process::Command::new(bin)
        .args(args)
        .arg(path)
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .spawn();
    if let Ok(mut child) = spawned {
        std::thread::spawn(move || {
            let _ = child.wait();
        });
    }
}

#[cfg(windows)]
fn play_file(path: &std::path::Path) {
    use std::os::windows::ffi::OsStrExt;
    use windows_sys::Win32::Media::Audio::{PlaySoundW, SND_ASYNC, SND_FILENAME, SND_NODEFAULT};
    let wide: Vec<u16> = path.as_os_str().encode_wide().chain([0]).collect();
    unsafe {
        PlaySoundW(
            wide.as_ptr(),
            std::ptr::null_mut(),
            SND_FILENAME | SND_ASYNC | SND_NODEFAULT,
        );
    }
}

// Reject anything but a bare name so a system-sound value can't escape the
// sounds folder. Linux and Windows name theirs with dashes and spaces.
fn is_safe_name(name: &str) -> bool {
    !name.is_empty()
        && name.chars().all(|c| {
            c.is_ascii_alphanumeric()
                || (!cfg!(target_os = "macos") && matches!(c, '-' | '_' | ' '))
        })
}

fn chime_bytes(set: Option<&str>, event: &str) -> Option<&'static [u8]> {
    let index = ["done", "waiting", "error"]
        .iter()
        .position(|e| *e == event)?;
    match set {
        None => Some([CHIME_DONE, CHIME_WAITING, CHIME_ERROR][index]),
        Some(set) => SOUND_SETS
            .iter()
            .find(|(name, _)| *name == set)
            .map(|(_, chimes)| chimes[index]),
    }
}

// The players need a real path, so extract the embedded chime to ~/.lpm/sounds once.
fn chime_path(set: Option<&str>, event: &str) -> Option<PathBuf> {
    let bytes = chime_bytes(set, event)?;
    let dir = config::lpm_dir().join("sounds");
    let path = dir.join(match set {
        Some(set) => format!("{set}-{event}.wav"),
        None => format!("{event}.wav"),
    });
    let stale = std::fs::metadata(&path)
        .map(|m| m.len() as usize != bytes.len())
        .unwrap_or(true);
    if stale {
        let _ = std::fs::create_dir_all(&dir);
        if std::fs::write(&path, bytes).is_err() {
            return None;
        }
    }
    Some(path)
}

fn system_sounds() -> Vec<String> {
    let Ok(entries) = std::fs::read_dir(sounds_dir()) else {
        return Vec::new();
    };
    let mut names: Vec<String> = entries
        .flatten()
        .filter_map(|e| {
            let p = e.path();
            let ext = p.extension().and_then(|x| x.to_str())?;
            if SOUND_EXTS.contains(&ext) {
                p.file_stem().and_then(|s| s.to_str()).map(String::from)
            } else {
                None
            }
        })
        .collect();
    names.sort();
    names.dedup();
    names
}

#[tauri::command]
pub fn list_system_sounds() -> Vec<String> {
    system_sounds()
}

#[tauri::command]
pub fn play_sound_preview(name: String, event: String) {
    play_spec(&name, &event);
}

#[tauri::command]
pub async fn pick_audio_file(app: AppHandle) -> Result<String, String> {
    let picked = crate::files::pick_path(app, |app| {
        app.dialog()
            .file()
            .set_title("Choose a notification sound")
            .add_filter("Audio", PICKABLE_AUDIO)
            .blocking_pick_file()
    })
    .await?;
    match picked {
        Some(p) => Ok(p.to_string_lossy().into_owned()),
        None => Ok(String::new()),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn agent_events_have_sounds_and_the_rest_do_not() {
        assert_eq!(
            sound_of(NotificationEvent::AgentDone),
            Some(("doneSound", "done"))
        );
        assert_eq!(
            sound_of(NotificationEvent::AgentWaiting),
            Some(("waitingSound", "waiting"))
        );
        assert_eq!(
            sound_of(NotificationEvent::AgentError),
            Some(("errorSound", "error"))
        );
        assert_eq!(sound_of(NotificationEvent::Automation), None);
    }

    #[test]
    fn only_a_quick_finish_is_too_quick_to_hear() {
        use NotificationEvent::{AgentDone, AgentError, AgentWaiting};
        let after_a_minute = serde_json::json!({ "doneSoundAfter": 60 });
        assert!(too_quick(AgentDone, &after_a_minute, Some(20_000)));
        assert!(!too_quick(AgentDone, &after_a_minute, Some(180_000)));
        assert!(!too_quick(AgentDone, &after_a_minute, None));
        assert!(!too_quick(AgentWaiting, &after_a_minute, Some(1_000)));
        assert!(!too_quick(AgentError, &after_a_minute, Some(1_000)));
        assert!(!too_quick(AgentDone, &serde_json::json!({}), Some(1_000)));
    }

    #[test]
    fn a_sound_no_longer_there_gives_way_to_the_chime() {
        let dir = tempfile::tempdir().unwrap();
        let bell = dir.path().join("my bell.wav");
        std::fs::write(&bell, b"RIFF").unwrap();
        let spec = bell.to_str().unwrap();
        assert_eq!(resolve(spec), Sound::File(bell.clone()));
        std::fs::remove_file(&bell).unwrap();
        assert_eq!(resolve(spec), Sound::Chime(None));
        assert_eq!(resolve("No Such System Sound"), Sound::Chime(None));
        assert_eq!(resolve("lpm:no-such-set"), Sound::Chime(None));
    }

    #[test]
    fn a_chime_plays_from_the_set_it_names() {
        assert_eq!(resolve("chime"), Sound::Chime(None));
        assert_eq!(resolve("lpm:bell"), Sound::Chime(Some("bell")));
    }

    #[test]
    fn status_sound_reads_both_payload_shapes() {
        let bare = serde_json::json!("Done");
        assert_eq!(
            StatusSound::from_payload(&bare),
            Some(StatusSound {
                value: "Done".into(),
                ..StatusSound::default()
            })
        );
        let named = serde_json::json!({
            "value": "Waiting",
            "project": "Web App-a1b2c3",
            "terminal": "refactor auth",
        });
        assert_eq!(
            StatusSound::from_payload(&named),
            Some(StatusSound {
                value: "Waiting".into(),
                project: "Web App-a1b2c3".into(),
                terminal: "refactor auth".into(),
                ..StatusSound::default()
            })
        );
        assert_eq!(StatusSound::from_payload(&serde_json::json!(null)), None);
        assert_eq!(
            StatusSound::from_payload(&serde_json::json!({ "project": "x" })),
            None,
            "a value is the one required field"
        );
    }

    #[test]
    fn status_sound_carries_what_the_banner_says() {
        let done = StatusSound {
            value: "Done".into(),
            project: "web".into(),
            terminal: "tests".into(),
            elapsed_ms: Some(61_000),
            answer: Some("All 42 tests pass.".into()),
            ..StatusSound::default()
        };
        let payload = serde_json::to_value(&done).unwrap();
        assert_eq!(payload["elapsedMs"], 61_000);
        assert_eq!(StatusSound::from_payload(&payload), Some(done));
    }

    #[test]
    fn is_safe_name_blocks_traversal_and_shell() {
        assert!(is_safe_name("Glass"));
        assert!(is_safe_name("Submarine"));
        assert!(!is_safe_name("../../bin/sh"));
        assert!(!is_safe_name("Glass; rm -rf /"));
        assert!(!is_safe_name("Glass.aiff"));
        assert!(!is_safe_name(""));
        assert!(!is_safe_name(r"..\..\Windows\win"));
    }

    #[cfg(not(target_os = "macos"))]
    #[test]
    fn freedesktop_and_windows_sound_names_are_safe() {
        assert!(is_safe_name("dialog-information"));
        assert!(is_safe_name("Windows Notify System Generic"));
    }

    #[cfg(target_os = "macos")]
    #[test]
    fn mac_system_sounds_are_aiff_names() {
        let sounds = system_sounds();
        assert!(sounds.iter().any(|s| s == "Glass"), "{sounds:?}");
        assert_eq!(
            system_sound("Glass"),
            Some(PathBuf::from("/System/Library/Sounds/Glass.aiff"))
        );
    }

    #[test]
    fn embedded_chimes_are_valid_wav() {
        let sets = [None, Some("bell"), Some("marimba"), Some("soft")];
        for set in sets {
            for ev in ["done", "waiting", "error"] {
                let bytes = chime_bytes(set, ev).unwrap();
                assert!(bytes.len() > 44, "{set:?} {ev} chime too small");
                assert_eq!(&bytes[0..4], b"RIFF", "{set:?} {ev} not RIFF");
                assert_eq!(&bytes[8..12], b"WAVE", "{set:?} {ev} not WAVE");
            }
        }
        assert!(chime_bytes(None, "nope").is_none());
        assert!(chime_bytes(Some("nope"), "done").is_none());
    }

    #[test]
    fn a_set_differs_from_the_default_and_each_other() {
        let done: Vec<_> = [None, Some("bell"), Some("marimba"), Some("soft")]
            .into_iter()
            .map(|set| chime_bytes(set, "done").unwrap())
            .collect();
        for (i, a) in done.iter().enumerate() {
            for b in &done[i + 1..] {
                assert_ne!(a, b);
            }
        }
        assert!(is_sound_set("bell") && !is_sound_set("chime") && !is_sound_set("Glass"));
        assert!(is_sound_spec("lpm:marimba") && !is_sound_spec("lpm:nope"));
        assert!(is_sound_spec("Submarine"));
        assert!(!is_sound_spec("../../bin/sh") && !is_sound_spec(""));
        #[cfg(unix)]
        assert!(is_sound_spec("/Users/me/Sounds/ding.aiff"));
    }

    #[test]
    fn news_handed_on_names_its_project() {
        let news = StatusSound {
            value: "Done".into(),
            project_id: "api".into(),
            original_id: Some("web".into()),
            ..StatusSound::default()
        };
        let payload = serde_json::to_value(&news).unwrap();
        assert_eq!(payload["projectId"], "api");
        assert_eq!(payload["originalId"], "web");
        assert_eq!(StatusSound::from_payload(&payload), Some(news));
        let bare = serde_json::to_value(StatusSound::default()).unwrap();
        assert!(bare.get("projectId").is_none() && bare.get("originalId").is_none());
    }
}
