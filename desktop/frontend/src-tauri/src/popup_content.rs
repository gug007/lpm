//! What an action's popup shows: its page and the data its command printed,
//! made where the project lives for this Mac's card, a paired Mac's card, or
//! lpm Link. Nothing a popup gets wrong is an error to the caller: a page that
//! can't be made, or data that can't be read, comes back as words the card
//! shows. Only a missing project or action is an error. An action's app, the
//! page its tab shows, is made the same way.
use crate::action_exec::{action_place, size_words, Failure};
use crate::config::popup::{
    command_of, data_part, is_inline_page, popup_site, PopupData, PopupSite, View, SHOWN,
};
use crate::envhand::Place;
use crate::envsecret::{self, Read};
use crate::popup_cache;
use crate::popup_run;
use serde::Serialize;
use serde_json::Value;
use std::collections::BTreeMap;
use std::path::{Path, PathBuf};
use std::time::{Duration, Instant};

const MAX_PAGE: usize = 1536 * 1024;
const MAX_DATA: usize = 1024 * 1024;

#[derive(Serialize, Clone, Default, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct PopupContent {
    pub refresh: u64,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub html: Option<String>,
    /// The page's file when it's on the machine that made it, so the desktop
    /// can load the page's own scripts and styles from beside it.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub file: Option<String>,
    /// What lpm Link fetches the page's own files under (`fileChunk`'s `page`),
    /// sent in place of `file`, a path only this machine can read.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub files: Option<String>,
    pub data: Value,
    #[serde(skip_serializing_if = "String::is_empty")]
    pub text: String,
    #[serde(skip_serializing_if = "String::is_empty")]
    pub data_error: String,
    #[serde(skip_serializing_if = "String::is_empty")]
    pub error: String,
    /// `error` in parts, when what the page is made from is what failed, for the
    /// offer to fix it.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub failed: Option<PageFailure>,
    /// When this page and data were made, in Unix milliseconds.
    pub updated_at: i64,
    /// Older than the config's `cache`: show it, and ask again with `fresh`.
    #[serde(skip_serializing_if = "std::ops::Not::not")]
    pub stale: bool,
    /// Why the last run failed, while the last good result is shown instead.
    #[serde(skip_serializing_if = "String::is_empty")]
    pub refresh_error: String,
}

/// Why a page couldn't be made from its command or file.
#[derive(Serialize, Clone, Default, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct PageFailure {
    /// The command's line, or the file's path as the config has it.
    pub source: String,
    pub command: bool,
    /// How the command ended, "exited with 1"; empty for a file.
    pub ended: String,
    /// What the command printed to stderr, or what's wrong with the file.
    pub said: String,
}

impl PageFailure {
    fn command(cmd: &str, failure: Failure) -> Self {
        Self {
            source: cmd.to_string(),
            command: true,
            ended: failure.ended,
            said: failure.said,
        }
    }
}

impl PopupContent {
    /// Why this run failed, empty when it didn't.
    pub(crate) fn failure(&self) -> &str {
        if self.error.is_empty() {
            &self.data_error
        } else {
            &self.error
        }
    }
}

#[tauri::command(async)]
pub fn action_popup(
    project_name: String,
    action_name: String,
    fresh: bool,
) -> Result<PopupContent, String> {
    content(&project_name, &action_name, fresh, View::Popup)
}

#[tauri::command(async)]
pub fn action_app(
    project_name: String,
    action_name: String,
    fresh: bool,
) -> Result<PopupContent, String> {
    content(&project_name, &action_name, fresh, View::App)
}

/// The popup of `action` in `project`, or its app. Opening a card shows what
/// it showed last, marked `stale` once older than the config's `cache`, and
/// the caller then asks again with `fresh`, which runs the commands. A run
/// that fails keeps the last good result on show, with the failure beside it.
/// Two asks at once share one run.
pub(crate) fn content(
    project: &str,
    action: &str,
    fresh: bool,
    view: View,
) -> Result<PopupContent, String> {
    let site = popup_site(project, action, view)?;
    let key = match view {
        View::Popup => format!("{project}\n{action}"),
        View::App => format!("{project}\n{action}\napp"),
    };
    let config = fingerprint(&site);
    if !fresh {
        if let Some((age, mut saved)) = popup_cache::get(&key, config) {
            saved.stale = age >= Duration::from_secs(site.def.cache);
            return Ok(saved);
        }
    }
    let asked = Instant::now();
    let turn = popup_cache::turn(&key);
    let _turn = turn.lock().unwrap_or_else(|e| e.into_inner());
    let last = popup_cache::get(&key, config);
    if let Some((age, saved)) = &last {
        if *age < asked.elapsed() {
            return Ok(saved.clone());
        }
    }
    crate::label_probes::refresh_with_page(project, action);
    let made = make(project, action, &site);
    let kept = popup_cache::keep_last_good(last.map(|(_, saved)| saved), made);
    popup_cache::remember(key, config, kept.clone());
    Ok(kept)
}

/// Which config a saved result was made from, so an edit makes it again.
fn fingerprint(site: &PopupSite) -> u64 {
    use std::hash::{Hash, Hasher};
    let mut hasher = std::collections::hash_map::DefaultHasher::new();
    format!(
        "{:?}{}{:?}{}{:?}",
        site.def, site.cwd, site.env, site.root, site.held
    )
    .hash(&mut hasher);
    hasher.finish()
}

