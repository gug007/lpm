//! "Tell me when a used-up limit resets": while it is on, a limit that is used
//! up gets the bell's own reminder. What this set is remembered until the limit
//! resets, so one taken back with the bell is not set again before that.
use super::{changed, load, load_from, save, save_to, upsert, LimitReminder, FILE_LOCK};
use crate::agent_limits::{now_secs, AgentLimitsStore, LimitWindow, ProviderLimits};
use crate::claude_dirs::{MAIN_LOGIN, MAIN_LOGIN_NAME};
use crate::config;
use crate::rt::AppHandle;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::collections::{HashMap, HashSet};
use std::path::PathBuf;
use std::sync::{Arc, OnceLock};
use tauri::Manager;

pub(crate) const SETTING: &str = "remindLimitResets";

/// Two readings of one reset can differ by moments; further apart, the limit
/// reset early and was used up again.
const SAME_RESET_SECS: i64 = 10 * 60;

static APP: OnceLock<AppHandle> = OnceLock::new();

#[derive(Serialize, Deserialize, Clone, PartialEq, Debug)]
#[serde(rename_all = "camelCase")]
struct Handled {
    limit: String,
    window: String,
    resets_at: i64,
    /// Set from here, not a bell the owner had already pressed.
    ours: bool,
}

impl Handled {
    fn is_for(&self, r: &LimitReminder) -> bool {
        self.limit == r.limit
            && self.window == r.window
            && (self.resets_at - r.resets_at).abs() <= SAME_RESET_SECS
    }
}

fn handled_path() -> PathBuf {
    config::lpm_dir().join("limit-reminders-always.json")
}

fn is_on(settings: &Value) -> bool {
    settings.get(SETTING).and_then(Value::as_bool).unwrap_or(false)
}

fn account_of(limits: &ProviderLimits) -> &str {
    limits.account_id.as_deref().unwrap_or(MAIN_LOGIN)
}

/// The used-up windows as reminders, still without a name. Profiles signed in as
/// one account share its limit, which the first of them speaks for.
fn used_up(snapshot: &HashMap<String, ProviderLimits>, now: i64) -> Vec<LimitReminder> {
    let mut entries: Vec<_> = snapshot.iter().collect();
    entries.sort_by_key(|(key, l)| (account_of(l) != MAIN_LOGIN, key.as_str()));
    let mut seen = HashSet::new();
    let mut out = Vec::new();
    for (key, limits) in entries {
        if let Some(identity) = &limits.identity {
            if !seen.insert((limits.provider.as_str(), identity.as_str())) {
                continue;
            }
        }
        let windows = [("fiveHour", &limits.five_hour), ("weekly", &limits.weekly)];
        for (window, reading) in windows {
            if let Some(w) = reading.as_ref().filter(|w| is_used_up(w, now)) {
                out.push(LimitReminder {
                    limit: key.clone(),
                    window: window.to_string(),
                    resets_at: w.resets_at,
                    name: String::new(),
                });
            }
        }
    }
    out
}

fn is_used_up(w: &LimitWindow, now: i64) -> bool {
    w.used_percent >= 100.0 && w.resets_at > now
}

/// Sets a reminder for each of `wanted` not handled yet, named by `name_of` its
/// limit; true when any changed.
fn add(
    items: &mut Vec<LimitReminder>,
    handled: &mut Vec<Handled>,
    wanted: Vec<LimitReminder>,
    name_of: impl Fn(&str) -> String,
) -> bool {
    let mut any = false;
    for mut reminder in wanted {
        if handled.iter().any(|h| h.is_for(&reminder)) {
            continue;
        }
        let mut entry = Handled {
            limit: reminder.limit.clone(),
            window: reminder.window.clone(),
            resets_at: reminder.resets_at,
            ours: true,
        };
        entry.ours = !items.iter().any(|r| entry.is_for(r));
        if entry.ours {
            reminder.name = name_of(&reminder.limit);
            upsert(items, reminder);
        }
        handled.push(entry);
        any = true;
    }
    any
}

