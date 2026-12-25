// Saying that a mail account automations use stopped listening (mail_watch.rs):
// a notice that stays in the app until the account listens again or the person
// closes it, a banner when nobody is at the app, and the phones. One for each
// failure, not for each try: what was said is kept with the account, so a
// restart doesn't say it again. A refused app password is said at once; the
// rest may pass, so they wait until they've lasted.
//
// A connected computer's notices are shown here too (mail_stopped/peers.rs),
// which is who hears of a server's.
use crate::jobs::mail_users::{MailUser, MailUsers};
use crate::mail_accounts::{self, Account};
use crate::mail_watch::{self, Trouble};
use crate::notifychannels::NotificationEvent;
use crate::projectnotify::About;
use crate::rt::AppHandle;
use crate::statusnotify::{notify_now, should_notify};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::sync::{Mutex, MutexGuard};
use std::time::Duration;
use tauri::Emitter;

pub(crate) mod peers;

/// With the account's `id` for news, and nothing when the list only changed.
pub(crate) const EVENT: &str = "mail-stopped";
const MAX_SAID: usize = 160;

#[derive(Serialize, Deserialize, Clone, Copy, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub(crate) enum Why {
    /// Gmail turned the app password down.
    Password,
    /// The app password isn't with this computer's secrets any more.
    Gone,
    /// ...or can't be read from them.
    Locked,
    /// Gmail said no to something else.
    Refused,
    Unreachable,
}

impl Why {
    pub(crate) fn new_password_fixes(self) -> bool {
        matches!(self, Why::Password | Why::Gone)
    }

    /// How long it has to last, with the computer awake, to be worth saying.
    fn patience(self) -> Duration {
        match self {
            Why::Password | Why::Gone => Duration::ZERO,
            Why::Locked | Why::Refused => Duration::from_secs(30 * 60),
            Why::Unreachable => Duration::from_secs(60 * 60),
        }
    }
}

/// How long an account has been failing without a break.
#[derive(Default)]
pub(crate) struct Failing {
    awake: Duration,
}

impl Failing {
    /// A wait between two tries: how long the computer was awake for, and
    /// whether it slept, which starts the count again.
    pub(crate) fn waited(&mut self, awake: Duration, slept: bool) {
        self.awake = if slept { awake } else { self.awake + awake };
    }

    /// Whether the failure has lasted. A computer with no network at all says
    /// nothing about the account.
    pub(crate) fn lasted(&mut self, why: Why, online: bool) -> bool {
        if !online && why == Why::Unreachable {
            self.awake = Duration::ZERO;
            return false;
        }
        self.awake >= why.patience()
    }
}

/// What the person was told about an account's failure, kept in mail.json.
#[derive(Serialize, Deserialize, Clone, Copy, Debug, PartialEq)]
pub(crate) struct Told {
    why: Why,
    /// They closed the notice.
    #[serde(default)]
    closed: bool,
}

/// A failure only a new app password fixes is news after one that may pass.
fn is_news(told: Option<Told>, why: Why) -> bool {
    told.map_or(true, |t| {
        why.new_password_fixes() && !t.why.new_password_fixes()
    })
}

#[derive(Clone, Debug)]
struct Stopped {
    id: String,
    name: String,
    address: String,
    why: Why,
    said: String,
    closed: bool,
}

/// One notice, without the computer it's about.
#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
pub(crate) struct Notice {
    pub(crate) id: String,
    account: String,
    text: String,
}

impl Notice {
    /// `machine` is empty for this computer's own.
    fn title(&self, machine: &str) -> String {
        let on = if machine.is_empty() {
            String::new()
        } else {
            format!(" on {machine}")
        };
        format!("{}{on} stopped listening for mail", self.account)
    }
}

static STOPPED: Mutex<Vec<Stopped>> = Mutex::new(Vec::new());

fn list() -> MutexGuard<'static, Vec<Stopped>> {
    STOPPED.lock().unwrap_or_else(|e| e.into_inner())
}

/// `account` failed for long enough to say so. Every later try lands here too.
pub(crate) fn note(app: &AppHandle, account: &Account, trouble: &Trouble) {
    let listed = list().iter().find(|s| s.id == account.id).map(|s| Told {
        why: s.why,
        closed: s.closed,
    });
    if listed.is_some() && !is_news(listed, trouble.why) {
        return;
    }
    let told = listed.or_else(|| mail_accounts::told(&account.id));
    let news = is_news(told, trouble.why);
    let closed = !news && told.is_some_and(|t| t.closed);
    {
        let mut list = list();
        list.retain(|s| s.id != account.id);
        list.push(Stopped {
            id: account.id.clone(),
            name: account.name.clone(),
            address: account.address.clone(),
            why: trouble.why,
            said: trouble.text.clone(),
            closed,
        });
    }
    // It was removed, or nothing wants it any more, while this was written.
    if mail_watch::state(&account.id).0 != "problem" {
        return over(app, &account.id);
    }
    if !news {
        return changed(app);
    }
    mail_accounts::set_told(
        &account.id,
        Some(Told {
            why: trouble.why,
            closed: false,
        }),
    );
    let _ = app.emit(EVENT, json!({ "id": account.id }));
    if let Some(notice) = own().into_iter().find(|n| n.id == account.id) {
        banner(app, &notice, "");
        crate::remote::push_mail_stopped(
            app,
            &notice.id,
            &notice.title(&crate::sys::machine_name()),
            &notice.text,
        );
    }
}

