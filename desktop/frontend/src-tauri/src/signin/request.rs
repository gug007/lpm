// An agent's `lpm signin` as the card draws it, here, on a phone and on a Mac
// driving this one.
use crate::logins::choices::Choices;
use crate::logins::{Code, Found, Rule};
use serde::Serialize;

#[derive(Serialize, Clone, Debug, PartialEq, Default)]
#[serde(rename_all = "camelCase")]
pub(crate) struct Request {
    pub id: String,
    /// The agent asking ("Codex"), when lpm could tell.
    pub agent: String,
    /// The tab it asks from, when lpm could tell and it's one here.
    pub pane: String,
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
    /// Every login the project may use for the site, that one included, when it
    /// has more than one.
    pub accounts: Vec<LoginCard>,
    /// Why lpm couldn't sign in by itself, when it tried, or that the site
    /// refused the last code.
    pub note: String,
    /// How many codes the site has refused.
    pub refused_codes: usize,
    /// While lpm types the login in: "cancel" still stops it.
    pub can_cancel: bool,
    /// The site turned the agent browser away: the person's own Chrome is the
    /// way in, for a project on this computer.
    pub turned_away: bool,
    /// "never" is an answer it takes: not on an older lpm.
    pub can_never: bool,
    /// The paired computer whose agent asks: a server this Mac signs in from
    /// afar, or a Mac it drives (signin/peers.rs). Empty for this computer's
    /// own agents.
    pub machine: String,
    /// The person can sign in themselves on `machine` (a Mac with a screen),
    /// though not from here.
    pub sign_in_there: bool,
}

impl Request {
    /// The logins lpm may sign in with, and the one it starts on.
    pub fn offering(mut self, choices: &Choices) -> Request {
        self.login = choices
            .first()
            .map(|f| LoginCard::of(f, &self.site, choices.used(f)));
        if choices.all.len() > 1 {
            self.accounts = choices
                .all
                .iter()
                .map(|f| LoginCard::of(f, &self.site, choices.used(f)))
                .collect();
        }
        self
    }

    /// The login with `id` on the card, the one it's on when that's empty.
    pub fn account(&self, id: &str) -> Option<&LoginCard> {
        let on = self.login.as_ref();
        on.filter(|l| id.is_empty() || l.id == id)
            .or_else(|| self.accounts.iter().find(|l| l.id == id))
    }

    /// lpm tried the login the card is on, and couldn't sign in with it.
    pub fn tried(&mut self, wrong_password: bool) {
        let Some(login) = self.login.as_mut() else {
            return;
        };
        login.can_fill = false;
        login.wrong_password = wrong_password;
        if let Some(listed) = self.accounts.iter_mut().find(|l| l.id == login.id) {
            *listed = login.clone();
        }
    }
}

#[derive(Serialize, Clone, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub(crate) struct LoginCard {
    pub id: String,
    pub username: String,
    pub rule: Rule,
    pub code: Code,
    /// Another project's login, shared with this one: the card can't set it
    /// to Always.
    pub shared: bool,
    /// The project that shares it, when that's another one.
    pub owner: String,
    /// Unix seconds: when lpm last signed an agent in here with it.
    pub last_used: i64,
    /// lpm can type it: it keeps a password, and its last try didn't fail.
    pub can_fill: bool,
    /// The site just refused its password, and the card may save a new one.
    pub wrong_password: bool,
    /// Email, banking and the like: the card warns before Always.
    pub sensitive: bool,
    /// The paired Mac that keeps it, when not this computer.
    pub kept_on: String,
    /// The site it signs in through when that isn't the one asked for: the
    /// Google or GitHub sign-in behind an app's "Continue with …".
    pub via: String,
}

impl LoginCard {
    /// A saved login lpm found for `site`, as the card shows it.
    pub(super) fn of(f: &Found, site: &str, last_used: i64) -> LoginCard {
        LoginCard {
            id: f.login.id.clone(),
            username: f.login.username.clone(),
            rule: f.login.rule,
            code: f.login.code,
            shared: !f.mine(),
            owner: if f.mine() {
                String::new()
            } else {
                f.login.owner.clone()
            },
            last_used,
            can_fill: f.login.rule != Rule::Myself,
            wrong_password: false,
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