/// Takes back the reminders set from here; true when there were any. One the
/// owner took back stays noted.
fn take_back(items: &mut Vec<LimitReminder>, handled: &mut Vec<Handled>) -> bool {
    items.retain(|r| !handled.iter().any(|h| h.ours && h.is_for(r)));
    let before = handled.len();
    handled.retain(|h| !h.ours);
    handled.len() != before
}

/// What the Usage page calls the limit's account.
fn account_name(limits: &ProviderLimits) -> String {
    let id = account_of(limits);
    let (tool, labels) = if limits.provider == "codex" {
        ("Codex", crate::codex_accounts::labels())
    } else {
        ("Claude", crate::remote_claude::labels())
    };
    named(id, tool, &labels)
}

fn named(id: &str, tool: &str, labels: &HashMap<String, String>) -> String {
    match labels.get(id) {
        Some(label) if !label.is_empty() => label.clone(),
        _ if id != MAIN_LOGIN => id.to_string(),
        _ if labels.is_empty() => tool.to_string(),
        _ => MAIN_LOGIN_NAME.to_string(),
    }
}

/// Every new reading comes by here: nothing is read from disk until a limit is
/// used up.
pub(crate) fn note(app: &AppHandle, snapshot: &HashMap<String, ProviderLimits>) {
    let now = now_secs();
    let any = |l: &ProviderLimits| [&l.five_hour, &l.weekly].into_iter().flatten().any(|w| is_used_up(w, now));
    if snapshot.values().any(any) && is_on(&config::load_settings()) {
        update(app, |items, handled| {
            handled.retain(|h| h.resets_at > now);
            add(items, handled, used_up(snapshot, now), |limit| account_name(&snapshot[limit]))
        });
    }
}

/// The settings were saved: a limit already used up is set at once, and turning
/// it off takes back what it set.
pub(crate) fn recheck(settings: &Value) {
    let Some(app) = APP.get() else { return };
    if is_on(settings) {
        note(app, &app.state::<Arc<AgentLimitsStore>>().snapshot());
    } else if handled_path().exists() {
        update(app, take_back);
    }
}

fn update(app: &AppHandle, change: impl FnOnce(&mut Vec<LimitReminder>, &mut Vec<Handled>) -> bool) {
    let items = {
        let _guard = FILE_LOCK.lock().unwrap();
        let (mut items, mut handled) = (load(), load_from(&handled_path()));
        if !change(&mut items, &mut handled) {
            return;
        }
        let saved = save(&items).and_then(|()| save_to(&handled_path(), &handled));
        if saved.is_err() {
            return;
        }
        items
    };
    changed(app, &items);
}

pub(super) fn start(app: &AppHandle) {
    let _ = APP.set(app.clone());
    note(app, &app.state::<Arc<AgentLimitsStore>>().snapshot());
}

#[cfg(test)]
mod tests {
    use super::*;

    const NOW: i64 = 1_000_000;
    const RESET: i64 = NOW + 7_200;

    fn window(used_percent: f64, resets_at: i64) -> Option<LimitWindow> {
        Some(LimitWindow { used_percent, resets_at, observed_at: None })
    }

    fn reading(provider: &str, account: Option<&str>, five: f64, weekly: f64) -> ProviderLimits {
        ProviderLimits {
            provider: provider.into(),
            account_id: account.map(String::from),
            five_hour: window(five, RESET),
            weekly: window(weekly, RESET + 86_400),
            ..Default::default()
        }
    }

    fn wanted(entries: &[(&str, ProviderLimits)]) -> Vec<LimitReminder> {
        let map = entries.iter().map(|(k, l)| (k.to_string(), l.clone())).collect();
        used_up(&map, NOW)
    }

