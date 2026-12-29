use crate::agent_usage_claude::collect_claude_events;
use crate::agent_usage_codex::collect_codex_events;
use crate::agent_usage_detail::{DailyProjectUsage, PreviousUsage};
use crate::agent_usage_removed as removed;
use crate::agent_usage_timeline::{ModelTokens, Timeline};
use crate::config;
use chrono::{DateTime, Duration, Local};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::collections::{BTreeMap, HashMap, HashSet};
use std::path::{Path, PathBuf};

pub(crate) const RECENT_SESSIONS: usize = 50;

#[derive(Clone, Copy, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub struct TokenUsage {
    pub input_tokens: u64,
    pub cached_input_tokens: u64,
    pub cache_creation_input_tokens: u64,
    pub cache_creation_1h_input_tokens: u64,
    pub cache_read_input_tokens: u64,
    pub output_tokens: u64,
    pub reasoning_tokens: u64,
    pub total_tokens: u64,
}

impl TokenUsage {
    pub(crate) fn add(&mut self, other: Self) {
        self.input_tokens = self.input_tokens.saturating_add(other.input_tokens);
        self.cached_input_tokens = self
            .cached_input_tokens
            .saturating_add(other.cached_input_tokens);
        self.cache_creation_input_tokens = self
            .cache_creation_input_tokens
            .saturating_add(other.cache_creation_input_tokens);
        self.cache_creation_1h_input_tokens = self
            .cache_creation_1h_input_tokens
            .saturating_add(other.cache_creation_1h_input_tokens);
        self.cache_read_input_tokens = self
            .cache_read_input_tokens
            .saturating_add(other.cache_read_input_tokens);
        self.output_tokens = self.output_tokens.saturating_add(other.output_tokens);
        self.reasoning_tokens = self.reasoning_tokens.saturating_add(other.reasoning_tokens);
        self.total_tokens = self.total_tokens.saturating_add(other.total_tokens);
    }

    pub(crate) fn is_empty(self) -> bool {
        self.total_tokens == 0
    }
}

#[derive(Clone, Default, Serialize, Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub struct UsageBreakdown {
    pub(crate) key: String,
    pub(crate) label: String,
    pub(crate) sessions: usize,
    pub(crate) tokens: TokenUsage,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(crate) provider: Option<String>,
    #[serde(skip_serializing_if = "std::ops::Not::not")]
    pub(crate) fast: bool,
    #[serde(skip_serializing_if = "std::ops::Not::not")]
    pub(crate) long_context: bool,
}

#[derive(Clone, Default, Serialize, Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub struct DailyModelUsage {
    pub(crate) provider: String,
    pub(crate) model: String,
    pub(crate) tokens: TokenUsage,
    #[serde(skip_serializing_if = "std::ops::Not::not")]
    pub(crate) fast: bool,
    #[serde(skip_serializing_if = "std::ops::Not::not")]
    pub(crate) long_context: bool,
}

#[derive(Clone, Default, Serialize, Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub struct DailyUsage {
    pub(crate) date: String,
    pub(crate) claude_tokens: u64,
    pub(crate) codex_tokens: u64,
    pub(crate) total_tokens: u64,
    pub(crate) models: Vec<DailyModelUsage>,
    #[serde(skip_serializing_if = "Vec::is_empty")]
    pub(crate) projects: Vec<DailyProjectUsage>,
}

#[derive(Clone, Default, Serialize, Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub struct AgentSessionUsage {
    pub(crate) provider: String,
    pub(crate) project: String,
    pub(crate) model: String,
    pub(crate) started_at: i64,
    pub(crate) last_at: i64,
    pub(crate) tokens: TokenUsage,
    /// What each of its models used, for the session's cost.
    #[serde(skip_serializing_if = "Vec::is_empty")]
    pub(crate) models: Vec<DailyModelUsage>,
    /// Which computer ran it ("local" or a paired one's slug); set only when
    /// several computers' sessions are listed together.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(crate) machine: Option<String>,
}

