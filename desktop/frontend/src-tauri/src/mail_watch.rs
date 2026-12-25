// Listening to the mail accounts automations react to (jobs/event_mail.rs).
// While an automation here wants an account, lpm holds one connection to its
// inbox and waits with IMAP IDLE: Gmail says the moment mail comes, and next to
// nothing is sent while none does. The first look only takes stock, so mail
// already there never starts a run, but mail that comes while the connection
// is down (the computer asleep) is still seen once it's back. Gmail ends a
// wait after about half an hour, so it is renewed every few minutes.
use crate::jobs::event_mail::{self, MailNews, MailWanted};
use crate::jobs::event_runs;
use crate::mail_accounts::{self, Account};
use crate::mail_imap::{self, Imap, Tls, WAIT};
use crate::mail_message;
use crate::mail_stopped::{self, Failing, Why};
use crate::rt::AppHandle;
use std::collections::{BTreeMap, HashMap, HashSet};
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::mpsc::{self, Sender};
use std::sync::{Arc, Mutex, OnceLock};
use std::time::{Duration, Instant, SystemTime};

const TICK: Duration = Duration::from_secs(10);
const RENEW: Duration = Duration::from_secs(9 * 60);
/// Longer than this between two looks at the clock, and the computer slept.
const SLEPT: Duration = Duration::from_secs(90);
/// Gmail's search can miss a message that just came, so one no search found
/// is asked about again this many times, a wait or so apart.
const RECHECKS: u8 = 2;
const MAX_RECHECKS: usize = 200;
/// Longer than any real Message-ID; the sender chose it, and it goes in a link.
const MAX_MESSAGE_ID: usize = 250;
const REFUSED_PAUSE: Duration = Duration::from_secs(15 * 60);
const MAX_PAUSE: Duration = Duration::from_secs(10 * 60);

#[derive(Clone)]
enum State {
    Connecting,
    Listening,
    Problem(Trouble),
}

/// Why an account can't be listened to.
#[derive(Clone, Debug, PartialEq)]
pub(crate) struct Trouble {
    pub(crate) text: String,
    pub(crate) why: Why,
}

/// Each listened-to account's state, with the listener it is from.
fn states() -> &'static Mutex<HashMap<String, (u64, State)>> {
    static STATES: OnceLock<Mutex<HashMap<String, (u64, State)>>> = OnceLock::new();
    STATES.get_or_init(Default::default)
}

/// "off" while no automation here wants the account.
pub(crate) fn state(id: &str) -> (&'static str, Option<Trouble>) {
    match states().lock().unwrap().get(id).map(|(_, s)| s.clone()) {
        None => ("off", None),
        Some(State::Connecting) => ("connecting", None),
        Some(State::Listening) => ("listening", None),
        Some(State::Problem(trouble)) => ("problem", Some(trouble)),
    }
}

fn set(id: &str, generation: u64, state: State) {
    if let Some(entry) = states().lock().unwrap().get_mut(id) {
        if entry.0 == generation {
            entry.1 = state;
        }
    }
}

fn nudger() -> &'static Mutex<Option<Sender<()>>> {
    static NUDGER: OnceLock<Mutex<Option<Sender<()>>>> = OnceLock::new();
    NUDGER.get_or_init(Default::default)
}

/// Looks again now, after an account was added or removed.
pub(crate) fn nudge() {
    if let Some(tx) = nudger().lock().unwrap().as_ref() {
        let _ = tx.send(());
    }
}

/// Signs in again now with the account's new app password. What the old one
/// failed with stops counting at once, rather than when the listener restarts.
pub(crate) fn signed_in_again(id: &str) {
    if let Some(entry) = states().lock().unwrap().get_mut(id) {
        entry.1 = State::Connecting;
    }
    nudge();
}

struct Listener {
    /// The address and password it signed in with.
    stamp: String,
    searches: Arc<Mutex<Vec<String>>>,
    stop: Arc<AtomicBool>,
}

pub fn start(app: AppHandle) {
    let (tx, rx) = mpsc::channel();
    *nudger().lock().unwrap() = Some(tx);
    let _ = std::thread::Builder::new()
        .name("mail-watch".into())
        .spawn(move || {
            let mut listeners = HashMap::new();
            loop {
                let _ = rx.recv_timeout(TICK);
                keep_up(&app, &mut listeners, &event_runs::mail_wanted());
            }
        });
}

