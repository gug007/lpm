//! How much each project says on this machine: everything Settings' table
//! allows, only what needs the user, or nothing; a mute that lifts by itself;
//! and a sound of its own. Kept under `projectNotify` in this machine's
//! settings, keyed by the project's name as this machine's sidebar names it, so
//! a paired computer's project is `peer-{slug}-{name}`. A project with no entry
//! of its own follows the one it was duplicated from. The sidebar keeps showing
//! every state: this only quiets sounds, banners and toasts. Keep in step with
//! src/projectNotify.ts.
use crate::notifychannels::NotificationEvent;
use serde_json::Value;

const SETTINGS_KEY: &str = "projectNotify";

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
enum Level {
    #[default]
    All,
    NeedsYou,
    Off,
}

#[derive(Debug, Default, PartialEq, Eq)]
pub struct Policy {
    level: Level,
    muted_until: Option<i64>,
    /// The project's own sound in place of Settings' sounds: one of sound.rs'
    /// sets (`lpm:bell`), a system sound or an audio file.
    pub sound: Option<String>,
}

impl Policy {
    fn of(entry: &Value) -> Self {
        let level = match entry.get("level").and_then(Value::as_str) {
            Some("waiting") => Level::NeedsYou,
            Some("off") => Level::Off,
            _ => Level::All,
        };
        Self {
            level,
            muted_until: entry.get("mutedUntil").and_then(Value::as_i64),
            sound: entry
                .get("sound")
                .and_then(Value::as_str)
                .filter(|spec| crate::sound::is_sound_spec(spec))
                .map(str::to_string),
        }
    }

    /// Whether news of `event` may be heard or shown at `now` (ms): never while
    /// muted or off, and only an agent waiting on the user under "only when it
    /// needs me".
    pub fn allows(&self, event: NotificationEvent, now: i64) -> bool {
        self.allows_news(event == NotificationEvent::AgentWaiting, now)
    }

    /// The same for news that isn't an agent's: an automation run asking a
    /// question `needs_you`; its other outcomes, a CI result or a crash don't.
    fn allows_news(&self, needs_you: bool, now: i64) -> bool {
        if self.muted_until.is_some_and(|until| until > now) {
            return false;
        }
        match self.level {
            Level::All => true,
            Level::NeedsYou => needs_you,
            Level::Off => false,
        }
    }
}

/// `project`'s policy in `settings`, or the one of the project it was
/// duplicated from (asked for only when it has none of its own, and only once
/// some project has one: most people never set any).
pub fn policy(
    settings: &Value,
    project: &str,
    original: impl FnOnce() -> Option<String>,
) -> Policy {
    let Some(map) = settings
        .get(SETTINGS_KEY)
        .and_then(Value::as_object)
        .filter(|m| !m.is_empty())
    else {
        return Policy::default();
    };
    let entry = |name: &str| map.get(name).filter(|entry| entry.is_object());
    entry(project)
        .or_else(|| original().and_then(|name| entry(&name)))
        .map(Policy::of)
        .unwrap_or_default()
}

/// The policy for one of this machine's own projects.
pub fn local_policy(settings: &Value, project: &str) -> Policy {
    policy(settings, project, || crate::config::peek_parent(project))
}