#[derive(Clone, Default, Serialize, Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub struct UsageSource {
    pub(crate) provider: String,
    pub(crate) files: usize,
}

#[derive(Clone, Default, Serialize, Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub struct AgentUsageStats {
    pub(crate) generated_at: i64,
    pub(crate) days: i64,
    pub(crate) sessions: usize,
    pub(crate) totals: TokenUsage,
    pub(crate) providers: Vec<UsageBreakdown>,
    pub(crate) projects: Vec<UsageBreakdown>,
    pub(crate) models: Vec<UsageBreakdown>,
    pub(crate) daily: Vec<DailyUsage>,
    /// Today's usage by the hour, each `date` ending in `T09`. Only for today, and
    /// an older lpm sends none.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(crate) hours: Option<Vec<DailyUsage>>,
    pub(crate) recent_sessions: Vec<AgentSessionUsage>,
    pub(crate) sources: Vec<UsageSource>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(crate) previous: Option<PreviousUsage>,
    /// The duplicates and worktrees among the projects, each with its original.
    #[serde(skip_serializing_if = "BTreeMap::is_empty")]
    pub(crate) copies: BTreeMap<String, String>,
}

#[derive(Clone)]
pub(crate) struct UsageEvent {
    pub(crate) provider: &'static str,
    pub(crate) project: String,
    pub(crate) session_id: String,
    pub(crate) model: String,
    pub(crate) timestamp: i64,
    pub(crate) tokens: TokenUsage,
    pub(crate) fast: bool,
    /// Billed at the model's long-context rates.
    pub(crate) long_context: bool,
}

#[derive(Default)]
pub(crate) struct ProjectRoot {
    pub(crate) name: String,
    pub(crate) root: PathBuf,
    /// The original of a duplicate or a worktree; empty for any other project.
    pub(crate) parent: String,
}

#[derive(Default)]
pub(crate) struct ProjectMatcher {
    /// The deepest folder first.
    pub(crate) roots: Vec<ProjectRoot>,
    /// Folders of projects no longer in lpm, and what their usage counts under.
    pub(crate) removed: HashMap<PathBuf, String>,
}

impl ProjectMatcher {
    pub(crate) fn load() -> Self {
        let mut roots: Vec<ProjectRoot> = config::project_names()
            .into_iter()
            .filter_map(|name| {
                let info = config::spawn_info(&name).ok()?;
                if info.is_remote || info.root.is_empty() {
                    return None;
                }
                let root = normalize_path(Path::new(&info.root));
                Some(ProjectRoot {
                    name,
                    root,
                    parent: info.parent_name,
                })
            })
            .collect();
        roots.sort_by(|a, b| {
            b.root
                .components()
                .count()
                .cmp(&a.root.components().count())
        });
        Self {
            roots,
            removed: HashMap::new(),
        }
    }

    /// `load`, plus the folders of the projects removed from lpm.
    pub(crate) fn load_with_removed() -> Self {
        Self {
            removed: removed::folders(),
            ..Self::load()
        }
    }

    /// Changes whenever a project is added, removed, renamed or moved.
    pub(crate) fn fingerprint(&self) -> u64 {
        use std::hash::{Hash, Hasher};
        let mut hasher = std::collections::hash_map::DefaultHasher::new();
        for project in &self.roots {
            project.name.hash(&mut hasher);
            project.root.hash(&mut hasher);
        }
        let mut removed: Vec<_> = self.removed.iter().collect();
        removed.sort_unstable();
        removed.hash(&mut hasher);
        hasher.finish()
    }

    pub(crate) fn project_for(&self, cwd: &str) -> Option<String> {
        if cwd.is_empty() {
            return None;
        }
        let cwd = normalize_path(Path::new(cwd));
        let project = self
            .roots
            .iter()
            .find(|project| cwd.starts_with(&project.root));
        if !self.removed.is_empty() {
            let deeper = cwd
                .ancestors()
                .take_while(|folder| project.is_none_or(|project| *folder != project.root))
                .find_map(|folder| self.removed.get(folder));
            if deeper.is_some() {
                return deeper.cloned();
            }
        }
        project.map(|project| project.name.clone())
    }
}

