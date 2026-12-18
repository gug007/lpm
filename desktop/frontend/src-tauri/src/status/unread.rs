//! Mark as unread on a tab whose finish lpm no longer keeps: archived by hand
//! or by Archive seen agents after, or dismissed with Keep finished agents until
//! archived off. The tab gets a Done again, under the key its agent reports by,
//! so the agent's next report takes its place. Like a seen agent marked unread
//! (seen.rs), its finish was announced once already: nothing announces it again.
use super::{now_millis, StatusEntry, StatusStore, STATUS_DONE};
use crate::agentkind::AgentKind;
use crate::rt::AppHandle;
use std::sync::Arc;
use tauri::{Emitter, State};

/// The key `agent` reports under on `pane`: its session's when it keys by one
/// and the tab knows it, the pane's otherwise, as the hooks fall back to.
fn agent_key(agent: AgentKind, session: &str, pane: &str) -> String {
    let id = if agent.keyed_by_session() && !session.is_empty() {
        session
    } else {
        pane
    };
    format!("{}{id}", agent.key_prefix())
}

impl StatusStore {
    /// Mark the tab `pane_id` unread: what it has seen goes back as it was, and
    /// a tab with nothing kept gets a Done under `key`. A tab already showing a
    /// status, or a key another tab holds, is left alone.
    pub fn mark_tab_unread(&self, project: &str, pane_id: &str, key: &str, now: i64) -> bool {
        if pane_id.is_empty() || key.is_empty() {
            return false;
        }
        let seen: Vec<String> = self
            .seen_list(project)
            .into_iter()
            .filter(|e| e.pane_id == pane_id)
            .map(|e| e.key)
            .collect();
        if !seen.is_empty() {
            return self.mark_unread(project, &seen);
        }
        let mut m = self.entries.write().unwrap();
        if m.get(project)
            .is_some_and(|b| b.contains_key(key) || b.values().any(|e| e.pane_id == pane_id))
        {
            return false;
        }
        let entry = StatusEntry {
            key: key.to_string(),
            value: STATUS_DONE.to_string(),
            icon: "checkmark".into(),
            color: "#4ade80".into(),
            timestamp: now,
            ended_at: now,
            reported_at: now,
            pane_id: pane_id.to_string(),
            revived: true,
            ..Default::default()
        };
        m.entry(project.to_string())
            .or_default()
            .insert(entry.key.clone(), entry);
        true
    }
}

/// Mark as unread from the tab menu. `agent` is the tab's agent as the frontend
/// names it (agentkind.rs ids) and `session` its conversation, empty when the
/// tab doesn't know it.
#[tauri::command]
pub fn mark_tab_unread(
    app: AppHandle,
    store: State<'_, Arc<StatusStore>>,
    project: String,
    pane_id: String,
    agent: String,
    session: String,
) -> Result<(), String> {
    let Some(kind) = AgentKind::from_id(&agent) else {
        return Err(format!("unknown agent: {agent}"));
    };
    let key = agent_key(kind, &session, &pane_id);
    if store.mark_tab_unread(&project, &pane_id, &key, now_millis()) {
        let _ = app.emit("status-changed", &project);
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::super::STATUS_RUNNING;
    use super::*;

    fn entry(key: &str, value: &str, pane: &str) -> StatusEntry {
        StatusEntry {
            key: key.into(),
            value: value.into(),
            timestamp: 100,
            pane_id: pane.into(),
            ..Default::default()
        }
    }

    #[test]
    fn keys_follow_what_the_hooks_report_under() {
        assert_eq!(agent_key(AgentKind::Claude, "s1", "t1"), "claude_code_s1");
        assert_eq!(agent_key(AgentKind::Claude, "", "t1"), "claude_code_t1");
        assert_eq!(agent_key(AgentKind::Codex, "s1", "t1"), "codex_t1");
    }

    #[test]
    fn a_tab_with_nothing_kept_gets_a_quiet_done() {
        let store = StatusStore::new();
        assert!(store.mark_tab_unread("p", "t1", "claude_code_s1", 500));
        let list = store.list("p");
        assert_eq!(list.len(), 1);
        let e = &list[0];
        assert_eq!(
            (e.key.as_str(), e.value.as_str(), e.pane_id.as_str()),
            ("claude_code_s1", STATUS_DONE, "t1")
        );
        assert_eq!((e.timestamp, e.ended_at, e.turn_start), (500, 500, 0));
        assert!(e.revived, "announced once already");
    }

    #[test]
    fn a_seen_finish_goes_back_as_it_was() {
        let store = StatusStore::new();
        store.set("p", entry("claude_code_s1", STATUS_DONE, "t1"));
        store.mark_seen("p", &["claude_code_s1".into()], 200);
        assert!(store.mark_tab_unread("p", "t1", "claude_code_other", 500));
        let list = store.list("p");
        assert_eq!(list.len(), 1);
        assert_eq!(
            (list[0].key.as_str(), list[0].timestamp),
            ("claude_code_s1", 100)
        );
        assert!(store.seen_list("p").is_empty());
    }

    #[test]
    fn a_tab_showing_a_status_is_left_alone() {
        let store = StatusStore::new();
        store.set("p", entry("claude_code_s1", STATUS_RUNNING, "t1"));
        assert!(!store.mark_tab_unread("p", "t1", "claude_code_s1", 500));
        assert_eq!(store.list("p")[0].value, STATUS_RUNNING);
    }

    #[test]
    fn a_key_another_tab_holds_is_left_alone() {
        let store = StatusStore::new();
        store.set("p", entry("claude_code_s1", STATUS_RUNNING, "t2"));
        assert!(!store.mark_tab_unread("p", "t1", "claude_code_s1", 500));
        assert_eq!(store.list("p")[0].pane_id, "t2");
    }

    #[test]
    fn the_agents_next_report_takes_its_place() {
        let store = StatusStore::new();
        store.mark_tab_unread("p", "t1", "claude_code_s1", 500);
        store.set("p", entry("claude_code_s1", STATUS_RUNNING, "t1"));
        let list = store.list("p");
        assert_eq!(list.len(), 1);
        assert_eq!(list[0].value, STATUS_RUNNING);
    }
}
