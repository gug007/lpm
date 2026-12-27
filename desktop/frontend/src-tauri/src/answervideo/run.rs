//! The agent making a video, in the background: started apart from lpm, its
//! output in a file, so an lpm that restarts finds it again and goes on.
use super::ask::{self, SKILL};
use super::quality::Quality;
use super::store::{self, Kept, Run, Stage};
use super::{progress, tell};
use crate::claude_dirs::modified;
use crate::remote_answers::AgentSession;
use crate::rt::AppHandle;
use crate::video_settings::videos_root;
use crate::videomaking::progress_file::Progress;
use serde_json::Value;
use std::fs::File;
use std::io::Write;
use std::path::{Path, PathBuf};
use std::process::{Child, Stdio};
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

const LOOK: Duration = Duration::from_secs(2);
/// Videos take 5 to 20 minutes. One still at it after this long is stuck. Counted
/// with `Instant`, which stops while the computer sleeps, as the agent does.
const LONGEST: Duration = Duration::from_secs(90 * 60);
const REASON_CHARS: usize = 160;
/// A long answer is more than Windows takes on a command line, and in some
/// alphabets more than Linux takes as one argument.
const PROMPT_IN_ARGS: bool = cfg!(target_os = "macos");

fn dir() -> PathBuf {
    crate::config::lpm_dir().join("answer-videos")
}

/// What its agent is asked, where that isn't an argument.
fn asked(id: &str) -> PathBuf {
    dir().join(format!("{id}.txt"))
}

fn output(id: &str) -> PathBuf {
    dir().join(format!("{id}.jsonl"))
}

fn errors(id: &str) -> PathBuf {
    dir().join(format!("{id}.err"))
}

/// The folder every video gets its own folder in.
pub(super) fn videos() -> Result<PathBuf, String> {
    videos_root().ok_or_else(|| "No folder for videos".into())
}

/// Starts `kept`'s agent on `prompt` and watches it from a thread of its own.
pub(super) fn start(
    app: &AppHandle,
    mut kept: Kept,
    prompt: &str,
    root: &str,
) -> Result<(), String> {
    let cli = AgentSession::of_key(&kept.session)
        .map(|session| session.provider)
        .unwrap_or_default();
    if !crate::sys::which(&cli) {
        return Err(format!("{cli} isn't on this {}", crate::sys::MACHINE));
    }
    let videos = videos()?;
    std::fs::create_dir_all(&videos).map_err(|e| e.to_string())?;
    let id = kept.id.clone();
    store::add(kept.clone())?;
    let started = launch(&kept, &cli, prompt, root, &videos);
    let child = match started {
        Ok(child) => child,
        Err(e) => {
            store::forget(&id);
            clear(&id);
            return Err(e);
        }
    };
    let pid = child.id();
    kept.run = crate::osproc::start_of(pid).map(|start| Run { pid, start });
    if !store::change(&id, |k| k.run.clone_from(&kept.run)) {
        end(pid);
    }
    watch(app.clone(), kept, Some(child), videos);
    Ok(())
}

fn launch(
    kept: &Kept,
    cli: &str,
    prompt: &str,
    root: &str,
    videos: &Path,
) -> Result<Child, String> {
    let (mut args, cwd) = if cli == "codex" {
        (ask::codex_args(videos), videos)
    } else {
        (ask::claude_args(root, videos, &skills()), Path::new(root))
    };
    std::fs::create_dir_all(dir()).map_err(|e| e.to_string())?;
    let stdin = if PROMPT_IN_ARGS {
        args.push(prompt.into());
        Stdio::null()
    } else {
        let file = asked(&kept.id);
        private(&file)?
            .write_all(prompt.as_bytes())
            .map_err(|e| e.to_string())?;
        File::open(file).map_err(|e| e.to_string())?.into()
    };
    let mut cmd = crate::shellpath::cli_command(cli, &args);
    cmd.current_dir(cwd)
        .stdin(stdin)
        .stdout(private(&output(&kept.id))?)
        .stderr(private(&errors(&kept.id))?);
    let spawn = crate::claude_pool::spawn_env(&kept.project, None, true);
    crate::agent_env::AgentEnv::new(spawn.env, &kept.project, None).apply(&mut cmd);
    // explaincast says these of a video made in a tab, which this one isn't.
    cmd.env_remove("LPM_PROJECT_NAME").env_remove("LPM_PANE_ID");
    crate::explaincast_dirs::apply(&mut cmd);
    #[cfg(unix)]
    crate::osproc::detach(&mut cmd);
    #[cfg(windows)]
    crate::procwin::detach(&mut cmd);
    cmd.spawn()
        .map_err(|e| format!("{cli} couldn't start: {e}"))
}

