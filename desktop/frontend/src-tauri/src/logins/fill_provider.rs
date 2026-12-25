// Signing in to an app through a provider: a login saved for Google, GitHub and
// the like also serves the apps whose sign-in page has a "Continue with Google"
// button. lpm presses only the button naming the provider whose login it holds,
// picks the saved account where the provider lists the ones it knows, and then
// signs in on the provider's own page as anywhere else.
use super::{reason, script, wait_for, Failure, Page, Person, ENTER_WAIT, STEP_WAIT};
use crate::agentbrowser::Tab;
use serde_json::json;

pub(super) struct Provider {
    /// Where its sign-in is, subdomains included.
    hosts: &'static [&'static str],
    /// What its buttons call it, as in "Continue with Google".
    names: &'static str,
    /// A button saying only its name counts ("GitHub"); not for a name as
    /// short as X.
    bare: bool,
    label: &'static str,
}

const PROVIDERS: &[Provider] = &[
    Provider {
        hosts: &["accounts.google.com"],
        names: "google",
        bare: true,
        label: "Google",
    },
    Provider {
        hosts: &["github.com"],
        names: "github",
        bare: true,
        label: "GitHub",
    },
    Provider {
        hosts: &[
            "login.microsoftonline.com",
            "login.microsoft.com",
            "login.live.com",
        ],
        names: "microsoft|microsoft account",
        bare: true,
        label: "Microsoft",
    },
    Provider {
        hosts: &["appleid.apple.com", "idmsa.apple.com"],
        names: "apple",
        bare: true,
        label: "Apple",
    },
    Provider {
        hosts: &["facebook.com"],
        names: "facebook",
        bare: true,
        label: "Facebook",
    },
    Provider {
        hosts: &["linkedin.com"],
        names: "linkedin",
        bare: true,
        label: "LinkedIn",
    },
    Provider {
        hosts: &["gitlab.com"],
        names: "gitlab",
        bare: true,
        label: "GitLab",
    },
    Provider {
        hosts: &["bitbucket.org", "id.atlassian.com"],
        names: "bitbucket|atlassian",
        bare: true,
        label: "Atlassian",
    },
    Provider {
        hosts: &["x.com", "twitter.com"],
        names: "x|twitter",
        bare: false,
        label: "X",
    },
    Provider {
        hosts: &["slack.com"],
        names: "slack",
        bare: true,
        label: "Slack",
    },
    Provider {
        hosts: &["discord.com"],
        names: "discord",
        bare: true,
        label: "Discord",
    },
];

/// The tests' provider, on the test site's other name.
#[cfg(test)]
const ACME: Provider = Provider {
    hosts: &["localhost"],
    names: "acme",
    bare: true,
    label: "Acme",
};

/// The provider whose sign-in is on `site`, a host as logins keep it.
pub(super) fn of(site: &str) -> Option<&'static Provider> {
    let host = site.split(':').next().unwrap_or(site);
    #[cfg(test)]
    if ACME.hosts.contains(&host) {
        return Some(&ACME);
    }
    PROVIDERS.iter().find(|p| {
        p.hosts
            .iter()
            .any(|h| host == *h || host.strip_suffix(h).is_some_and(|sub| sub.ends_with('.')))
    })
}

impl Provider {
    fn button(&self) -> String {
        format!(
            "provider:{}",
            json!({ "names": self.names, "bare": self.bare })
        )
    }

    /// The page has the button that signs in with it.
    pub(super) fn offered(&self, tab: &mut dyn Tab) -> bool {
        script(tab, "find", &self.button()).is_ok_and(|found| found == true)
    }

    /// Press its button on `before`, an app's sign-in page: the page it leads
    /// to, None when there's no button.
    pub(super) fn go_through(
        &self,
        tab: &mut dyn Tab,
        person: &mut dyn Person,
        before: &Page,
        site: &str,
    ) -> Result<Option<Page>, Failure> {
        // Signed in to the provider already, that button alone lets them in.
        if tab.lets_agents_in() && self.offered(tab) {
            person.commit()?;
        }
        if !press(tab, &self.button(), before)? {
            return Ok(None);
        }
        let went = |now: &Page| now.host == site || now.moved_on_from(before);
        match wait_for(tab, STEP_WAIT, went) {
            Some(now) if went(&now) => Ok(Some(now)),
            _ => Err(self.stayed(&before.host)),
        }
    }

    /// The app still shows the button after lpm pressed it.
    pub(super) fn stayed(&self, host: &str) -> Failure {
        reason(format!(
            "lpm pressed {} on {host}, and the app didn't move on. If it opens a separate \
             window, lpm can't sign in through that yet",
            self.button_name()
        ))
    }

    /// "Continue with Google", for the reason when there's no such button.
    pub(super) fn button_name(&self) -> String {
        format!("“Continue with {}”", self.label)
    }
}

/// Where the provider lists the accounts it knows ("Choose an account"),
/// press the saved one, or "Use another account" when it isn't listed: the
/// page that leads to, None when there's neither.
pub(super) fn pick_account(
    tab: &mut dyn Tab,
    person: &mut dyn Person,
    username: &str,
    page: &Page,
) -> Result<Option<Page>, Failure> {
    if username.is_empty() {
        return Ok(None);
    }
    if tab.lets_agents_in() {
        person.commit()?;
    }
    let pressed = press(tab, &format!("account:{username}"), page)
        .and_then(|listed| Ok(listed || press(tab, "other:", page)?));
    if !pressed.unwrap_or(false) {
        return Ok(None);
    }
    Ok(Some(
        wait_for(tab, STEP_WAIT, |now| now.moved_on_from(page)).unwrap_or_else(|| page.clone()),
    ))
}

/// Press what `what` names, as a person would, and with a script's click when
/// the page doesn't take that. False when there's nothing to press.
pub(super) fn press(tab: &mut dyn Tab, what: &str, before: &Page) -> Result<bool, Failure> {
    let Some((x, y)) = spot(tab, what) else {
        return Ok(false);
    };
    let mouse = |kind: &str, button: &str| json!({ "type": kind, "x": x, "y": y, "button": button, "clickCount": 1 });
    for event in [
        mouse("mouseMoved", "none"),
        mouse("mousePressed", "left"),
        mouse("mouseReleased", "left"),
    ] {
        tab.call("Input.dispatchMouseEvent", event)
            .map_err(Failure::Reason)?;
    }
    let stayed = wait_for(tab, ENTER_WAIT, |now| now.moved_on_from(before))
        .is_some_and(|now| !now.moved_on_from(before));
    if stayed && spot(tab, what).is_some() {
        let _ = script(tab, "tap", "press");
    }
    Ok(true)
}

fn spot(tab: &mut dyn Tab, what: &str) -> Option<(f64, f64)> {
    let at = script(tab, "spot", what).ok()?;
    Some((at["x"].as_f64()?, at["y"].as_f64()?))
}
