// One `lpm signin` from start to end. An Always login is typed in with no
// card. Otherwise the card waits on the person: Allow types the saved login in,
// asking them for a code the site wants and lpm can't make, and to approve the
// sign-in when the site waits for that; "Sign in myself" opens the site for
// them and, once they're done, offers to save what they typed. The agent hears
// progress lines and the end, never a secret.
use super::approval::{Answer, Decision, From, Request, Session, APPROVING, ASKING, CODE};
use super::relay::{self, Remote};
use crate::logins::{self, capture, fill, Found, Rule};
use crate::rt::AppHandle;
use std::io::Write;
use std::time::Duration;

const ASK_WAIT: Duration = Duration::from_secs(5 * 60);
const CODE_WAIT: Duration = Duration::from_secs(5 * 60);
/// Long enough for a code by email and a second factor, and under the 10
/// minutes the CLI waits for its next line.
const SIGN_IN_WAIT: Duration = Duration::from_secs(9 * 60);
/// A paired server's request that ended there, answered by another of its Macs.
const ELSEWHERE: &str = "elsewhere";
/// Answered on the Mac driving this one, or that Mac's phone.
const OTHER_MAC: &str = "otherMac";
/// The agent stopped waiting before anyone answered: its card goes, and
/// nothing happened to note.
const LEFT: &str = "left";

/// Who answered, for the activity log.
fn how(from: From) -> &'static str {
    match from {
        From::Phone => "phone",
        From::Mac => "mac",
        From::Asker => ELSEWHERE,
        From::OtherMac => OTHER_MAC,
    }
}

#[derive(Debug, PartialEq, Clone, Copy)]
pub(super) enum End {
    SignedIn,
    Denied,
    TimedOut,
}

impl End {
    pub fn word(self) -> &'static str {
        match self {
            End::SignedIn => "signed_in",
            End::Denied => "denied",
            End::TimedOut => "timeout",
        }
    }
}

pub(super) struct Flow<'a, W: Write> {
    app: &'a AppHandle,
    req: Request,
    found: Option<Found>,
    w: &'a mut W,
    session: Option<Session>,
    /// How it ended, for the activity log.
    how: &'static str,
    /// Nobody typed the code the site asked for in time.
    no_code: bool,
    /// A paired server's request: it fills there, with this Mac's login.
    remote: Option<Remote>,
    /// The project whose logins, sites and activity this sign-in counts in.
    key: String,
}

impl<'a, W: Write> Flow<'a, W> {
    pub fn new(app: &'a AppHandle, req: Request, found: Option<Found>, w: &'a mut W) -> Self {
        let key = req.project.clone();
        Flow {
            app,
            req,
            found,
            w,
            session: None,
            how: "",
            no_code: false,
            remote: None,
            key,
        }
    }

    /// A paired server's request, its project's logins kept here under `key`.
    pub fn relayed(mut self, remote: Remote, key: String) -> Self {
        self.remote = Some(remote);
        self.key = key;
        self
    }

    pub fn run(mut self) -> End {
        let end = self.go();
        if self.how == ELSEWHERE || self.how == LEFT {
            return end;
        }
        logins::sites::note(
            &self.key,
            &self.req.site,
            &self.req.url,
            end == End::SignedIn,
        );
        logins::activity::record(logins::activity::Entry {
            project: &self.key,
            site: &self.req.site,
            agent: &self.req.agent,
            result: end.word(),
            how: self.how,
            login: match (&self.found, self.how) {
                (_, "self") | (None, _) => "",
                (Some(found), _) if found.shared => "shared",
                _ => "own",
            },
        });
        logins::commands::changed(self.app, &self.key);
        end
    }

    fn progress(&mut self, what: &str) {
        super::progress(self.w, what);
    }

    fn session(&mut self, stage: &'static str) -> &Session {
        if self.session.is_none() {
            let mut req = self.req.clone();
            req.stage = stage;
            self.session = Some(Session::open(self.app, req));
        }
        self.session.as_ref().expect("opened above")
    }

    fn go(&mut self) -> End {
        let always = self
            .found
            .as_ref()
            .is_some_and(|f| f.login.rule == Rule::Always);
        if always {
            self.how = "always";
            match self.fill() {
                Ok(()) => {
                    super::tell_signed_in(self.app, &self.req);
                    return End::SignedIn;
                }
                Err(fill::Failure::SignInMyself) => {
                    if let Some(end) = self.sign_in_myself() {
                        return end;
                    }
                }
                Err(fill::Failure::Gone) => return self.gone(),
                Err(fill::Failure::Reason(why)) => self.couldnt(why),
            }
        }
        self.session(ASKING);
        self.progress("waiting");
        loop {
            let Some(Answer { decision, from }) = self.asked() else {
                return End::TimedOut;
            };
            let end = match decision {
                Decision::SignInMyself => self.sign_in_myself(),
                Decision::Allow { always } => self.allow(always, from),
                Decision::Deny | Decision::Cancel => {
                    self.how = how(from);
                    Some(End::Denied)
                }
                Decision::Done | Decision::Code(_) => None,
            };
            if let Some(end) = end {
                return end;
            }
        }
    }

    fn wait(&self, limit: Duration) -> Option<Answer> {
        self.session.as_ref()?.wait(limit)
    }

    /// The person's answer while the card asks, or None when nobody answered
    /// in time or the agent stopped waiting. Once they've answered, a sign-in
    /// under way goes on without it.
    fn asked(&mut self) -> Option<Answer> {
        let (session, w) = (self.session.as_ref()?, &mut *self.w);
        let mut left = false;
        let answer = session.wait_while(ASK_WAIT, || {
            left = !crate::agentexec::still_there(w);
            !left
        });
        if left {
            self.how = LEFT;
        }
        answer
    }

