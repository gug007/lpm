//! The models Claude Code and Codex offer on this computer, in their own words,
//! so a model either one gains shows in lpm's pickers without an lpm release.
//! Codex keeps the list its `/model` picker draws in `models_cache.json`, with
//! each model's levels and speed tiers, and refreshes it itself. Claude Code
//! names the aliases its `/model` takes in its usage line, which a print-mode
//! `/model` prints without a session or a request. A list that can't be read is
//! None, and the frontend keeps the one it shipped with.
use serde::Serialize;
use serde_json::Value;
use std::path::{Path, PathBuf};
use std::sync::{Mutex, OnceLock};
use std::time::{Duration, Instant, SystemTime};

const CLAUDE_TIMEOUT: Duration = Duration::from_secs(20);
// A probe that failed (signed out, offline, a Claude Code too old for the
// flags) is not retried on every call, only after this long.
const CLAUDE_RETRY: Duration = Duration::from_secs(10 * 60);
// lpm's own order for the families it knew when it was built; a family Claude
// Code gains goes ahead of them, as the newest.
const KNOWN_CLAUDE: [&str; 4] = ["fable", "opus", "sonnet", "haiku"];
// Aliases that pick a model by role rather than name one.
const CLAUDE_ROLES: [&str; 2] = ["best", "default"];

#[derive(Clone, Debug, Default, PartialEq, Serialize)]
pub struct AgentModel {
    pub value: String,
    pub label: String,
    /// The levels the model takes, in the CLI's order; None when the CLI
    /// doesn't say, which leaves the CLI-wide levels.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub efforts: Option<Vec<String>>,
    #[serde(skip_serializing_if = "std::ops::Not::not")]
    pub fast: bool,
    /// Runs when pinned but isn't offered in the CLI's own picker.
    #[serde(skip_serializing_if = "std::ops::Not::not")]
    pub hidden: bool,
}

#[derive(Clone, Debug, Default, PartialEq, Serialize)]
pub struct AgentModels {
    pub claude: Option<Vec<AgentModel>>,
    pub codex: Option<Vec<AgentModel>>,
}

/// A project on a paired computer reaches that computer's lpm through the
/// project name the frontend passes, so its agents' lists are its own.
#[tauri::command(async)]
pub fn agent_models() -> AgentModels {
    AgentModels {
        claude: claude_models(),
        codex: codex_models(),
    }
}

pub(crate) type FileStamp = (PathBuf, SystemTime, u64);
type CodexCache = Option<(FileStamp, Option<Vec<AgentModel>>)>;

pub(crate) fn stamp(path: &Path) -> Option<FileStamp> {
    let path = std::fs::canonicalize(path).ok()?;
    let meta = std::fs::metadata(&path).ok()?;
    Some((path, meta.modified().ok()?, meta.len()))
}

fn codex_models() -> Option<Vec<AgentModel>> {
    static CACHE: OnceLock<Mutex<CodexCache>> = OnceLock::new();
    let path = crate::agentdirs::codex_home()?.join("models_cache.json");
    let key = stamp(&path)?;
    let mut cache = CACHE.get_or_init(Default::default).lock().unwrap();
    if let Some((seen, models)) = cache.as_ref() {
        if *seen == key {
            return models.clone();
        }
    }
    let models = std::fs::read_to_string(&path)
        .ok()
        .and_then(|text| parse_codex(&text));
    *cache = Some((key, models.clone()));
    models
}

pub(crate) fn parse_codex(text: &str) -> Option<Vec<AgentModel>> {
    let root: Value = serde_json::from_str(text).ok()?;
    let mut rows: Vec<(i64, AgentModel)> = root
        .get("models")?
        .as_array()?
        .iter()
        .filter_map(codex_model)
        .collect();
    rows.sort_by_key(|(priority, _)| *priority);
    let models: Vec<AgentModel> = rows.into_iter().map(|(_, m)| m).collect();
    models.iter().any(|m| !m.hidden).then_some(models)
}

fn codex_model(m: &Value) -> Option<(i64, AgentModel)> {
    let slug = m.get("slug")?.as_str().filter(|s| valid_model(s))?;
    let label = m
        .get("display_name")
        .and_then(Value::as_str)
        .map(tidy_label)
        .filter(|l| !l.is_empty() && l.len() <= 60)
        .unwrap_or_else(|| slug.to_string());
    let efforts = m
        .get("supported_reasoning_levels")
        .and_then(Value::as_array)
        .map(|levels| {
            levels
                .iter()
                .filter_map(|l| l.get("effort")?.as_str())
                .filter(|e| valid_effort(e))
                .map(str::to_string)
                .collect()
        });
    let hidden = m
        .get("visibility")
        .and_then(Value::as_str)
        .is_some_and(|v| v != "list");
    let priority = m
        .get("priority")
        .and_then(Value::as_i64)
        .unwrap_or(i64::MAX);
    Some((
        priority,
        AgentModel {
            value: slug.to_string(),
            label,
            efforts,
            fast: codex_fast(m),
            hidden,
        },
    ))
}