/// Whose news a banner carries, so that project's setting can hold it back.
#[derive(Clone, Copy)]
pub enum About<'a> {
    /// No project's: app-wide news such as keep-awake.
    App,
    /// A project's, named as this machine's sidebar names it.
    Project(&'a str),
    /// A project's that needs the user, such as an automation asking.
    ProjectAsking(&'a str),
}

/// Whether news `about` someone may be told at `now`.
pub fn allows(settings: &Value, about: About, now: i64) -> bool {
    let (project, needs_you) = match about {
        About::App => return true,
        About::Project(project) => (project, false),
        About::ProjectAsking(project) => (project, true),
    };
    project.is_empty() || local_policy(settings, project).allows_news(needs_you, now)
}

/// The name this machine's sidebar gives a project on the paired computer
/// `slug` (src/peer/markers.ts).
pub fn peer_name(slug: &str, name: &str) -> String {
    format!("peer-{slug}-{name}")
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;
    use NotificationEvent::*;

    const NOW: i64 = 1_000_000;

    fn settings() -> Value {
        json!({
            "projectNotify": {
                "support": { "level": "waiting", "sound": "lpm:bell" },
                "scratch": { "level": "off" },
                "blog": { "mutedUntil": NOW + 60_000 },
                "api": { "mutedUntil": NOW - 1, "sound": "lpm:nope" },
                "web": { "sound": "Glass" },
                "cli": { "sound": "../../bin/sh" },
                "support-copy": {},
                "odd": "loud",
            }
        })
    }

    #[test]
    fn levels_decide_what_is_heard() {
        let s = settings();
        let support = policy(&s, "support", || None);
        assert!(support.allows(AgentWaiting, NOW));
        assert!(!support.allows(AgentDone, NOW));
        assert!(!support.allows(AgentError, NOW));
        let scratch = policy(&s, "scratch", || None);
        assert!(!scratch.allows(AgentWaiting, NOW));
        for event in [AgentWaiting, AgentDone, AgentError] {
            assert!(
                policy(&s, "web", || None).allows(event, NOW),
                "unnamed hears all"
            );
            assert!(
                policy(&s, "odd", || None).allows(event, NOW),
                "a malformed entry is ignored"
            );
        }
    }

    #[test]
    fn other_news_passes_only_when_it_needs_the_user() {
        let s = settings();
        let support = policy(&s, "support", || None);
        assert!(support.allows_news(true, NOW));
        assert!(!support.allows_news(false, NOW));
        assert!(policy(&s, "web", || None).allows_news(false, NOW));
        assert!(!policy(&s, "blog", || None).allows_news(true, NOW));
    }

    #[test]
    fn a_mute_silences_everything_until_it_ends() {
        let s = settings();
        let blog = policy(&s, "blog", || None);
        assert!(!blog.allows(AgentWaiting, NOW));
        assert!(blog.allows(AgentWaiting, NOW + 60_000), "lifts at its end");
        assert!(
            policy(&s, "api", || None).allows(AgentDone, NOW),
            "an ended mute is nothing"
        );
    }

    #[test]
    fn sounds_are_sets_or_the_users_own() {
        let s = settings();
        assert_eq!(
            policy(&s, "support", || None).sound.as_deref(),
            Some("lpm:bell")
        );
        assert_eq!(policy(&s, "web", || None).sound.as_deref(), Some("Glass"));
        assert_eq!(policy(&s, "api", || None).sound, None, "an unknown set");
        assert_eq!(
            policy(&s, "cli", || None).sound,
            None,
            "a name that reaches outside the sounds"
        );
    }

    #[test]
    fn a_copy_follows_its_original_until_it_has_its_own() {
        let s = settings();
        let worktree = policy(&s, "support-fix", || Some("support".into()));
        assert!(!worktree.allows(AgentDone, NOW));
        assert_eq!(worktree.sound.as_deref(), Some("lpm:bell"));
        let own = policy(&s, "support-copy", || Some("support".into()));
        assert!(
            own.allows(AgentDone, NOW),
            "its own entry wins, even an empty one"
        );
        let mut asked = false;
        policy(&s, "support", || {
            asked = true;
            None
        });
        assert!(!asked, "the original is looked up only when needed");
    }

    #[test]
    fn banners_follow_the_project_they_are_about() {
        let s = settings();
        assert!(allows(&s, About::App, NOW));
        assert!(
            allows(&s, About::Project(""), NOW),
            "news without a project"
        );
        assert!(!allows(&s, About::Project("support"), NOW));
        assert!(allows(&s, About::ProjectAsking("support"), NOW));
        assert!(!allows(&s, About::ProjectAsking("scratch"), NOW));
    }

    #[test]
    fn nobody_set_anything_so_the_original_is_never_looked_up() {
        let mut asked = false;
        let none = policy(&json!({}), "web", || {
            asked = true;
            None
        });
        assert_eq!(none, Policy::default());
        assert!(!asked);
    }

    #[test]
    fn peer_projects_are_named_as_the_sidebar_names_them() {
        assert_eq!(peer_name("1a2b3c4d", "api"), "peer-1a2b3c4d-api");
    }
}
