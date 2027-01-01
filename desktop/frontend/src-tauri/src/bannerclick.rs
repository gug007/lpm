//! Clicking a banner about an agent opens that agent's tab, its chat at what
//! the banner tells of. A banner about anything else only brings lpm forward.
//!
//! macOS only so far. There lpm sends its banners itself: to hear of a click,
//! the notification plugin keeps a thread and a timer going for each banner
//! until it is gone, and it takes a banner macOS 27 won't list for dismissed.
use crate::quiethours::Standing;
use crate::rt::AppHandle;
use serde::{Deserialize, Serialize};
use serde_json::json;
use std::sync::{Arc, OnceLock};
use tauri::{Emitter, Manager};

#[cfg(target_os = "macos")]
mod macos;
#[cfg(target_os = "macos")]
pub(crate) use macos::center;

const OPENED_EVENT: &str = "agent-banner-opened";

/// The tab a banner is about. It rides on the banner, which can be clicked
/// hours later, by another run of lpm.
#[derive(Serialize, Deserialize, Clone, PartialEq, Debug)]
pub struct Place {
    project: String,
    pane: String,
    elsewhere: bool,
    run: String,
}

fn this_run() -> &'static str {
    static RUN: OnceLock<String> = OnceLock::new();
    RUN.get_or_init(|| uuid::Uuid::new_v4().to_string())
}

impl Place {
    pub fn of(standing: &Standing) -> Self {
        Self {
            project: standing.project.clone(),
            pane: standing.pane.clone(),
            elsewhere: standing.elsewhere,
            run: this_run().to_string(),
        }
    }

    /// A tab, or with no `pane` its project; `elsewhere` on a paired computer.
    pub fn tab(project: &str, pane: &str, elsewhere: bool) -> Self {
        Self {
            project: project.to_string(),
            pane: pane.to_string(),
            elsewhere,
            run: this_run().to_string(),
        }
    }

    /// The tab as it is known now. Terminal ids start over with each run, so
    /// one from an earlier run says nothing, unless a paired computer gave it.
    fn pane_now(&self, current: impl Fn(&str) -> String) -> String {
        if self.elsewhere {
            self.pane.clone()
        } else if self.run == this_run() {
            current(&self.pane)
        } else {
            String::new()
        }
    }
}

pub fn start(app: &AppHandle) {
    #[cfg(target_os = "macos")]
    macos::start(app);
    #[cfg(not(target_os = "macos"))]
    let _ = app;
}

/// Shows the banner in a way that hears of a click. False where there is none.
/// One someone asked for (`asked`) shows with lpm in front too.
pub fn show(app: &AppHandle, title: &str, body: &str, place: Option<Place>, asked: bool) -> bool {
    #[cfg(target_os = "macos")]
    return macos::show(app, title, body, place, asked);
    #[cfg(not(target_os = "macos"))]
    {
        let _ = (app, title, body, place, asked);
        false
    }
}

/// The project's own window comes forward when it has one, and its page opens
/// the tab.
#[cfg_attr(not(target_os = "macos"), allow(dead_code))]
fn opened(app: &AppHandle, place: Option<Place>) {
    let Some(place) = place else {
        return crate::lifecycle::show_main(app);
    };
    if !crate::detached::focus(app, &place.project) {
        crate::lifecycle::show_main(app);
    }
    let store = app.state::<Arc<crate::status::StatusStore>>();
    let pane = place.pane_now(|pane| store.current_pane(pane));
    let _ = app.emit(
        OPENED_EVENT,
        json!({ "project": place.project, "pane": pane }),
    );
}

#[cfg(test)]
mod tests {
    use super::*;

    fn place(elsewhere: bool) -> Place {
        let standing = if elsewhere {
            Standing::on_paired("web", "lpm-3", "Done")
        } else {
            Standing::of("web", "lpm-3", "Done")
        };
        Place::of(&standing.unwrap())
    }

    fn moved(pane: &str) -> String {
        format!("{pane}-now")
    }

    #[test]
    fn a_banner_opens_its_tab_under_the_id_it_has_now() {
        assert_eq!(place(false).pane_now(moved), "lpm-3-now");
    }

    #[test]
    fn a_tab_from_an_earlier_run_is_not_taken_for_a_new_one() {
        let earlier = Place {
            run: "earlier".into(),
            ..place(false)
        };
        assert_eq!(earlier.pane_now(moved), "");
    }

    #[test]
    fn a_paired_computers_tab_keeps_the_id_it_gave() {
        let earlier = Place {
            run: "earlier".into(),
            ..place(true)
        };
        assert_eq!(earlier.pane_now(moved), "lpm-3");
    }
}