pub(crate) fn normalize_path(path: &Path) -> PathBuf {
    std::fs::canonicalize(path).unwrap_or_else(|_| path.to_path_buf())
}

pub(crate) fn value_u64(value: &Value, key: &str) -> u64 {
    value.get(key).and_then(Value::as_u64).unwrap_or(0)
}

pub(crate) fn timestamp_millis(value: &Value) -> Option<i64> {
    value
        .get("timestamp")
        .and_then(Value::as_str)
        .and_then(|timestamp| DateTime::parse_from_rfc3339(timestamp).ok())
        .map(|timestamp| timestamp.timestamp_millis())
}

pub(crate) fn collect_jsonl_files(root: &Path, cutoff: Option<i64>, files: &mut Vec<PathBuf>) {
    let Ok(entries) = std::fs::read_dir(root) else {
        return;
    };
    for entry in entries.flatten() {
        let path = entry.path();
        let Ok(file_type) = entry.file_type() else {
            continue;
        };
        if file_type.is_dir() {
            collect_jsonl_files(&path, cutoff, files);
        } else if file_type.is_file()
            && path.extension().and_then(|ext| ext.to_str()) == Some("jsonl")
        {
            let recent_enough = cutoff.is_none_or(|cutoff| {
                entry
                    .metadata()
                    .and_then(|metadata| metadata.modified())
                    .ok()
                    .and_then(|modified| modified.duration_since(std::time::UNIX_EPOCH).ok())
                    .map(|modified| modified.as_millis() as i64 >= cutoff)
                    .unwrap_or(true)
            });
            if recent_enough {
                files.push(path);
            }
        }
    }
}

pub(crate) fn parse_files_parallel<T, F>(files: Vec<PathBuf>, parse: F) -> Vec<T>
where
    T: Send,
    F: Fn(&Path) -> Vec<T> + Sync,
{
    if files.is_empty() {
        return Vec::new();
    }
    let workers = std::thread::available_parallelism()
        .map(|count| count.get())
        .unwrap_or(1)
        .max(1);
    let chunk_size = files.len().div_ceil(workers).max(1);
    let parse = &parse;
    std::thread::scope(|scope| {
        let handles: Vec<_> = files
            .chunks(chunk_size)
            .map(|chunk| {
                scope.spawn(move || {
                    let mut local = Vec::new();
                    for path in chunk {
                        local.extend(parse(path));
                    }
                    local
                })
            })
            .collect();
        handles
            .into_iter()
            .flat_map(|handle| handle.join().unwrap_or_default())
            .collect()
    })
}

#[derive(Default)]
struct GroupAggregate {
    tokens: TokenUsage,
    sessions: HashSet<String>,
    provider: Option<&'static str>,
    fast: bool,
    long_context: bool,
}

#[derive(Default)]
struct SessionAggregate {
    provider: String,
    project: String,
    models: ModelTokens,
    started_at: i64,
    last_at: i64,
    tokens: TokenUsage,
}

fn period_cutoff(days: i64) -> Result<Option<i64>, String> {
    if days == 0 {
        return Ok(None);
    }
    if !matches!(days, 1 | 7 | 30) {
        return Err("days must be 0, 1, 7, or 30".into());
    }
    day_start(days - 1).map(Some)
}

// Where the period before this one begins. Today has none: a part of today
// against all of yesterday would read as a drop every morning.
fn previous_cutoff(days: i64) -> Result<Option<i64>, String> {
    match days {
        7 | 30 => day_start(2 * days - 1).map(Some),
        _ => Ok(None),
    }
}

fn day_start(days_ago: i64) -> Result<i64, String> {
    let start_date = Local::now().date_naive() - Duration::days(days_ago);
    Ok(crate::localday::midnight(start_date)?.timestamp_millis())
}