fn keep_up(app: &AppHandle, listeners: &mut HashMap<String, Listener>, wanted: &MailWanted) {
    static GENERATION: AtomicU64 = AtomicU64::new(0);
    let accounts = if wanted.is_empty() {
        Vec::new()
    } else {
        mail_accounts::load()
    };
    let mut live = HashSet::new();
    for account in accounts {
        let searches = wanted.searches_for(&account.name, &account.address);
        if searches.is_empty() {
            continue;
        }
        live.insert(account.id.clone());
        let stamp = format!("{}:{}:{}", account.name, account.address, account.saved_at);
        if let Some(l) = listeners.get(&account.id).filter(|l| l.stamp == stamp) {
            *l.searches.lock().unwrap() = searches;
            continue;
        }
        let replaced = listeners.remove(&account.id);
        if let Some(old) = &replaced {
            old.stop.store(true, Ordering::Relaxed);
        }
        let generation = GENERATION.fetch_add(1, Ordering::Relaxed) + 1;
        states()
            .lock()
            .unwrap()
            .insert(account.id.clone(), (generation, State::Connecting));
        if replaced.is_some() {
            mail_stopped::over(app, &account.id);
        }
        let listener = Listener {
            stamp,
            searches: Arc::new(Mutex::new(searches)),
            stop: Arc::new(AtomicBool::new(false)),
        };
        let session = Session {
            app: app.clone(),
            account: account.clone(),
            generation,
            searches: listener.searches.clone(),
            stop: listener.stop.clone(),
            seen: None,
            rechecks: Vec::new(),
        };
        let _ = std::thread::Builder::new()
            .name("mail-listen".into())
            .spawn(move || session.run());
        listeners.insert(account.id, listener);
    }
    listeners.retain(|id, l| {
        let keep = live.contains(id);
        if !keep {
            l.stop.store(true, Ordering::Relaxed);
            states().lock().unwrap().remove(id);
            mail_stopped::over(app, id);
        }
        keep
    });
}

#[derive(Clone, Copy)]
struct Seen {
    validity: u32,
    last: u32,
}

struct Recheck {
    uid: u32,
    search: String,
    left: u8,
    due: SystemTime,
}

enum Ended {
    Slept,
    Failed(Trouble, Duration),
}

impl From<mail_imap::Error> for Ended {
    fn from(e: mail_imap::Error) -> Self {
        use mail_imap::Error::{Broken, Refused, Said, WrongPassword};
        let pause = match e {
            WrongPassword | Refused(_) => REFUSED_PAUSE,
            _ => Duration::ZERO,
        };
        let trouble = Trouble {
            text: e.text(),
            why: match e {
                WrongPassword => Why::Password,
                Refused(_) | Said(_) => Why::Refused,
                Broken(_) => Why::Unreachable,
            },
        };
        Ended::Failed(trouble, pause)
    }
}

struct Session {
    app: AppHandle,
    account: Account,
    generation: u64,
    searches: Arc<Mutex<Vec<String>>>,
    stop: Arc<AtomicBool>,
    seen: Option<Seen>,
    rechecks: Vec<Recheck>,
}

impl Session {
    fn stopped(&self) -> bool {
        self.stop.load(Ordering::Relaxed)
    }

    fn run(mut self) {
        let mut failures: u32 = 0;
        let mut failing = Failing::default();
        while !self.stopped() {
            set(&self.account.id, self.generation, State::Connecting);
            match self.listen(&mut failures) {
                Ok(()) | Err(Ended::Slept) => {}
                Err(Ended::Failed(trouble, pause)) => {
                    failures += 1;
                    if failures == 1 {
                        failing = Failing::default();
                    }
                    set(
                        &self.account.id,
                        self.generation,
                        State::Problem(trouble.clone()),
                    );
                    let online = crate::netif::lan_ip().is_some();
                    if !self.stopped() && failing.lasted(trouble.why, online) {
                        mail_stopped::note(&self.app, &self.account, &trouble);
                    }
                    let backoff = Duration::from_secs(30 << (failures - 1).min(5)).min(MAX_PAUSE);
                    let (awake, slept) = self.pause(pause.max(backoff));
                    failing.waited(awake, slept);
                }
            }
        }
    }

    /// How long the computer was awake for, since it slept if it did.
    fn pause(&self, wait: Duration) -> (Duration, bool) {
        const STEP: Duration = Duration::from_secs(1);
        let until = Instant::now() + wait;
        let (mut awake, mut slept) = (Duration::ZERO, false);
        let mut clock = SystemTime::now();
        while !self.stopped() && Instant::now() < until {
            std::thread::sleep(STEP);
            let now = SystemTime::now();
            if now.duration_since(clock).unwrap_or_default() > SLEPT {
                (awake, slept) = (Duration::ZERO, true);
            }
            clock = now;
            awake += STEP;
        }
        (awake, slept)
    }

