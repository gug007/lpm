// An agent's `lpm signin` as the person sees it, on this Mac's card and on a
// phone's: which site, which agent and why, and the saved login lpm would use.
// A request moves through its stages here (asking, filling, a code to type, a
// sign-in to approve, signing in themselves) while signin/flow.rs waits on the
// person's answers.
pub(crate) use super::notice::{notice_words, tell_person, who};
pub(crate) use super::request::{LoginCard, Request};
use crate::logins::fill::Stop;
use crate::logins::Rule;
use crate::rt::AppHandle;
use serde::{Deserialize, Serialize};
use std::sync::mpsc::{channel, Receiver, RecvTimeoutError, Sender};
use std::sync::Mutex;
use std::time::{Duration, Instant};
use tauri::Emitter;
use zeroize::Zeroizing;

pub(crate) const REQUEST_EVENT: &str = "signin-request";

pub(crate) const ASKING: &str = "asking";
pub(crate) const FILLING: &str = "filling";
pub(crate) const CODE: &str = "code";
/// The site waits for the person to approve the sign-in: a prompt on their
/// phone, a security key.
pub(crate) const APPROVING: &str = "approving";
pub(crate) const SIGNING_IN: &str = "signingIn";

pub(crate) enum Decision {
    Deny,
    SignInMyself,
    /// Type a saved login in: the one the card is on, or the one picked there.
    Allow {
        always: bool,
        login: String,
    },
    /// The site refused the login's password: save this one, and try again.
    NewPassword {
        password: Zeroizing<String>,
        login: String,
    },
    /// The project is on the person's own Chrome now: sign in there.
    MyChrome,
    /// They went to add the lpm extension to their Chrome.
    SettingUpChrome,
    /// Deny, and never ask for this site in this project again.
    Never,
    /// Bring the site they sign in on to the front again.
    Show,
    Done,
    Cancel,
    Code(Zeroizing<String>),
}

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub(crate) enum From {
    Mac,
    Phone,
    /// The paired server whose agent asked: another Mac answered it, or the
    /// agent stopped waiting.
    Asker,
    /// The Mac driving this one, from its card or its phone: it confirmed a
    /// Touch ID login itself.
    OtherMac,
}

pub(crate) struct Answer {
    pub decision: Decision,
    pub from: From,
}

/// What the person chose on the card, as the card, a phone or the Mac driving
/// this one sends it.
#[derive(Serialize, Deserialize, Clone, Default)]
#[serde(rename_all = "camelCase", default)]
pub(crate) struct Choice {
    pub decision: String,
    pub always: bool,
    /// The code the site asks for.
    pub code: Option<String>,
    /// The account picked on the card, when the project has more than one.
    pub login: Option<String>,
    /// The new password for a login whose own the site refused.
    pub password: Option<String>,
}

impl Choice {
    /// It has lpm type a saved login in.
    fn signs_in(&self) -> bool {
        matches!(&*self.decision, "allow" | "password")
    }

    fn into_decision(self) -> Decision {
        let login = self.login.unwrap_or_default();
        match &*self.decision {
            "self" => Decision::SignInMyself,
            "allow" => Decision::Allow {
                always: self.always,
                login,
            },
            "password" => Decision::NewPassword {
                password: Zeroizing::new(self.password.unwrap_or_default()),
                login,
            },
            "never" => Decision::Never,
            "show" => Decision::Show,
            "done" => Decision::Done,
            "cancel" => Decision::Cancel,
            "code" => Decision::Code(Zeroizing::new(
                self.code.unwrap_or_default().trim().to_string(),
            )),
            _ => Decision::Deny,
        }
    }
}

struct Pending {
    req: Request,
    answer: Sender<Answer>,
    /// Stops lpm typing, where that can be stopped.
    stop: Option<Stop>,
}

static PENDING: Mutex<Vec<Pending>> = Mutex::new(Vec::new());

fn list() -> std::sync::MutexGuard<'static, Vec<Pending>> {
    PENDING.lock().unwrap_or_else(|e| e.into_inner())
}

/// A request while it's listed: it leaves the list when dropped.
pub(crate) struct Session {
    app: AppHandle,
    id: String,
    rx: Receiver<Answer>,
}

impl Session {
    pub fn open(app: &AppHandle, req: Request, stop: Option<Stop>) -> Session {
        let (tx, rx) = channel();
        let id = req.id.clone();
        list().push(Pending {
            req: req.clone(),
            answer: tx,
            stop,
        });
        let _ = app.emit(REQUEST_EVENT, &req);
        tell_person(app, &req);
        Session {
            app: app.clone(),
            id,
            rx,
        }
    }