/// `id` listens again, or nobody needs it to.
pub(crate) fn over(app: &AppHandle, id: &str) {
    mail_accounts::set_told(id, None);
    let had = {
        let mut list = list();
        let before = list.len();
        list.retain(|s| s.id != id);
        list.len() != before
    };
    if had {
        changed(app);
    }
}

fn close(app: &AppHandle, id: &str) {
    let why = {
        let mut list = list();
        let Some(one) = list.iter_mut().find(|s| s.id == id && !s.closed) else {
            return;
        };
        one.closed = true;
        one.why
    };
    mail_accounts::set_told(id, Some(Told { why, closed: true }));
    changed(app);
}

fn changed(app: &AppHandle) {
    let _ = app.emit(EVENT, ());
}

fn banner(app: &AppHandle, notice: &Notice, machine: &str) {
    if should_notify(app, NotificationEvent::Automation, About::App) {
        notify_now(app, &notice.title(machine), &notice.text);
    }
}

/// This computer's notices, saying which automations wait as of now.
fn own() -> Vec<Notice> {
    let open: Vec<Stopped> = list().iter().filter(|s| !s.closed).cloned().collect();
    if open.is_empty() {
        return Vec::new();
    }
    let users = MailUsers::load();
    let others = mail_accounts::load().len() > 1;
    open.iter()
        .map(|s| Notice {
            id: s.id.clone(),
            account: s.name.clone(),
            text: text(s, &users.of_account(&s.name, &s.address), others),
        })
        .collect()
}

/// Why, and which automations wait for it. `others` are there to start the ones
/// that listen to any account.
fn text(stopped: &Stopped, users: &[MailUser], others: bool) -> String {
    let reason = match stopped.why {
        Why::Password => "Gmail no longer accepts its app password.".to_string(),
        Why::Gone => "lpm no longer has its app password.".to_string(),
        Why::Locked => "lpm can't read its app password.".to_string(),
        Why::Refused => sentence(&stopped.said),
        Why::Unreachable => "lpm hasn't reached Gmail for an hour or more.".to_string(),
    };
    let waiting: Vec<&MailUser> = users.iter().filter(|u| !u.paused).collect();
    if waiting.is_empty() {
        return reason;
    }
    let labels: Vec<&str> = waiting.iter().map(|u| u.label.as_str()).collect();
    let from = if others && waiting.iter().any(|u| u.any_account) {
        " from its mail"
    } else {
        ""
    };
    let until = match stopped.why {
        Why::Password | Why::Gone | Why::Locked => "you fix it",
        Why::Refused | Why::Unreachable => "it listens again",
    };
    format!(
        "{reason} {} won't start{from} until {until}.",
        named(&labels)
    )
}

fn sentence(said: &str) -> String {
    let mut text: String = said.trim().chars().take(MAX_SAID).collect();
    if text.len() < said.trim().len() {
        text.push('…');
    } else if !text.ends_with(['.', '!', '?']) {
        text.push('.');
    }
    text
}

fn named(labels: &[&str]) -> String {
    match labels {
        [] => String::new(),
        [one] => one.to_string(),
        [one, two] => format!("{one} and {two}"),
        [one, two, three] => format!("{one}, {two} and {three}"),
        [one, two, rest @ ..] => format!("{one}, {two} and {} more", rest.len()),
    }
}

/// A notice as the app shows it, `slug` naming the connected computer it is of.
#[derive(Serialize, Clone, Debug, PartialEq)]
pub(crate) struct Shown {
    id: String,
    title: String,
    text: String,
    slug: Option<String>,
}

#[tauri::command(async)]
pub(crate) fn mail_stopped() -> Vec<Shown> {
    let mut all: Vec<Shown> = own()
        .into_iter()
        .map(|n| Shown {
            title: n.title(""),
            id: n.id,
            text: n.text,
            slug: None,
        })
        .collect();
    all.extend(peers::shown());
    all
}

/// The person closed a notice: this computer's, or the one of `slug`.
#[tauri::command(async)]
pub(crate) fn mail_stopped_close(app: AppHandle, id: String, slug: Option<String>) {
    match slug {
        Some(slug) => peers::close(&app, &slug, &id),
        None => close(&app, &id),
    }
}

/// The same two for a Mac driving this computer, about this one's alone.
pub(crate) fn serve(app: &AppHandle, cmd: &str, args: &Value) -> Result<Value, String> {
    if cmd == peers::CLOSE_CMD {
        close(app, args["id"].as_str().unwrap_or_default());
        return Ok(Value::Null);
    }
    serde_json::to_value(own()).map_err(|e| e.to_string())
}

#[cfg(test)]
#[path = "mail_stopped_tests.rs"]
mod tests;