fn make(project: &str, action: &str, site: &PopupSite) -> PopupContent {
    let def = &site.def;
    let mut out = PopupContent {
        refresh: def.refresh,
        updated_at: crate::status::now_millis(),
        ..Default::default()
    };
    if !def.problem.is_empty() {
        out.error = def.problem.clone();
        return out;
    }
    if def.commands().any(|command| site.held.contains(command)) {
        out.error = "This page runs commands from the repo's .lpm.yml, which wait until you allow them in lpm.".into();
        return out;
    }
    if let Some(file) = def
        .data_file()
        .filter(|file| site.held.contains(&data_part(file)))
    {
        out.error = format!(
            "This page reads {file}, which the repo's .lpm.yml names, so it waits until you allow it in lpm."
        );
        return out;
    }
    if def.held_parts().any(|part| site.held.contains(&part)) {
        out.error = "This page comes from the repo's .lpm.yml and can run its actions, so it waits until you allow it in lpm.".into();
        return out;
    }
    if !SHOWN.contains(&def.format.as_str()) {
        out.error = format!(
            "This version of lpm can't show `{}` popups yet. Update lpm to see it.",
            def.format
        );
        return out;
    }
    let runner = Runner::new(project, action, site);
    let (page, data) = std::thread::scope(|scope| {
        let data = scope.spawn(|| runner.data(&def.data));
        let page = runner.page(&def.source);
        (
            page,
            data.join()
                .unwrap_or_else(|_| Err("The data command stopped.".into())),
        )
    });
    match page {
        Ok((html, file)) => {
            out.html = Some(html);
            out.file = file;
        }
        Err((error, failed)) => {
            out.error = error;
            out.failed = failed;
            return out;
        }
    }
    match data {
        Ok((data, text)) => {
            out.data = data;
            out.text = text;
        }
        Err(e) => out.data_error = e,
    }
    out
}

struct Runner<'a> {
    site: &'a PopupSite,
    dir: String,
    env: BTreeMap<String, String>,
    /// The project folder a repo's popup reads only inside of.
    within: Option<PathBuf>,
}

impl<'a> Runner<'a> {
    fn new(project: &str, action: &str, site: &'a PopupSite) -> Self {
        let (dir, mut env) = action_place(
            project,
            &site.root,
            site.ssh.is_some(),
            &site.cwd,
            &site.env,
        );
        env.insert("LPM_ACTION".into(), action.to_string());
        let within = site.def.repo.then(|| {
            Path::new(&site.root)
                .canonicalize()
                .unwrap_or_else(|_| PathBuf::from(&site.root))
        });
        Self {
            site,
            dir,
            env,
            within,
        }
    }

    fn run(&self, cmd: &str, max: usize) -> Result<String, Failure> {
        let ssh = self.site.ssh.as_ref();
        let place = Place::of(&self.site.root, ssh);
        let (env, cmd) = envsecret::for_shell("it", &self.env, cmd, place, Read::Kept)
            .map_err(|e| Failure::new("can't run yet", e.trim_end_matches('.')))?;
        let script = crate::config::build_local_script(&env, &cmd);
        popup_run::run(ssh, &self.dir, &script, max)
    }

    fn read(&self, path: &str, max: usize) -> Result<(String, Option<String>), String> {
        popup_run::read_file(
            self.site.ssh.as_ref(),
            &self.dir,
            path,
            max,
            self.within.as_deref(),
        )
    }

    /// The page: what a `$(command)` prints, the page written in the config
    /// itself, or a file. Else why there's none, whole and in parts.
    #[allow(clippy::type_complexity)]
    fn page(
        &self,
        source: &str,
    ) -> Result<(String, Option<String>), (String, Option<PageFailure>)> {
        let cmd = command_of(source);
        let from_file = |said: &str| PageFailure {
            source: source.to_string(),
            said: said.to_string(),
            ..Default::default()
        };
        let (html, file) = if let Some(cmd) = cmd {
            let html = self.run(cmd, MAX_PAGE).map_err(|e| {
                (
                    format!("The page's command {}.", e.words()),
                    Some(PageFailure::command(cmd, e)),
                )
            })?;
            (html, None)
        } else if is_inline_page(source) {
            (source.to_string(), None)
        } else {
            self.read(source, MAX_PAGE)
                .map_err(|e| (e.clone(), Some(from_file(&e))))?
        };
        let (wrong, ended) = if html.trim().is_empty() {
            ("The page is empty.".to_string(), "printed nothing")
        } else if html.len() > MAX_PAGE {
            let wrong = format!(
                "The page is {}; a popup can be up to {}.",
                size_words(html.len()),
                size_words(MAX_PAGE)
            );
            (wrong, "printed too much")
        } else {
            return Ok((html, file));
        };
        let failed = match cmd {
            Some(cmd) => PageFailure {
                said: wrong.clone(),
                ..PageFailure::command(cmd, Failure::new(ended, ""))
            },
            None => from_file(&wrong),
        };
        Err((wrong, Some(failed)))
    }

    /// JSON when the output reads as JSON, else the output as text.
    fn data(&self, data: &PopupData) -> Result<(Value, String), String> {
        let printed = match data {
            PopupData::None => return Ok((Value::Null, String::new())),
            PopupData::Inline(value) => return Ok((value.clone(), String::new())),
            PopupData::Source(source) => match command_of(source) {
                Some(cmd) => self
                    .run(cmd, MAX_DATA)
                    .map_err(|e| format!("The data command {}.", e.words()))?,
                None => self.read(source, MAX_DATA)?.0,
            },
        };
        if printed.trim().is_empty() {
            return Ok((Value::Null, String::new()));
        }
        Ok(match serde_json::from_str(printed.trim()) {
            Ok(value) => (value, String::new()),
            Err(_) => (Value::Null, printed),
        })
    }
}

#[cfg(test)]
#[path = "popup_content_tests.rs"]
mod tests;
