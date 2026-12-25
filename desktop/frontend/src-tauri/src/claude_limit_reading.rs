//! A limit Claude refused a request at, filed as a usage reading of the account
//! too. The last reading can sit just under 100%, or be missing for a run with
//! no status line, and the usage meters would then show room on an account that
//! its stopped tab and the account picker say is out.
use crate::agent_limits::{now_millis, now_secs, record_claude, AgentLimitsStore};
use crate::agent_limits::{LimitWindow, ProviderLimits};
use crate::claude_pool_pick::Win;
use std::sync::Arc;
use tauri::Manager;

fn reading(account: &str, window: Win, until: i64, updated_at: i64) -> ProviderLimits {
    let full = Some(LimitWindow {
        used_percent: 100.0,
        resets_at: until,
        ..Default::default()
    });
    let (five_hour, weekly) = match window {
        Win::FiveHour => (full, None),
        Win::Weekly => (None, full),
    };
    ProviderLimits {
        provider: "claude".into(),
        account_id: Some(account.to_string()),
        five_hour,
        weekly,
        updated_at,
        ..Default::default()
    }
}

/// Does nothing while usage readings are off, or without the reset that ends it.
pub(crate) fn file(account: &str, window: Win, until: i64) {
    let now = now_secs();
    let Some(app) = crate::claude_limit_stops::app() else {
        return;
    };
    if until <= now || !crate::claude_pool::readings_on() {
        return;
    }
    let store = app.state::<Arc<AgentLimitsStore>>().inner().clone();
    let limits = reading(account, window, until, now_millis());
    record_claude(app, &store, account, limits, now, true);
}

#[cfg(test)]
mod tests {
    use super::*;

    const NOW: i64 = 1_800_000_000;

    #[test]
    fn a_refused_request_fills_its_limit_and_leaves_the_other() {
        let store = AgentLimitsStore::new();
        let before = ProviderLimits {
            provider: "claude".into(),
            account_id: Some("work".into()),
            five_hour: Some(LimitWindow {
                used_percent: 97.0,
                resets_at: NOW + 3600,
                ..Default::default()
            }),
            weekly: Some(LimitWindow {
                used_percent: 40.0,
                resets_at: NOW + 86_400,
                ..Default::default()
            }),
            updated_at: 1,
            ..Default::default()
        };
        store.set("claude:work", before.clone(), NOW, true);
        let hit = reading("work", Win::FiveHour, NOW + 3600, 2);
        assert!(store.set("claude:work", hit, NOW + 5, true));
        // An idle session replaying what it saw earlier changes nothing.
        store.set("claude:work", before, NOW + 10, false);
        let now = &store.snapshot()["claude:work"];
        assert_eq!(now.five_hour.as_ref().unwrap().used_percent, 100.0);
        assert_eq!(now.weekly.as_ref().unwrap().used_percent, 40.0);
    }
}