fn codex_fast(m: &Value) -> bool {
    let named_fast = |s: &str| s.eq_ignore_ascii_case("fast");
    let speed = m
        .get("additional_speed_tiers")
        .and_then(Value::as_array)
        .is_some_and(|tiers| tiers.iter().filter_map(Value::as_str).any(named_fast));
    let service = m
        .get("service_tiers")
        .and_then(Value::as_array)
        .is_some_and(|tiers| {
            tiers.iter().any(|t| {
                ["id", "name"]
                    .iter()
                    .filter_map(|k| t.get(*k).and_then(Value::as_str))
                    .any(named_fast)
            })
        });
    speed || service
}

/// "GPT-6.2-Sol" as lpm writes it, "GPT-6.2 Sol": Codex's display names join a
/// version to its tier with a hyphen on some models and a space on others.
pub(crate) fn tidy_label(name: &str) -> String {
    let chars: Vec<char> = name.trim().chars().collect();
    chars
        .iter()
        .enumerate()
        .map(|(i, &c)| {
            let joins_version = c == '-'
                && i > 0
                && chars[i - 1].is_ascii_digit()
                && chars.get(i + 1).is_some_and(|n| n.is_alphabetic());
            if joins_version {
                ' '
            } else {
                c
            }
        })
        .collect()
}

fn valid_model(s: &str) -> bool {
    !s.is_empty()
        && s.len() <= 100
        && s.chars()
            .all(|c| c.is_ascii_alphanumeric() || "._:@/[]-".contains(c))
}

fn valid_effort(s: &str) -> bool {
    !s.is_empty() && s.len() <= 24 && s.chars().all(|c| c.is_ascii_lowercase())
}

struct ClaudeProbe {
    binary: FileStamp,
    at: Instant,
    models: Option<Vec<AgentModel>>,
}

fn claude_models() -> Option<Vec<AgentModel>> {
    static CACHE: OnceLock<Mutex<Option<ClaudeProbe>>> = OnceLock::new();
    let binary = stamp(&crate::sys::find_on_path("claude")?)?;
    // Held through the probe, so calls that arrive together run it once.
    let mut cache = CACHE.get_or_init(Default::default).lock().unwrap();
    if let Some(probe) = cache.as_ref() {
        if probe.binary == binary && (probe.models.is_some() || probe.at.elapsed() < CLAUDE_RETRY) {
            return probe.models.clone();
        }
    }
    let models = probe_claude().as_deref().and_then(parse_claude_usage);
    *cache = Some(ClaudeProbe {
        binary,
        at: Instant::now(),
        models: models.clone(),
    });
    models
}

fn probe_claude() -> Option<String> {
    let args: Vec<String> = [
        "-p",
        "/model",
        "--no-session-persistence",
        "--tools",
        "",
        "--strict-mcp-config",
        "--setting-sources",
        "",
    ]
    .iter()
    .map(|s| s.to_string())
    .collect();
    let mut cmd = crate::shellpath::cli_command("claude", &args);
    crate::claude_usage_read::clear_session_env(&mut cmd);
    // Git Bash would rewrite "/model" into a Windows path on its way to a
    // native claude.
    #[cfg(windows)]
    cmd.env("MSYS_NO_PATHCONV", "1");
    cmd.current_dir(std::env::temp_dir());
    let out = crate::statusfwd::run_with_timeout(cmd, CLAUDE_TIMEOUT)?;
    Some(String::from_utf8_lossy(&out).into_owned())
}

/// The families in "Usage: /model <name>. Available: sonnet, opus, haiku,
/// fable, best, sonnet[1m], opusplan, default, or a full model ID." — plain
/// names only: a `[1m]` variant, a plan mode and a role alias each run one of
/// the families listed.
pub(crate) fn parse_claude_usage(out: &str) -> Option<Vec<AgentModel>> {
    let listed = out
        .lines()
        .find_map(|line| line.split_once("Available:").map(|(_, rest)| rest))?;
    let families: Vec<&str> = listed
        .split(',')
        .map(|word| word.trim().trim_end_matches('.'))
        .filter(|word| {
            !word.is_empty()
                && word.len() <= 24
                && word.chars().all(|c| c.is_ascii_lowercase())
                && !word.ends_with("plan")
                && !CLAUDE_ROLES.contains(word)
        })
        .collect();
    let mut ordered: Vec<&str> = families
        .iter()
        .copied()
        .filter(|f| !KNOWN_CLAUDE.contains(f))
        .collect();
    ordered.extend(
        KNOWN_CLAUDE
            .iter()
            .copied()
            .filter(|f| families.contains(f)),
    );
    let models: Vec<AgentModel> = ordered
        .into_iter()
        .map(|family| AgentModel {
            value: family.to_string(),
            label: titled(family),
            ..Default::default()
        })
        .collect();
    (!models.is_empty()).then_some(models)
}

fn titled(word: &str) -> String {
    let mut chars = word.chars();
    chars
        .next()
        .map(|first| first.to_uppercase().chain(chars).collect())
        .unwrap_or_default()
}

#[cfg(test)]
#[path = "agent_models_tests.rs"]
mod tests;
