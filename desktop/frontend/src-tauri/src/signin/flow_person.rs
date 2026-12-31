// What lpm asks the person for while it types a login in, through the request's
// card: a code, an approval, and whether they've cancelled.
use super::super::approval::{Answer, Decision, APPROVING, CODE};
use super::{how, End, Flow, CODE_WAIT};
use crate::logins::fill;
use std::io::Write;
use std::time::Duration;

impl<W: Write> Flow<'_, W> {
    fn ask_code(&mut self, site: &str, refused: usize) -> fill::CodeAnswer {
        let note = match refused {
            0 => String::new(),
            _ => format!("{site} didn’t take that code. Type the newest one to try again."),
        };
        match &self.session {
            Some(session) => session.ask_code(refused, note),
            None => {
                self.session(CODE);
            }
        }
        self.progress("code");
        loop {
            let Some(Answer { decision, from }) = self.wait(CODE_WAIT) else {
                self.unanswered = Some((CODE, CODE_WAIT));
                return fill::CodeAnswer::Gone;
            };
            match decision {
                Decision::Code(code) => {
                    self.progress("filling");
                    return fill::CodeAnswer::Code(code);
                }
                Decision::SignInMyself => return fill::CodeAnswer::SignInMyself,
                Decision::Deny | Decision::Cancel => {
                    self.how = how(from);
                    return fill::CodeAnswer::Gone;
                }
                _ => {}
            }
        }
    }

    /// The site waits for the person to approve the sign-in: the card says so
    /// here and on the phone, with Cancel and "Sign in myself".
    fn ask_approval(&mut self) {
        match &self.session {
            Some(session) => session.set(APPROVING, None),
            None => {
                self.session(APPROVING);
            }
        }
        self.progress("approving");
    }

    /// The sign-in ended while lpm was at it: nobody typed the code in time, or
    /// the person cancelled.
    pub(super) fn gone(&mut self) -> End {
        if self.unanswered.is_some() {
            return End::TimedOut;
        }
        let _ = fill::Person::still_waiting(self);
        End::Denied
    }
}

impl<W: Write> fill::Person for Flow<'_, W> {
    fn code(&mut self, site: &str, refused: usize) -> fill::CodeAnswer {
        self.ask_code(site, refused)
    }

    fn approve(&mut self) -> Result<(), fill::Failure> {
        self.ask_approval();
        Ok(())
    }

    fn still_waiting(&mut self) -> Result<(), fill::Failure> {
        match self.wait(Duration::ZERO) {
            Some(Answer {
                decision: Decision::SignInMyself,
                ..
            }) => Err(fill::Failure::SignInMyself),
            Some(Answer {
                decision: Decision::Deny | Decision::Cancel,
                from,
            }) => {
                self.how = how(from);
                Err(fill::Failure::Gone)
            }
            _ => Ok(()),
        }
    }

    fn commit(&mut self) -> Result<(), fill::Failure> {
        if self.session.as_ref().is_some_and(|s| !s.commit()) {
            self.still_waiting()?;
            return Err(fill::Failure::Gone);
        }
        Ok(())
    }

    fn another_account(&self) -> bool {
        self.another
    }
}
