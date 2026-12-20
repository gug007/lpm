// An agent's `lpm signin` as the person sees it, on this Mac's card and on a
// phone's: which site, which agent and why, and the saved login lpm would use.
// A request moves through its stages here (asking, filling, a code to type, a
// sign-in to approve, signing in themselves) while signin/flow.rs waits on the
// person's answers.
use crate::logins::{Code, Rule};
use crate::rt::AppHandle;
use serde::Serialize;
use std::sync::mpsc::{sync_channel, Receiver, RecvTimeoutError, SyncSender};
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
    /// The agent's words for why, possibly empty.
    pub reason: String,
    /// "lpm" for the agent browser, "my-chrome" for the person's own Chrome.
    pub browser: &'static str,
    pub stage: &'static str,
    /// The saved login lpm would sign in with, if any.
    pub login: Option<LoginCard>,
    /// Why lpm couldn't sign in by itself, when it tried.
    pub note: String,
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

pub(crate) enum Decision {
    Deny,
    SignInMyself,
    Allow { always: bool },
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

struct Pending {
    req: Request,
    answer: SyncSender<Answer>,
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
    pub fn open(app: &AppHandle, req: Request) -> Session {
        let (tx, rx) = sync_channel(4);
        let id = req.id.clone();
        list().push(Pending {
            req: req.clone(),
            answer: tx,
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

    /// Move the request on, with lpm's note on why when it couldn't sign in.
    pub fn set(&self, stage: &'static str, note: Option<String>, can_fill: Option<bool>) {
        let req = {
            let mut list = list();
            let Some(p) = list.iter_mut().find(|p| p.req.id == self.id) else {
                return;
            };
            p.req.stage = stage;
            if let Some(note) = note {
                p.req.note = note;
            }
            if let (Some(can_fill), Some(login)) = (can_fill, p.req.login.as_mut()) {
                login.can_fill = can_fill;
            }
            p.req.clone()
        };
        let _ = self.app.emit(REQUEST_EVENT, ());
        if stage == CODE || stage == APPROVING {
            tell_person(&self.app, &req);
        }
    }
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

/// A notification when the person isn't looking at lpm, here and on the phone.
pub(crate) fn tell_person(app: &AppHandle, req: &Request) {
    if !crate::statusnotify::window_attended(app) {
        let (title, line) = notice_words(req);
        crate::statusnotify::notify_now(app, &title, &format!("{line}. Open lpm to answer."));
    }
    crate::remote::push_signin_request(app, req);
}

pub(crate) fn who(req: &Request) -> &str {
    if req.agent.is_empty() {
        "An agent"
    } else {
        &req.agent
    }
}

/// (title, line) of a notification about a request: "Sign-in needed ·
/// github.com" and who asks in which project, and why.
pub(crate) fn notice_words(req: &Request) -> (String, String) {
    let place = match (req.project.is_empty(), req.machine.is_empty()) {
        (true, _) => String::new(),
        (false, true) => format!(" in {}", crate::config::project_display_name(&req.project)),
        (false, false) => format!(" in {} on {}", req.project, req.machine),
    };
    if req.stage == CODE {
        return (
            format!("Sign-in code needed · {}", req.site),
            format!(
                "{}{place} is signing in: type the code {} asks for",
                who(req),
                req.site
            ),
        );
    }
    if req.stage == APPROVING {
        return (
            format!("Approve the sign-in · {}", req.site),
            format!(
                "{}{place} is signing in: {} waits for you to approve it",
                who(req),
                req.site
            ),
        );
    }
    let mut reason: String = req.reason.chars().take(80).collect();
    if req.reason.chars().nth(80).is_some() {
        reason.push('…');
    }
    let line = if reason.is_empty() {
        format!("{}{place} needs you to sign in", who(req))
    } else {
        format!("{}{place}: “{reason}”", who(req))
    };
    (format!("Sign-in needed · {}", req.site), line)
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

/// Answer request `id`: "deny", "self" or "allow" while it asks ("always" sets
/// its login to Always), "code" with the code the site asks for, "self" or
/// "cancel" while the site waits for them to approve it, "done" or "cancel"
/// while the person signs in themselves.
#[tauri::command(async)]
pub fn signin_answer(
    app: AppHandle,
    id: String,
    decision: String,
    always: Option<bool>,
    code: Option<String>,
) -> Result<(), String> {
    answer(
        &app,
        &id,
        &decision,
        always.unwrap_or(false),
        code,
        From::Mac,
    )
}

/// The answer to request `id`, from this Mac's card or a phone's, or the Mac
/// driving this one. Allowing an "Ask with Touch ID" login here asks for Touch
/// ID first; a phone asks for Face ID itself before it sends the answer. A
/// paired Mac's request goes back to that Mac.
pub(crate) fn answer(
    app: &AppHandle,
    id: &str,
    decision: &str,
    always: bool,
    code: Option<String>,
    from: From,
) -> Result<(), String> {
    if decision == "allow" && from == From::Mac {
        let req = signin_requests()
            .into_iter()
            .find(|r| r.id == id)
            .ok_or("that request is gone")?;
        if req.login.as_ref().is_some_and(|l| l.rule == Rule::TouchId) {
            crate::logins::touchid::confirm(&format!("sign {} in to {}", who(&req), req.site))?;
        }
    }
    let mine = list().iter().any(|p| p.req.id == id);
    if !mine && from != From::OtherMac {
        if let Some(sent) = super::peers::answer(app, id, decision, always, code.as_deref()) {
            return sent;
        }
    }
    let decision = match decision {
        "self" => Decision::SignInMyself,
        "allow" => Decision::Allow { always },
        "done" => Decision::Done,
        "cancel" => Decision::Cancel,
        "code" => Decision::Code(Zeroizing::new(code.unwrap_or_default().trim().to_string())),
        _ => Decision::Deny,
    };
    take_answer(id, Answer { decision, from })?;
    let _ = app.emit(REQUEST_EVENT, ());
    Ok(())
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
    let _ = list.remove(i).answer.try_send(Answer {
        decision: Decision::Cancel,
        from: From::Asker,
    });
    true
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
    let can_fill = req
        .login
        .as_ref()
        .is_some_and(|l| l.can_fill && l.rule != Rule::Myself);
    let next = match (&answer.decision, req.stage) {
        (Decision::Deny, ASKING) => None,
        (Decision::SignInMyself, ASKING | CODE | APPROVING) => Some(SIGNING_IN),
        (Decision::Allow { .. }, ASKING) if can_fill => Some(FILLING),
        (Decision::Code(code), CODE) if !code.is_empty() => Some(FILLING),
        (Decision::Cancel, CODE | APPROVING | SIGNING_IN) | (Decision::Done, SIGNING_IN) => None,
        _ => return Err("that answer doesn't fit the request any more".into()),
    };
    match next {
        Some(stage) => {
            list[i].req.stage = stage;
            if stage == SIGNING_IN {
                list[i].req.note.clear();
            }
            let _ = list[i].answer.try_send(answer);
        }
        None => {
            let _ = list.remove(i).answer.try_send(answer);
        }
    }
    Ok(())
}

#[cfg(test)]
#[path = "approval_tests.rs"]
mod tests;
