// An agent's `lpm signin` as the card draws it, here, on a phone and on a Mac
// driving this one.
use crate::logins::{Code, Rule};
use serde::Serialize;

#[derive(Serialize, Clone, Debug, PartialEq, Default)]
#[serde(rename_all = "camelCase")]
pub(crate) struct Request {
    pub id: String,
    /// The agent asking ("Codex"), when lpm could tell.
    pub agent: String,
    pub project: String,
    /// The site's host, as the card names it: "console.acme.dev".
    pub site: String,
    pub url: String,
    /// The page it asks to open, as the card shows it (signin/address.rs).
    pub address: String,
    /// The agent's words for why, possibly empty.
    pub reason: String,
    /// "lpm" for the agent browser, "my-chrome" for the person's own Chrome.
    pub browser: &'static str,
    pub stage: &'static str,
    /// The saved login lpm would sign in with, if any.
    pub login: Option<LoginCard>,
    /// Why lpm couldn't sign in by itself, when it tried, or that the site
    /// refused the last code.
    pub note: String,
    /// How many codes the site has refused.
    pub refused_codes: usize,
    /// While lpm types the login in: "cancel" still stops it.
    pub can_cancel: bool,
    /// The paired computer whose agent asks: a server this Mac signs in from
    /// afar, or a Mac it drives (signin/peers.rs). Empty for this computer's
    /// own agents.
    pub machine: String,
    /// The person can sign in themselves on `machine` (a Mac with a screen),
    /// though not from here.
    pub sign_in_there: bool,
}

#[derive(Serialize, Clone, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub(crate) struct LoginCard {
    pub username: String,
    pub rule: Rule,
    pub code: Code,
    /// Another project's login, shared with this one: the card can't set it
    /// to Always.
    pub shared: bool,
    /// lpm can type it: it keeps a password, and its last try didn't fail.
    pub can_fill: bool,
    /// Email, banking and the like: the card warns before Always.
    pub sensitive: bool,
    /// The paired Mac that keeps it, when not this computer.
    pub kept_on: String,
    /// The site it signs in through when that isn't the one asked for: the
    /// Google or GitHub sign-in behind an app's "Continue with …".
    pub via: String,
}

impl LoginCard {
    /// The saved login lpm found for `site`, as the card shows it.
    pub fn of(f: &crate::logins::Found, site: &str) -> LoginCard {
        LoginCard {
            username: f.login.username.clone(),
            rule: f.login.rule,
            code: f.login.code,
            shared: !f.mine(),
            can_fill: f.login.rule != Rule::Myself,
            sensitive: crate::logins::sensitive(&f.login.site),
            kept_on: String::new(),
            via: if f.login.site == site {
                String::new()
            } else {
                f.login.site.clone()
            },
        }
    }
}