    /// Ok once asked to stop.
    fn listen(&mut self, failures: &mut u32) -> Result<(), Ended> {
        let password = self
            .account
            .password()
            .map_err(|trouble| Ended::Failed(trouble, REFUSED_PAUSE))?;
        let mut imap = mail_imap::connect(&self.account.address, &password)?;
        let inbox = imap.examine_inbox()?;
        let last = match self.seen {
            Some(seen) if seen.validity == inbox.validity => seen.last,
            _ => inbox.last,
        };
        self.seen = Some(Seen {
            validity: inbox.validity,
            last,
        });
        *failures = 0;
        set(&self.account.id, self.generation, State::Listening);
        if !self.stopped() {
            mail_stopped::over(&self.app, &self.account.id);
        }
        self.look(&mut imap)?;
        loop {
            imap.idle()?;
            let began = Instant::now();
            let mut clock = SystemTime::now();
            loop {
                if self.stopped() {
                    imap.logout();
                    return Ok(());
                }
                if imap.news()? == Some(true) {
                    break;
                }
                let now = SystemTime::now();
                if now.duration_since(clock).unwrap_or_default() > SLEPT {
                    return Err(Ended::Slept);
                }
                clock = now;
                if began.elapsed() >= RENEW || self.rechecks.iter().any(|r| r.due <= now) {
                    break;
                }
            }
            imap.done()?;
            self.look(&mut imap)?;
        }
    }

    /// Offers the mail that came since the last look, and what Gmail's search
    /// may have missed before, to the automations whose search it matches.
    fn look(&mut self, imap: &mut Imap<Tls>) -> Result<(), mail_imap::Error> {
        let Some(mut seen) = self.seen else {
            return Ok(());
        };
        let fresh = imap.after(seen.last)?;
        let searches = self.searches.lock().unwrap().clone();
        let now = SystemTime::now();
        let mut found: BTreeMap<u32, Vec<String>> = BTreeMap::new();
        for search in &searches {
            let hits = if search.is_empty() {
                fresh.clone()
            } else {
                imap.matching(&fresh, search)?
            };
            for &uid in &fresh {
                if hits.contains(&uid) {
                    found.entry(uid).or_default().push(search.clone());
                } else {
                    self.recheck_later(uid, search, RECHECKS, now);
                }
            }
        }
        let (due, later): (Vec<Recheck>, Vec<Recheck>) = std::mem::take(&mut self.rechecks)
            .into_iter()
            .filter(|r| searches.contains(&r.search))
            .partition(|r| r.due <= now);
        self.rechecks = later;
        let mut by_search: BTreeMap<String, Vec<Recheck>> = BTreeMap::new();
        for r in due {
            by_search.entry(r.search.clone()).or_default().push(r);
        }
        for (search, rechecks) in by_search {
            let uids: Vec<u32> = rechecks.iter().map(|r| r.uid).collect();
            let hits = imap.matching(&uids, &search)?;
            for r in rechecks {
                if hits.contains(&r.uid) {
                    found.entry(r.uid).or_default().push(search.clone());
                } else if r.left > 1 {
                    self.recheck_later(r.uid, &search, r.left - 1, now);
                }
            }
        }
        for (uid, searches) in found {
            self.offer(imap, uid, searches)?;
        }
        if let Some(&newest) = fresh.last() {
            seen.last = newest;
            self.seen = Some(seen);
        }
        Ok(())
    }

    fn recheck_later(&mut self, uid: u32, search: &str, left: u8, now: SystemTime) {
        if search.is_empty()
            || self
                .rechecks
                .iter()
                .any(|r| r.uid == uid && r.search == search)
        {
            return;
        }
        if self.rechecks.len() >= MAX_RECHECKS {
            self.rechecks.remove(0);
        }
        self.rechecks.push(Recheck {
            uid,
            search: search.to_string(),
            left,
            due: now + WAIT,
        });
    }

    fn offer(
        &self,
        imap: &mut Imap<Tls>,
        uid: u32,
        searches: Vec<String>,
    ) -> Result<(), mail_imap::Error> {
        let Some(raw) = imap.fetch(uid)? else {
            return Ok(());
        };
        let message = mail_message::read(&raw);
        let (id, url) = if message.id.is_empty() || message.id.len() > MAX_MESSAGE_ID {
            let validity = self.seen.map(|s| s.validity).unwrap_or(0);
            (format!("uid:{validity}:{uid}"), String::new())
        } else {
            (message.id.clone(), self.account.link(&message.id))
        };
        event_mail::mail_received(
            &self.app,
            MailNews {
                account: self.account.name.clone(),
                address: self.account.address.clone(),
                searches,
                id,
                from: message.from,
                subject: message.subject,
                date: message.date,
                body: message.text,
                url,
            },
        );
        Ok(())
    }
}

#[cfg(test)]
#[path = "mail_watch_tests.rs"]
mod tests;