fn breakdowns(
    groups: impl IntoIterator<Item = (String, GroupAggregate)>,
    labels: &HashMap<String, String>,
) -> Vec<UsageBreakdown> {
    let mut rows: Vec<UsageBreakdown> = groups
        .into_iter()
        .map(|(key, aggregate)| UsageBreakdown {
            label: labels.get(&key).cloned().unwrap_or_else(|| key.clone()),
            key,
            sessions: aggregate.sessions.len(),
            tokens: aggregate.tokens,
            provider: aggregate.provider.map(str::to_string),
            fast: aggregate.fast,
            long_context: aggregate.long_context,
        })
        .collect();
    sort_breakdowns(&mut rows);
    rows
}

pub(crate) fn sort_breakdowns(rows: &mut [UsageBreakdown]) {
    rows.sort_by(|a, b| {
        b.tokens
            .total_tokens
            .cmp(&a.tokens.total_tokens)
            .then_with(|| a.label.cmp(&b.label))
            .then_with(|| a.fast.cmp(&b.fast))
            .then_with(|| a.long_context.cmp(&b.long_context))
    });
}

fn aggregate(events: Vec<UsageEvent>, days: i64, sources: Vec<UsageSource>) -> AgentUsageStats {
    let mut totals = TokenUsage::default();
    let mut provider_groups: HashMap<String, GroupAggregate> = HashMap::new();
    let mut project_groups: HashMap<String, GroupAggregate> = HashMap::new();
    let mut model_groups: HashMap<(String, bool, bool), GroupAggregate> = HashMap::new();
    let mut sessions: HashMap<String, SessionAggregate> = HashMap::new();
    let mut daily = Timeline::days();
    let mut hours = (days == 1).then(Timeline::hours);
    for event in events {
        totals.add(event.tokens);
        let session_key = format!(
            "{}\0{}\0{}",
            event.provider, event.project, event.session_id
        );
        daily.add(&event, &session_key);
        if let Some(hours) = hours.as_mut() {
            hours.add(&event, &session_key);
        }
        let provider = provider_groups
            .entry(event.provider.to_string())
            .or_default();
        provider.tokens.add(event.tokens);
        provider.sessions.insert(session_key.clone());
        let project = project_groups.entry(event.project.clone()).or_default();
        project.tokens.add(event.tokens);
        project.sessions.insert(session_key.clone());
        let model = model_groups
            .entry((event.model.clone(), event.fast, event.long_context))
            .or_default();
        model.tokens.add(event.tokens);
        model.sessions.insert(session_key.clone());
        model.provider.get_or_insert(event.provider);
        model.fast = event.fast;
        model.long_context = event.long_context;
        let session = sessions
            .entry(session_key)
            .or_insert_with(|| SessionAggregate {
                provider: event.provider.to_string(),
                project: event.project.clone(),
                started_at: event.timestamp,
                last_at: event.timestamp,
                ..Default::default()
            });
        session.models.add(&event);
        session.started_at = session.started_at.min(event.timestamp);
        session.last_at = session.last_at.max(event.timestamp);
        session.tokens.add(event.tokens);
    }
    let session_count = sessions.len();
    for session in sessions.values() {
        for timeline in std::iter::once(&mut daily).chain(hours.as_mut()) {
            timeline.mark_started(session.started_at, &session.project, &session.provider);
        }
    }
    let mut newest: Vec<SessionAggregate> = sessions.into_values().collect();
    newest.sort_by(|a, b| b.last_at.cmp(&a.last_at));
    newest.truncate(RECENT_SESSIONS);
    let recent_sessions = newest
        .into_iter()
        .map(|session| {
            let models = session.models.into_rows(&session.provider);
            let first = models.first().map(|row| row.model.clone());
            let several = models.iter().any(|row| Some(&row.model) != first.as_ref());
            AgentSessionUsage {
                provider: session.provider,
                project: session.project,
                model: if several {
                    "Multiple models".into()
                } else {
                    first.unwrap_or_default()
                },
                started_at: session.started_at,
                last_at: session.last_at,
                tokens: session.tokens,
                models,
                machine: None,
            }
        })
        .collect();
    let provider_labels = HashMap::from([
        ("claude".to_string(), "Claude Code".to_string()),
        ("codex".to_string(), "Codex".to_string()),
    ]);
    AgentUsageStats {
        generated_at: chrono::Utc::now().timestamp_millis(),
        days,
        sessions: session_count,
        totals,
        providers: breakdowns(provider_groups, &provider_labels),
        projects: breakdowns(project_groups, &HashMap::new()),
        models: breakdowns(
            model_groups
                .into_iter()
                .map(|((model, _, _), aggregate)| (model, aggregate)),
            &HashMap::new(),
        ),
        daily: daily.into_rows(),
        hours: hours.map(Timeline::into_rows),
        recent_sessions,
        sources,
        previous: None,
        copies: BTreeMap::new(),
    }
}