fn private(path: &Path) -> Result<File, String> {
    let mut options = std::fs::OpenOptions::new();
    options.create(true).write(true).truncate(true);
    crate::fsperm::open_mode(&mut options, 0o600)
        .open(path)
        .map_err(|e| e.to_string())
}

/// Where the skill is, as Claude may spell it: through its link or not.
fn skills() -> Vec<String> {
    let linked = crate::lpm_commands::claude_skills_dir().join(SKILL);
    let mut found = vec![linked.clone()];
    found.extend(
        dunce::canonicalize(&linked)
            .ok()
            .filter(|real| *real != linked),
    );
    found
        .iter()
        .map(|path| path.to_string_lossy().into_owned())
        .collect()
}

/// The videos an lpm before this one started, still being made or finished
/// while none was open.
pub(super) fn resume(app: &AppHandle) {
    let Some(videos) = videos_root() else {
        return;
    };
    for kept in store::making() {
        watch(app.clone(), kept, None, videos.clone());
    }
}

/// Ends the agent and what it started.
pub(super) fn end(pid: u32) {
    crate::proctree::kill_pids_async(crate::proctree::trees(&[pid as i32]));
}

pub(super) fn is_running(run: &Run) -> bool {
    crate::osproc::is_alive(run.pid) && crate::osproc::start_of(run.pid) == Some(run.start)
}

fn watch(app: AppHandle, kept: Kept, child: Option<Child>, videos: PathBuf) {
    std::thread::spawn(move || {
        let id = kept.id.clone();
        if let Some(done) = follow(kept, child, &videos) {
            tell::done(&app, &done);
        }
        clear(&id);
    });
}

/// Keeps the video's step current until its agent is through, then says how it
/// ended. None once it was stopped.
fn follow(kept: Kept, mut child: Option<Child>, videos: &Path) -> Option<Kept> {
    let id = kept.id;
    let since = UNIX_EPOCH + Duration::from_millis(kept.started.max(0) as u64);
    let mut folder = kept.folder;
    let mut worked = None;
    let watched = Instant::now();
    loop {
        let ended = match &mut child {
            Some(child) => match child.try_wait() {
                Ok(None) => false,
                Ok(Some(status)) => {
                    worked = Some(status.success());
                    true
                }
                Err(_) => true,
            },
            None => !kept.run.as_ref().is_some_and(is_running),
        };
        if ended {
            break;
        }
        if watched.elapsed() > LONGEST {
            if let Some(run) = &kept.run {
                end(run.pid);
            }
            worked = Some(false);
            break;
        }
        if folder.is_none() {
            folder = progress::folder(videos, || read(&output(&id)), since);
        }
        let own = folder
            .as_deref()
            .and_then(|folder| Progress::of_run(folder, kept.started));
        let mut step = match &own {
            Some(own) => own.step(),
            None => folder.as_deref().map_or(0, progress::step),
        };
        let there = store::change(&id, |k| {
            step = k.step.max(step);
            k.step = step;
            k.folder.clone_from(&folder);
        });
        store::say(
            &id,
            own.and_then(|own| own.now(step)),
            folder.as_deref().and_then(progress::still),
        );
        if !there {
            // Stopped: its process is on the way out.
            if let Some(mut child) = child {
                let _ = child.wait();
            }
            return None;
        }
        std::thread::sleep(LOOK);
    }
    let said = read(&output(&id));
    let folder = progress::folder(videos, || &said, since).or(folder);
    let own = folder
        .as_deref()
        .and_then(|folder| Progress::of_run(folder, kept.started));
    let made = folder.and_then(|folder| finished(folder, since));
    let reason = made
        .is_none()
        .then(|| reason(worked, &said, &read(&errors(&id))).or_else(|| own?.why()))
        .flatten();
    store::change(&id, |k| {
        k.run = None;
        match made {
            Some((path, title)) => {
                k.stage = Stage::Ready;
                k.quality = path.parent().map_or(k.quality, Quality::made);
                k.before = None;
                k.path = Some(path);
                k.title = title;
            }
            None => {
                k.stage = Stage::Failed;
                k.error = reason;
            }
        }
    });
    let done = store::get(&id);
    store::fall_back(&id);
    done
}