    /// lpm tried and couldn't: say why on the card, and offer only what's left.
    fn couldnt(&mut self, why: String) {
        let note = format!(
            "lpm couldn't sign in by itself: {}.",
            why.trim_end_matches('.')
        );
        match &self.session {
            Some(session) => session.set(ASKING, Some(note), Some(false)),
            None => {
                self.req.note = note;
                if let Some(login) = self.req.login.as_mut() {
                    login.can_fill = false;
                }
            }
        }
    }

    fn allow(&mut self, always: bool, from: From) -> Option<End> {
        let touch_id = self
            .found
            .as_ref()
            .is_some_and(|f| f.login.rule == Rule::TouchId);
        self.how = if from == From::Mac && touch_id {
            "touchId"
        } else {
            how(from)
        };
        if always {
            if let Some(found) = self.found.as_ref().filter(|f| f.mine()) {
                let _ = logins::set_rule(found, Rule::Always);
            }
        }
        match self.fill() {
            Ok(()) => Some(End::SignedIn),
            Err(fill::Failure::SignInMyself) => self.sign_in_myself(),
            Err(fill::Failure::Gone) => Some(self.gone()),
            Err(fill::Failure::Reason(why)) => {
                self.couldnt(why);
                self.progress("waiting");
                None
            }
        }
    }

    fn fill(&mut self) -> Result<(), fill::Failure> {
        let found = self
            .found
            .take()
            .ok_or_else(|| fill::Failure::Reason("lpm has no login saved for this site".into()))?;
        let result = logins::secret(&found)
            .map_err(fill::Failure::Reason)
            .and_then(|secret| {
                self.progress("filling");
                let (project, url) = (self.req.project.clone(), self.req.url.clone());
                match self.remote.clone() {
                    Some(remote) => relay::fill(&remote, &found.login, &secret, self),
                    None => fill::sign_in(&project, &url, &found.login, &secret, self),
                }
            });
        self.found = Some(found);
        result
    }

    fn ask_code(&mut self) -> fill::CodeAnswer {
        match &self.session {
            Some(session) => session.set(CODE, None, None),
            None => {
                self.session(CODE);
            }
        }
        self.progress("code");
        loop {
            match self.wait(CODE_WAIT).map(|a| a.decision) {
                Some(Decision::Code(code)) => {
                    self.progress("filling");
                    return fill::CodeAnswer::Code(code);
                }
                Some(Decision::SignInMyself) => return fill::CodeAnswer::SignInMyself,
                Some(Decision::Deny | Decision::Cancel) => return fill::CodeAnswer::Gone,
                None => {
                    self.no_code = true;
                    return fill::CodeAnswer::Gone;
                }
                Some(_) => {}
            }
        }
    }

    /// The site waits for the person to approve the sign-in: the card says so
    /// here and on the phone, with Cancel and "Sign in myself".
    fn ask_approval(&mut self) {
        match &self.session {
            Some(session) => session.set(APPROVING, None, None),
            None => {
                self.session(APPROVING);
            }
        }
        self.progress("approving");
    }

    fn gone(&self) -> End {
        if self.no_code {
            End::TimedOut
        } else {
            End::Denied
        }
    }

    /// The person signs in where the agents browse; None when the site
    /// couldn't be opened and the card asks again.
    fn sign_in_myself(&mut self) -> Option<End> {
        if self.remote.is_some() {
            if let Some(session) = &self.session {
                let note = format!("{} has no screen to sign in on yourself.", self.req.machine);
                session.set(ASKING, Some(note), None);
            }
            return None;
        }
        self.how = "self";
        let opened = crate::agentbrowser::show_for_signin(&self.req.project, &self.req.url);
        let watch = match opened {
            Ok(tab) => tab.map(capture::watch),
            Err(e) => {
                if let Some(session) = &self.session {
                    session.set(
                        ASKING,
                        Some(format!("lpm couldn't open the site: {e}.")),
                        None,
                    );
                }
                self.progress("waiting");
                return None;
            }
        };
        self.progress("signing_in");
        let answer = self.wait(SIGN_IN_WAIT).map(|a| a.decision);
        let seen = watch.map(capture::Watch::finish);
        match answer {
            Some(Decision::Done) => {
                if let Some(seen) = seen {
                    super::offer::make(self.app, &self.req, seen);
                }
                Some(End::SignedIn)
            }
            Some(_) => Some(End::Denied),
            None => Some(End::TimedOut),
        }
    }
}

impl<W: Write> fill::Person for Flow<'_, W> {
    fn code(&mut self) -> fill::CodeAnswer {
        self.ask_code()
    }

    fn approve(&mut self) -> Result<(), fill::Failure> {
        self.ask_approval();
        Ok(())
    }

    fn still_waiting(&mut self) -> Result<(), fill::Failure> {
        match self.wait(Duration::ZERO).map(|a| a.decision) {
            Some(Decision::SignInMyself) => Err(fill::Failure::SignInMyself),
            Some(Decision::Deny | Decision::Cancel) => Err(fill::Failure::Gone),
            _ => Ok(()),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::End;

    #[test]
    fn the_agent_hears_one_of_three_words() {
        let words: Vec<_> = [End::SignedIn, End::Denied, End::TimedOut]
            .iter()
            .map(|e| e.word())
            .collect();
        assert_eq!(words, ["signed_in", "denied", "timeout"]);
    }
}