fn copies_in(stats: &AgentUsageStats, projects: &[ProjectRoot]) -> BTreeMap<String, String> {
    let earlier = stats.previous.iter().flat_map(|p| &p.projects);
    let used: HashSet<&str> = stats
        .projects
        .iter()
        .chain(earlier)
        .map(|row| row.key.as_str())
        .collect();
    projects
        .iter()
        .filter(|project| !project.parent.is_empty() && used.contains(project.name.as_str()))
        .map(|project| (project.name.clone(), project.parent.clone()))
        .collect()
}

fn load_agent_usage_stats(days: i64) -> Result<AgentUsageStats, String> {
    let cutoff = period_cutoff(days)?;
    let previous_from = previous_cutoff(days)?;
    let since = previous_from.or(cutoff);
    let matcher = ProjectMatcher::load_with_removed();
    let (events, sources) = collect_usage_events(&matcher, since);
    let (events, earlier): (Vec<_>, Vec<_>) = events
        .into_iter()
        .partition(|event| cutoff.is_none_or(|cutoff| event.timestamp >= cutoff));
    let previous = previous_from.map(|_| {
        let before = aggregate(earlier, days, Vec::new());
        PreviousUsage {
            sessions: before.sessions,
            totals: before.totals,
            projects: before.projects,
        }
    });
    let mut stats = aggregate(events, days, sources);
    stats.previous = previous;
    stats.copies = copies_in(&stats, &matcher.roots);
    Ok(stats)
}

/// Every agent's usage events since `since`, and how many files each read.
pub(crate) fn collect_usage_events(
    matcher: &ProjectMatcher,
    since: Option<i64>,
) -> (Vec<UsageEvent>, Vec<UsageSource>) {
    let (mut events, claude_files) = collect_claude_events(matcher, since);
    let (codex_events, codex_files) = collect_codex_events(matcher, since);
    events.extend(codex_events);
    let sources = vec![
        UsageSource {
            provider: "claude".into(),
            files: claude_files,
        },
        UsageSource {
            provider: "codex".into(),
            files: codex_files,
        },
    ];
    (events, sources)
}

#[tauri::command(async)]
pub fn agent_usage_stats(days: i64) -> Result<AgentUsageStats, String> {
    load_agent_usage_stats(days)
}

#[cfg(test)]
pub(crate) fn aggregate_for_days(events: Vec<UsageEvent>, days: i64) -> AgentUsageStats {
    aggregate(events, days, Vec::new())
}

#[cfg(test)]
pub(crate) fn test_matcher(root: &Path) -> ProjectMatcher {
    ProjectMatcher {
        roots: vec![ProjectRoot {
            name: "lpm".into(),
            root: normalize_path(root),
            ..Default::default()
        }],
        ..Default::default()
    }
}

#[cfg(test)]
#[path = "agent_usage_tests.rs"]
mod tests;