/// The MP4 in `folder` and its title, with the still and the chapters a video
/// for one person comes without added beside it. Ones from before this run are
/// of the video it replaced.
fn finished(folder: PathBuf, since: SystemTime) -> Option<(PathBuf, Option<String>)> {
    let mp4 = progress::video(&folder)?;
    let current = |file: &Path| modified(file).is_some_and(|at| at >= since);
    if !current(&mp4) {
        return None;
    }
    let list = folder.join("chapters.txt");
    if !current(&list) {
        if let Some(chapters) = progress::chapters(&folder) {
            let _ = std::fs::write(&list, chapters);
        }
    }
    let still = folder.join("thumbnail.jpg");
    if !current(&still) {
        take_still(&mp4, &still);
    }
    Some((mp4, progress::title(&folder)))
}

fn take_still(mp4: &Path, to: &Path) {
    let length = crate::gallery::videos::extras(mp4).duration.unwrap_or(0.0);
    let _ = crate::osproc::command(crate::video_setup::ffmpeg())
        .args([
            "-v",
            "error",
            "-y",
            "-ss",
            &format!("{:.2}", length * 0.4),
            "-i",
        ])
        .arg(mp4)
        .args(["-frames:v", "1", "-vf", "scale=1280:-2", "-q:v", "3"])
        .arg(to)
        .stdin(Stdio::null())
        .status();
}

fn read(path: &Path) -> String {
    std::fs::read(path)
        .map(|bytes| String::from_utf8_lossy(&bytes).into_owned())
        .unwrap_or_default()
}

fn clear(id: &str) {
    for file in [asked(id), output(id), errors(id)] {
        let _ = std::fs::remove_file(file);
    }
}

/// Why an agent that couldn't do its work stopped, in its own words. One that
/// ended normally with no video has said nothing worth showing.
fn reason(worked: Option<bool>, said: &str, errors: &str) -> Option<String> {
    if worked == Some(true) {
        return None;
    }
    let last = |text: &str| {
        let line = text.lines().map(str::trim).rfind(|line| !line.is_empty())?;
        Some(line.to_string())
    };
    let text = said
        .lines()
        .rev()
        .filter_map(|line| serde_json::from_str::<Value>(line).ok())
        .find_map(|event| failure(&event))
        .or_else(|| last(errors))?;
    let line = text.lines().map(str::trim).find(|line| !line.is_empty())?;
    let cut: String = line.chars().take(REASON_CHARS).collect();
    Some(if cut.len() < line.len() {
        format!("{}…", cut.trim_end())
    } else {
        cut
    })
}

fn failure(event: &Value) -> Option<String> {
    let text = |v: Option<&Value>| v.and_then(Value::as_str).map(str::to_string);
    match event.get("type")?.as_str()? {
        "result" if event.get("is_error").and_then(Value::as_bool) == Some(true) => {
            text(event.get("result"))
        }
        "error" => text(event.get("message")),
        "turn.failed" => text(event.get("error").and_then(|e| e.get("message"))),
        _ => None,
    }
}

#[cfg(test)]
#[path = "run_tests.rs"]
mod tests;