    pub fn wait(&self, limit: Duration) -> Option<Answer> {
        self.rx.recv_timeout(limit).ok()
    }

    /// The answer within `limit`, asking `there` every tick whether whoever
    /// asked still waits for it: None once they don't, or when nobody answered.
    pub fn wait_while(&self, limit: Duration, there: impl FnMut() -> bool) -> Option<Answer> {
        answer_while(&self.rx, limit, crate::agentexec::TICK, there)
    }

    /// Move the request on, with what lpm has to say about it.
    pub fn set(&self, stage: &'static str, note: Option<String>) {
        self.update(|req| {
            req.stage = stage;
            if let Some(note) = note {
                req.note = note;
            }
        });
    }

    /// Ask for a code, after `refused` the site didn't take.
    pub fn ask_code(&self, refused: usize, note: String) {
        self.update(|req| {
            req.stage = CODE;
            req.refused_codes = refused;
            req.note = note;
        });
    }

    pub fn update(&self, change: impl FnOnce(&mut Request)) {
        let req = {
            let mut list = list();
            let Some(p) = list.iter_mut().find(|p| p.req.id == self.id) else {
                return;
            };
            change(&mut p.req);
            p.req.can_cancel = false;
            p.req.clone()
        };
        let _ = self.app.emit(REQUEST_EVENT, ());
        if req.stage == CODE || req.stage == APPROVING {
            tell_person(&self.app, &req);
        }
    }

    /// Too late to cancel from here on: false when the person was first, or
    /// took the sign-in over.
    pub fn commit(&self) -> bool {
        let changed = match past_cancel(&self.id) {
            Some(changed) => changed,
            None => return false,
        };
        if changed {
            let _ = self.app.emit(REQUEST_EVENT, ());
        }
        true
    }
}

/// Under the list's lock, as answers are: a cancel is either in before this or
/// refused. Whether the request changed, None when it's gone or theirs.
fn past_cancel(id: &str) -> Option<bool> {
    let mut list = list();
    let req = &mut list.iter_mut().find(|p| p.req.id == id)?.req;
    if req.stage == SIGNING_IN {
        return None;
    }
    let changed = req.can_cancel || req.stage != FILLING;
    req.stage = FILLING;
    req.can_cancel = false;
    Some(changed)
}

fn answer_while(
    rx: &Receiver<Answer>,
    limit: Duration,
    tick: Duration,
    mut there: impl FnMut() -> bool,
) -> Option<Answer> {
    let until = Instant::now() + limit;
    loop {
        let left = until.saturating_duration_since(Instant::now());
        match rx.recv_timeout(left.min(tick)) {
            Ok(answer) => return Some(answer),
            Err(RecvTimeoutError::Timeout) if !left.is_zero() && there() => {}
            Err(_) => return None,
        }
    }
}

impl Drop for Session {
    fn drop(&mut self) {
        let mut list = list();
        let before = list.len();
        list.retain(|p| p.req.id != self.id);
        if list.len() != before {
            drop(list);
            let _ = self.app.emit(REQUEST_EVENT, ());
        }
    }
}

/// The requests waiting on the person, oldest first, then the ones of the
/// paired Macs this one drives.
#[tauri::command]
pub fn signin_requests() -> Vec<Request> {
    super::peers::merged(own_requests())
}

/// This computer's own agents' requests.
pub(crate) fn own_requests() -> Vec<Request> {
    list().iter().map(|p| p.req.clone()).collect()
}

/// Answer request `id`: "deny", "never", "self" or "allow" while it asks
/// ("always" sets its login to Always, `login` picks another account), or
/// "password" with a new one for a login the site refused; "code" with the code
/// the site asks for, "self" or "cancel" while the site waits for them to
/// approve it, "cancel" while lpm types the login in, "done", "show" (bring the
/// site forward again) or "cancel" while the person signs in themselves.
#[tauri::command(async)]
pub fn signin_answer(
    app: AppHandle,
    id: String,
    decision: String,
    always: Option<bool>,
    code: Option<String>,
    login: Option<String>,
    password: Option<String>,
) -> Result<(), String> {
    let choice = Choice {
        decision,
        always: always.unwrap_or(false),
        code,
        login,
        password,
    };
    answer(&app, &id, choice, From::Mac)
}

