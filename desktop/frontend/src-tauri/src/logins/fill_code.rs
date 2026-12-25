// The code a site asks for after the password. One it refuses can be typed
// again, on the same page, up to TRIES times. Sites refuse one in their own
// ways: the form loads again, here or at the address it was sent to; the page
// says so where it stands; or it only empties the field.
use super::{
    press_enter, reason, script, settled, type_into, wait_for, CodeAnswer, Failure, Page, Person,
    ENTER_WAIT, QUIET_WAIT, STEP_WAIT,
};
use crate::agentbrowser::Tab;
use crate::logins::{Code, Login, Secret};
use std::time::Instant;
use zeroize::Zeroizing;

/// Sites lock an account after a few wrong codes.
const TRIES: usize = 3;

#[derive(Default)]
pub(super) struct Codes {
    /// The page the last one was typed on.
    on: Option<Page>,
    refused: usize,
    /// The site took one and asked for another kind, on another page.
    second: bool,
    /// It spoke of wrong codes before any was typed, so its words say nothing.
    always_says: bool,
}

impl Codes {
    pub(super) fn typed(&self) -> bool {
        self.on.is_some()
    }

    /// Type a code on `page`, which asks for one: the page the site shows then.
    pub(super) fn enter(
        &mut self,
        tab: &mut dyn Tab,
        login: &Login,
        secret: &Secret,
        person: &mut dyn Person,
        page: &Page,
    ) -> Result<Page, Failure> {
        self.judge(page);
        let code = match (login.code, &secret.totp) {
            (Code::Key, Some(totp)) if !self.typed() => {
                Zeroizing::new(totp.now().map_err(Failure::Reason)?)
            }
            (Code::Key, Some(_)) => return Err(reason(self.not_taken(page))),
            _ if self.refused == TRIES => return Err(reason(self.not_taken(page))),
            _ => match person.code(&page.host, self.refused) {
                CodeAnswer::Code(code) => code,
                CodeAnswer::SignInMyself => return Err(Failure::SignInMyself),
                CodeAnswer::Gone => return Err(Failure::Gone),
                CodeAnswer::NoOther => return Err(reason(self.not_taken(page))),
            },
        };
        // They can take minutes to answer, and the page may have gone on, or
        // somewhere else, meanwhile: what's there now is looked at afresh.
        let Some(now) = wait_for(tab, STEP_WAIT, |_| true) else {
            return Err(reason("the page asking for a code went away"));
        };
        if !now.code || now.host != page.host || now.read_by_others() {
            return Ok(now);
        }
        if tab.lets_agents_in() {
            person.commit()?;
        }
        type_into(tab, "code", &code)?;
        let mut reply = Reply::to(&now, self.always_says);
        press_enter(tab);
        let seen = wait_for(tab, ENTER_WAIT, |page| reply.given(page));
        if seen.is_some() && reply.unheard() {
            let _ = script(tab, "click", "code");
        }
        let after = wait_for(tab, STEP_WAIT, |page| reply.given(page)).unwrap_or(now.clone());
        // A page that has only just changed can still show the field it had.
        let after = if after.code && after.moved_on_from(&now) && !self.refuses(&after) {
            settled(tab, STEP_WAIT).unwrap_or(after)
        } else {
            after
        };
        self.on = Some(now);
        Ok(after)
    }

    /// What a page asking for a code says of the last one typed.
    fn judge(&mut self, page: &Page) {
        let Some(last) = &self.on else {
            self.always_says = page.wrong;
            return;
        };
        if !self.second && !last.same_address(page) && !self.refuses(page) {
            self.second = true;
        } else {
            self.refused += 1;
        }
    }

    fn refuses(&self, page: &Page) -> bool {
        page.wrong && !self.always_says
    }

    fn not_taken(&self, page: &Page) -> String {
        let mut why = match self.refused {
            TRIES => format!("{} refused three codes", page.host),
            _ => "the site didn't take the code".to_string(),
        };
        if page.captcha {
            why.push_str(", and it shows a captcha");
        }
        why
    }
}

/// Watches the page a code was typed on for the site's answer.
struct Reply<'a> {
    before: &'a Page,
    /// What it says of a wrong code is about this one: it had nothing to say,
    /// or stopped saying it.
    fresh: bool,
    deaf: bool,
    /// The code was seen in the field.
    typed: bool,
    emptied: Option<Instant>,
    answered: bool,
}

impl<'a> Reply<'a> {
    fn to(before: &'a Page, deaf: bool) -> Self {
        Reply {
            before,
            fresh: !before.wrong,
            deaf,
            typed: false,
            emptied: None,
            answered: false,
        }
    }

    /// Nothing says the site got the code: it's still in the field.
    fn unheard(&self) -> bool {
        !self.answered && self.emptied.is_none()
    }

    fn given(&mut self, now: &Page) -> bool {
        self.answered = self.hears(now);
        self.answered
    }

    fn hears(&mut self, now: &Page) -> bool {
        if now.moved_on_from(self.before) {
            return true;
        }
        if now.wrong && self.fresh && !self.deaf {
            return true;
        }
        self.fresh |= !now.wrong;
        if now.coded {
            self.typed = true;
            self.emptied = None;
            return false;
        }
        // Some empty the field while they check the code, so only one that
        // stays empty was refused.
        self.typed && self.emptied.get_or_insert_with(Instant::now).elapsed() >= QUIET_WAIT
    }
}

/// The page after a code, once the site has gone back to its start.
pub(super) fn started_over(page: &Page) -> String {
    format!(
        "{} didn't take the code, and started the sign-in over",
        page.host
    )
}

#[cfg(test)]
#[path = "fill_code_tests.rs"]
mod tests;
