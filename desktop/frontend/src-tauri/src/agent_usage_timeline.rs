//! Usage added up per stretch of time: a row per day for the chart, and one per
//! hour while the Stats page shows today alone.
use crate::agent_usage::{DailyModelUsage, DailyUsage, TokenUsage, UsageEvent};
use crate::agent_usage_detail::DailyProjects;
use chrono::{DateTime, Local};
use std::collections::BTreeMap;

const DAY: &str = "%Y-%m-%d";
const HOUR: &str = "%Y-%m-%dT%H";

/// One model's usage, its fast and long-context requests kept apart since they
/// are priced differently.
#[derive(Default)]
pub(crate) struct ModelTokens(BTreeMap<(String, bool, bool), TokenUsage>);

impl ModelTokens {
    pub(crate) fn add(&mut self, event: &UsageEvent) {
        self.0
            .entry((event.model.clone(), event.fast, event.long_context))
            .or_default()
            .add(event.tokens);
    }

    pub(crate) fn into_rows(self, provider: &str) -> Vec<DailyModelUsage> {
        self.0
            .into_iter()
            .map(|((model, fast, long_context), tokens)| DailyModelUsage {
                provider: provider.to_string(),
                model,
                tokens,
                fast,
                long_context,
            })
            .collect()
    }
}

#[derive(Default)]
struct Row {
    claude_tokens: u64,
    codex_tokens: u64,
    models: BTreeMap<&'static str, ModelTokens>,
}

pub(crate) struct Timeline {
    step: &'static str,
    rows: BTreeMap<String, Row>,
    projects: DailyProjects,
}

impl Timeline {
    pub(crate) fn days() -> Self {
        Self::by(DAY)
    }

    pub(crate) fn hours() -> Self {
        Self::by(HOUR)
    }

    fn by(step: &'static str) -> Self {
        Self {
            step,
            rows: BTreeMap::new(),
            projects: DailyProjects::default(),
        }
    }

    fn key(&self, timestamp: i64) -> String {
        DateTime::from_timestamp_millis(timestamp)
            .map(|at| at.with_timezone(&Local).format(self.step).to_string())
            .unwrap_or_default()
    }

    pub(crate) fn add(&mut self, event: &UsageEvent, session_key: &str) {
        let key = self.key(event.timestamp);
        self.projects.add(&key, event, session_key);
        let row = self.rows.entry(key).or_default();
        let tokens = if event.provider == "claude" {
            &mut row.claude_tokens
        } else {
            &mut row.codex_tokens
        };
        *tokens = tokens.saturating_add(event.tokens.total_tokens);
        row.models.entry(event.provider).or_default().add(event);
    }

    pub(crate) fn mark_started(&mut self, started_at: i64, project: &str, provider: &str) {
        let key = self.key(started_at);
        self.projects.mark_started(&key, project, provider);
    }

    pub(crate) fn into_rows(self) -> Vec<DailyUsage> {
        let mut projects = self.projects.into_days();
        self.rows
            .into_iter()
            .map(|(date, row)| DailyUsage {
                projects: projects.remove(&date).unwrap_or_default(),
                date,
                claude_tokens: row.claude_tokens,
                codex_tokens: row.codex_tokens,
                total_tokens: row.claude_tokens.saturating_add(row.codex_tokens),
                models: row
                    .models
                    .into_iter()
                    .flat_map(|(provider, models)| models.into_rows(provider))
                    .collect(),
            })
            .collect()
    }
}

#[cfg(test)]
#[path = "agent_usage_timeline_tests.rs"]
mod tests;