    fn set(items: &mut Vec<LimitReminder>, handled: &mut Vec<Handled>, found: &[LimitReminder]) -> bool {
        add(items, handled, found.to_vec(), |limit| format!("name of {limit}"))
    }

    fn keys(items: &[LimitReminder]) -> Vec<(&str, &str)> {
        items.iter().map(|r| (r.limit.as_str(), r.window.as_str())).collect()
    }

    #[test]
    fn every_used_up_limit_of_both_tools_is_wanted() {
        let found = wanted(&[
            ("claude:default", reading("claude", Some("default"), 100.0, 99.9)),
            ("claude:work", reading("claude", Some("work"), 12.0, 100.0)),
            ("codex", reading("codex", None, 100.0, 100.0)),
        ]);
        assert_eq!(
            keys(&found),
            [
                ("claude:default", "fiveHour"),
                ("codex", "fiveHour"),
                ("codex", "weekly"),
                ("claude:work", "weekly"),
            ]
        );
        let mut past = reading("codex", None, 100.0, 5.0);
        past.five_hour = window(100.0, NOW - 1);
        assert!(wanted(&[("codex", past)]).is_empty());
    }

    #[test]
    fn two_profiles_on_one_login_ask_once() {
        let mut main = reading("claude", Some("default"), 100.0, 5.0);
        main.identity = Some("person:org".into());
        let twin = ProviderLimits { account_id: Some("a-twin".into()), ..main.clone() };
        let found = wanted(&[("claude:a-twin", twin), ("claude:default", main)]);
        assert_eq!(keys(&found), [("claude:default", "fiveHour")]);
    }

    #[test]
    fn one_taken_back_is_not_set_again_before_its_reset() {
        let (mut items, mut handled) = (Vec::new(), Vec::new());
        let mut found = wanted(&[("codex", reading("codex", None, 100.0, 5.0))]);
        assert!(set(&mut items, &mut handled, &found));
        assert_eq!(keys(&items), [("codex", "fiveHour")]);
        assert_eq!(items[0].name, "name of codex");
        super::super::remove(&mut items, "codex", "fiveHour");
        found[0].resets_at += 1;
        assert!(!set(&mut items, &mut handled, &found));
        assert!(items.is_empty());
        found[0].resets_at += 5 * 3_600;
        assert!(set(&mut items, &mut handled, &found), "the next window counts anew");
        assert_eq!(items.len(), 1);
    }

    #[test]
    fn turning_it_off_leaves_the_bells_the_owner_pressed() {
        let found = wanted(&[
            ("codex", reading("codex", None, 100.0, 5.0)),
            ("claude:work", reading("claude", Some("work"), 100.0, 5.0)),
        ]);
        let pressed = LimitReminder { name: "Codex".into(), ..found[1].clone() };
        let (mut items, mut handled) = (vec![pressed.clone()], Vec::new());
        assert!(set(&mut items, &mut handled, &found));
        assert_eq!(items.len(), 2);
        assert!(take_back(&mut items, &mut handled));
        assert_eq!(items, [pressed]);
    }

    #[test]
    fn a_reminder_is_named_as_the_usage_page_names_the_card() {
        let labels = |pairs: &[(&str, &str)]| -> HashMap<String, String> {
            pairs.iter().map(|(k, v)| (k.to_string(), v.to_string())).collect()
        };
        assert_eq!(named(MAIN_LOGIN, "Claude", &labels(&[])), "Claude");
        assert_eq!(named(MAIN_LOGIN, "Codex", &labels(&[("studio", "Studio")])), "Main login");
        assert_eq!(named(MAIN_LOGIN, "Claude", &labels(&[(MAIN_LOGIN, "Personal")])), "Personal");
        assert_eq!(named("studio", "Codex", &labels(&[("studio", "Studio")])), "Studio");
    }

    #[test]
    fn it_is_off_until_turned_on() {
        assert!(!is_on(&serde_json::json!({})));
        assert!(is_on(&serde_json::json!({ SETTING: true })));
    }
}