/// The answer to request `id`, from this Mac's card or a phone's, or the Mac
/// driving this one. Allowing an "Ask with Touch ID" login here asks for Touch
/// ID first; a phone asks for Face ID itself before it sends the answer. A
/// paired Mac's request goes back to that Mac.
pub(crate) fn answer(app: &AppHandle, id: &str, choice: Choice, from: From) -> Result<(), String> {
    if choice.signs_in() && from == From::Mac {
        let req = signin_requests()
            .into_iter()
            .find(|r| r.id == id)
            .ok_or("that request is gone")?;
        let picked = req.account(choice.login.as_deref().unwrap_or_default());
        if picked.is_some_and(|l| l.rule == Rule::TouchId) {
            crate::logins::touchid::confirm(&format!("sign {} in to {}", who(&req), req.site))?;
        }
    }
    let mine = list().iter().any(|p| p.req.id == id);
    if !mine && from != From::OtherMac {
        if let Some(sent) = super::peers::answer(app, id, &choice) {
            return sent;
        }
    }
    decide(app, id, choice.into_decision(), from)
}

pub(super) fn decide(
    app: &AppHandle,
    id: &str,
    decision: Decision,
    from: From,
) -> Result<(), String> {
    take_answer(id, Answer { decision, from })?;
    let _ = app.emit(REQUEST_EVENT, ());
    Ok(())
}

/// The person said "Never" to `req`: whatever else its project asks for the
/// same site goes with it.
pub(super) fn deny_alike(app: &AppHandle, req: &Request) {
    let family = |r: &Request| crate::session_memory_scope::memory_owner(&r.project);
    let owner = family(req);
    let alike: Vec<String> = own_requests()
        .into_iter()
        .filter(|r| r.id != req.id && r.stage == ASKING)
        .filter(|r| r.site == req.site && r.machine == req.machine && family(r) == owner)
        .map(|r| r.id)
        .collect();
    for id in alike {
        let _ = decide(app, &id, Decision::Never, From::Mac);
    }
}

/// The request ended where it came from (a paired server): its card goes.
pub(crate) fn end(app: &AppHandle, id: &str) {
    if ended(id) {
        let _ = app.emit(REQUEST_EVENT, ());
    }
}

fn ended(id: &str) -> bool {
    let mut list = list();
    let Some(i) = list.iter().position(|p| p.req.id == id) else {
        return false;
    };
    end_with(
        list.remove(i),
        Answer {
            decision: Decision::Cancel,
            from: From::Asker,
        },
    );
    true
}

/// The last answer to a request: a cancel stops lpm typing for it at once.
fn end_with(request: Pending, answer: Answer) {
    if let (Decision::Cancel, Some(stop)) = (&answer.decision, &request.stop) {
        stop.stop();
    }
    let _ = request.answer.send(answer);
}

/// Hands the answer to the waiting side under the list's lock, so the list
/// read on this answer's event already shows where the request went.
fn take_answer(id: &str, answer: Answer) -> Result<(), String> {
    let mut list = list();
    let i = list
        .iter()
        .position(|p| p.req.id == id)
        .ok_or("that request is gone")?;
    let req = &list[i].req;
    let picked = match &answer.decision {
        Decision::Allow { login, .. } => req
            .account(login)
            .filter(|l| l.can_fill && l.rule != Rule::Myself),
        Decision::NewPassword { login, password } => req
            .account(login)
            .filter(|l| l.wrong_password && !password.is_empty()),
        _ => None,
    }
    .cloned();
    let next = match (&answer.decision, req.stage) {
        (Decision::Deny | Decision::Never, ASKING) => None,
        (Decision::SignInMyself, ASKING | CODE | APPROVING) => Some(SIGNING_IN),
        (Decision::Allow { .. } | Decision::NewPassword { .. }, ASKING) if picked.is_some() => {
            Some(FILLING)
        }
        (Decision::MyChrome, ASKING) if req.turned_away => Some(SIGNING_IN),
        (Decision::SettingUpChrome, ASKING) if req.turned_away => Some(ASKING),
        (Decision::Code(code), CODE) if !code.is_empty() => Some(FILLING),
        (Decision::Show, SIGNING_IN) => Some(SIGNING_IN),
        (Decision::Cancel, FILLING) if req.can_cancel => None,
        (Decision::Cancel, CODE | APPROVING | SIGNING_IN) | (Decision::Done, SIGNING_IN) => None,
        _ => return Err("that answer doesn't fit the request any more".into()),
    };
    match next {
        Some(stage) => {
            let can_stop = list[i].stop.is_some();
            let req = &mut list[i].req;
            req.stage = stage;
            req.can_cancel = stage == FILLING && can_stop;
            req.note.clear();
            if picked.is_some() {
                req.login = picked;
            }
            let _ = list[i].answer.send(answer);
        }
        None => end_with(list.remove(i), answer),
    }
    Ok(())
}

#[cfg(test)]
#[path = "approval_tests.rs"]
mod tests;
