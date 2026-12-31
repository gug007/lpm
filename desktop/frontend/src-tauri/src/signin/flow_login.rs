// Signing in with a login the project keeps, from the card: the account picked
// there, a new password for one the site refused, and what's left to offer when
// lpm couldn't sign in with it.
use super::super::approval::{From, ASKING};
use super::{how, End, Flow};
use crate::logins::fill::Failure;
use crate::logins::{self, Found, Rule};
use std::io::Write;

impl<W: Write> Flow<'_, W> {
    /// Go on with the login `id`; empty is the one the card is on.
    pub(super) fn pick(&mut self, id: &str) {
        let Some(at) = self.others.iter().position(|f| f.login.id == id) else {
            return;
        };
        let picked = self.others.remove(at);
        self.others.extend(self.found.replace(picked));
        self.typed = false;
        self.another = true;
        self.req.login = self.req.account(id).cloned();
    }

    pub(super) fn allow(&mut self, always: bool, from: From) -> Option<End> {
        self.answered(from);
        if always {
            if let Some(found) = self.found.as_ref().filter(|f| f.mine()) {
                let _ = logins::set_rule(found, Rule::Always);
            }
        }
        self.try_login()
    }

    /// The site refused the saved password: this one takes its place, with the
    /// login's rule, code and sharing as they were.
    pub(super) fn new_password(&mut self, password: &str, from: From) -> Option<End> {
        self.answered(from);
        let saved = match self.found.as_ref().filter(|f| f.mine()) {
            Some(found) => {
                let login = &found.login;
                logins::new_password(&self.key, &login.site, &login.username, password)
            }
            None => Ok(false),
        };
        match saved {
            Ok(true) => {
                self.typed = true;
                self.try_login()
            }
            Ok(false) => self.asks_again(Failure::Reason("that login is gone".into())),
            Err(why) => self.asks_again(Failure::Reason(why)),
        }
    }

    fn answered(&mut self, from: From) {
        let touch_id = self
            .found
            .as_ref()
            .is_some_and(|f| f.login.rule == Rule::TouchId);
        self.how = if from == From::Mac && touch_id {
            "touchId"
        } else {
            how(from)
        };
    }

    fn try_login(&mut self) -> Option<End> {
        match self.fill() {
            Ok(()) => Some(End::SignedIn),
            Err(Failure::SignInMyself) => self.sign_in_myself(),
            Err(Failure::Gone) => Some(self.gone()),
            Err(why) => self.asks_again(why),
        }
    }

    fn asks_again(&mut self, why: Failure) -> Option<End> {
        self.couldnt(why);
        self.progress("waiting");
        None
    }

    /// The person's own Chrome is where this project's agents browse now.
    pub(super) fn my_chrome(&mut self) -> Option<End> {
        self.req.browser = crate::agentbrowser::mode_name(true);
        if let Some(session) = &self.session {
            session.update(|req| req.browser = crate::agentbrowser::mode_name(true));
        }
        self.sign_in_myself()
    }

    /// lpm tried and couldn't: say why on the card, and offer only what's left.
    pub(super) fn couldnt(&mut self, why: Failure) {
        let here = self.req.machine.is_empty();
        let agents_own = self.req.browser == crate::agentbrowser::mode_name(false);
        let turned_away = here && agents_own && matches!(why, Failure::TurnedAway(_));
        if turned_away {
            // The extension takes a moment to find lpm once lpm listens for it.
            std::thread::spawn(crate::agentbrowser::chrome_connected);
        }
        let mine = self.found.as_ref().is_some_and(Found::mine);
        let in_vault = self
            .found
            .as_ref()
            .is_some_and(|f| !f.login.item.is_empty());
        let wrong_password = mine && !in_vault && matches!(why, Failure::WrongPassword(_));
        // Put right in 1Password, the same login may do.
        let again = match &why {
            Failure::Vault(_) => true,
            Failure::WrongPassword(_) => in_vault,
            _ => false,
        };
        let note = match why {
            Failure::Vault(why) => why,
            Failure::WrongPassword(site) if in_vault => format!(
                "{site} didn’t take the password from 1Password. Change it there, then try again."
            ),
            Failure::WrongPassword(site) if self.typed => {
                format!("{site} didn’t take that password either.")
            }
            Failure::WrongPassword(site) => {
                let shared_by = self.found.as_ref().filter(|f| !f.mine());
                match shared_by.map(|f| crate::config::project_display_name(&f.login.owner)) {
                    Some(owner) => format!(
                        "{site} didn’t take the saved password. It may have changed: {owner} \
                         shares this login, so change it in {owner}’s Browser & sign-ins."
                    ),
                    None => {
                        format!("{site} didn’t take the saved password. It may have changed.")
                    }
                }
            }
            Failure::TurnedAway(site) if turned_away => format!(
                "{site} turns away automated browsers like the agent browser. Your own Chrome can \
                 sign in there."
            ),
            Failure::TurnedAway(site) if here => {
                format!("{site} turned lpm away in your Chrome as well.")
            }
            why => format!(
                "lpm couldn't sign in by itself: {}.",
                why.why().unwrap_or_default().trim_end_matches('.')
            ),
        };
        let change = |req: &mut super::Request| {
            req.stage = ASKING;
            req.note = note;
            req.turned_away = turned_away;
            if !again {
                req.tried(wrong_password);
            }
        };
        match &self.session {
            Some(session) => session.update(change),
            None => change(&mut self.req),
        }
    }
}
