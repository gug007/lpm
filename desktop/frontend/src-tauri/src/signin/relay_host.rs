// A paired server's `lpm signin`. Nobody is at a server to answer, and it keeps
// no saved logins, so it hands the request to the Macs that drive it
// (signin/relay.rs). The Mac that answers sends one login over the peer link;
// lpm types it into the project's agent browser here and forgets it, and asks
// that Mac for a code when the site wants one, so an authenticator key never
// leaves the Mac. When the site then waits for the person to approve the
// sign-in, the Mac's card says so and lpm here waits for the page to move on.
use super::approval::Request;
use super::progress;
use crate::logins::fill::{self, Stop};
use crate::logins::{self, Code, Login, Rule, Secret};
use crate::rt::AppHandle;
use serde_json::{json, Value};
use std::collections::HashMap;
use std::io::Write;
use std::sync::mpsc::{sync_channel, RecvTimeoutError, SyncSender};
use std::sync::{Mutex, MutexGuard, OnceLock};
use std::time::{Duration, Instant};
use tauri::Emitter;
use zeroize::Zeroizing;

/// Forwarded to every paired Mac: `kind` "ask" (a new request), "code" (the
/// site wants a code), "approve" (the site waits for the person to approve the
/// sign-in), "commit" (the agent is about to be signed in: has nobody cancelled
/// it?), "filled" (the fill ended) or "done" (the request ended).
pub(crate) const RELAY_EVENT: &str = "signin-relay";
pub(crate) const FILL_CMD: &str = "signin_relay_fill";
pub(crate) const CODE_CMD: &str = "signin_relay_code";
pub(crate) const COMMIT_CMD: &str = "signin_relay_commit";
pub(crate) const END_CMD: &str = "signin_relay_end";
/// How it ended when the person never lets the project's agents sign in there.
pub(super) const NEVER: &str = "never";

/// Past each wait a Mac has of its own (an answer, a code, an approval), so the
/// Mac ends the request and the agent hears why.
const STEP_WAIT: Duration = Duration::from_secs(6 * 60);
const CODE_WAIT: Duration = Duration::from_secs(6 * 60);
/// For the Mac to say whether it was cancelled there.
const COMMIT_WAIT: Duration = Duration::from_secs(30);
/// How long the request outlives the last Mac that could answer it.
const NO_MAC_WAIT: Duration = Duration::from_secs(30);
const TICK: Duration = Duration::from_secs(5);

enum Step {
    Filling,
    Code,
    Approving,
    Ended(&'static str),
}

struct Relay {
    project: String,
    url: String,
    steps: SyncSender<Step>,
    /// The Mac answering it: only that one may fill or end it.
    by: Option<String>,
    code: Option<SyncSender<Option<Zeroizing<String>>>>,
    /// The Mac makes the codes from a key it keeps: nobody has to type one.
    keyed: bool,
    /// The Mac offers Cancel while lpm types, so it's asked before the end.
    commits: bool,
    commit: Option<SyncSender<()>>,
    /// Ends lpm's typing here once the request has ended.
    stop: Stop,
}

fn relays() -> MutexGuard<'static, HashMap<String, Relay>> {
    static RELAYS: OnceLock<Mutex<HashMap<String, Relay>>> = OnceLock::new();
    RELAYS
        .get_or_init(Default::default)
        .lock()
        .unwrap_or_else(|e| e.into_inner())
}

/// Ask the paired Macs, and wait for how it ended: "signed_in", "denied",
/// [`NEVER`] or "timeout". `owner` is the project family the Mac keeps the logins under.
pub(super) fn ask_macs(
    app: &AppHandle,
    req: &Request,
    owner: &str,
    w: &mut impl Write,
) -> &'static str {
    let (steps, rx) = sync_channel(8);
    relays().insert(
        req.id.clone(),
        Relay {
            project: req.project.clone(),
            url: req.url.clone(),
            steps,
            by: None,
            code: None,
            keyed: false,
            commits: false,
            commit: None,
            stop: Stop::default(),
        },
    );
    let ask = json!({
        "kind": "ask",
        "id": req.id,
        "agent": req.agent,
        "project": req.project,
        "owner": owner,
        "site": req.site,
        "url": req.url,
        "reason": req.reason,
        "browser": req.browser,
        "commits": true,
    });
    let _ = app.emit(RELAY_EVENT, ask);
    progress(w, "waiting_mac");
    let mut last_step = Instant::now();
    let mut last_mac = Instant::now();
    let mut answered = false;
    let word = loop {
        match rx.recv_timeout(TICK) {
            Ok(Step::Ended(word)) => break word,
            Ok(step) => {
                answered = true;
                progress(
                    w,
                    match step {
                        Step::Code => "code",
                        Step::Approving => "approving",
                        _ => "filling",
                    },
                );
                last_step = Instant::now();
            }
            Err(RecvTimeoutError::Disconnected) => break "timeout",
            Err(RecvTimeoutError::Timeout) => {}
        }
        if crate::peer::paired_connected(app) {
            last_mac = Instant::now();
        }
        if last_mac.elapsed() > NO_MAC_WAIT || last_step.elapsed() > STEP_WAIT {
            break "timeout";
        }
        // The agent stopped waiting before anyone answered: the Macs' cards go.
        if !answered && !crate::agentexec::still_there(w) {
            break "timeout";
        }
    };
    if let Some(ended) = relays().remove(&req.id) {
        ended.stop.stop();
    }
    let _ = app.emit(RELAY_EVENT, json!({ "kind": "done", "id": req.id }));
    if word == "signed_in" {
        logins::sites::note(&req.project, &req.site, &req.url, true);
    }
    word
}

/// The commands a paired Mac sends while it answers a request. `device` is the
/// paired Mac asking.
pub(crate) fn serve(
    app: &AppHandle,
    device: &str,
    cmd: &str,
    args: &Value,
) -> Result<Value, String> {
    let id = args["id"].as_str().unwrap_or_default();
    let mut relays = relays();
    let relay = relays.get_mut(id).ok_or("that request is gone")?;
    if relay.by.as_deref().is_some_and(|by| by != device) {
        return Err("another Mac is answering it".into());
    }
    relay.by = Some(device.to_string());
    match cmd {
        FILL_CMD => {
            let login = Login {
                id: String::new(),
                site: text(args, "site"),
                asks: Vec::new(),
                username: text(args, "username"),
                rule: Rule::Ask,
                code: Code::Ask,
                owner: String::new(),
                with: Vec::new(),
                saved: 0,
                item: String::new(),
            };
            let secret = Secret {
                password: text(args, "password"),
                totp: None,
                item: None,
            };
            relay.keyed = args["keyed"] == true;
            relay.commits = args["commits"] == true;
            let _ = relay.steps.try_send(Step::Filling);
            let (project, url) = (relay.project.clone(), relay.url.clone());
            let (app, id, stop) = (app.clone(), id.to_string(), relay.stop.clone());
            let another = args["another"] == true;
            std::thread::spawn(move || {
                let mut mac = TheMac {
                    app: app.clone(),
                    id: id.clone(),
                    another,
                };
                let filled = match fill::sign_in(&project, &url, &login, &secret, &mut mac, &stop) {
                    Ok(()) => json!({ "kind": "filled", "id": id, "ok": true }),
                    Err(failure) => {
                        let wrong = match &failure {
                            fill::Failure::WrongPassword(site) => Some(site.clone()),
                            _ => None,
                        };
                        match failure.why() {
                            Some(why) => json!({
                                "kind": "filled", "id": id, "ok": false, "reason": why,
                                "wrongPassword": wrong,
                            }),
                            None => {
                                json!({ "kind": "filled", "id": id, "ok": false, "gone": true })
                            }
                        }
                    }
                };
                let _ = app.emit(RELAY_EVENT, filled);
            });
        }
        CODE_CMD => {
            let code = args["code"]
                .as_str()
                .map(|c| Zeroizing::new(c.trim().to_string()));
            if let Some(waiting) = relay.code.take() {
                let _ = waiting.try_send(code);
            }
        }
        COMMIT_CMD => {
            let waiting = relay.commit.take().ok_or("lpm there stopped waiting")?;
            let _ = waiting.try_send(());
        }
        _ => {
            let word = match args["result"].as_str() {
                Some("signed_in") => "signed_in",
                Some("timeout") => "timeout",
                _ if args["never"] == true => NEVER,
                _ => "denied",
            };
            if word != "signed_in" {
                relay.stop.stop();
            }
            let _ = relay.steps.try_send(Step::Ended(word));
        }
    }
    Ok(json!({ "ok": true }))
}

fn text(args: &Value, key: &str) -> String {
    args[key].as_str().unwrap_or_default().to_string()
}

/// The person, through the Mac answering the request.
struct TheMac {
    app: AppHandle,
    id: String,
    another: bool,
}

impl fill::Person for TheMac {
    fn code(&mut self, _site: &str, refused: usize) -> fill::CodeAnswer {
        ask_code(&self.app, &self.id, refused)
    }

    fn approve(&mut self) -> Result<(), fill::Failure> {
        match relays().get(&self.id) {
            Some(relay) => {
                let _ = relay.steps.try_send(Step::Approving);
            }
            None => return Err(fill::Failure::Gone),
        }
        let _ = self
            .app
            .emit(RELAY_EVENT, json!({ "kind": "approve", "id": self.id }));
        Ok(())
    }

    /// The Mac ends the request when the person cancels it there.
    fn still_waiting(&mut self) -> Result<(), fill::Failure> {
        if relays().contains_key(&self.id) {
            Ok(())
        } else {
            Err(fill::Failure::Gone)
        }
    }

    fn another_account(&self) -> bool {
        self.another
    }

    /// Cancel is answered on the Mac, so whether it was pressed is the Mac's to
    /// say.
    fn commit(&mut self) -> Result<(), fill::Failure> {
        let (tx, rx) = sync_channel(1);
        {
            let mut relays = relays();
            let relay = relays.get_mut(&self.id).ok_or(fill::Failure::Gone)?;
            if !relay.commits {
                return Ok(());
            }
            relay.commit = Some(tx);
        }
        let _ = self
            .app
            .emit(RELAY_EVENT, json!({ "kind": "commit", "id": self.id }));
        match rx.recv_timeout(COMMIT_WAIT) {
            Ok(()) => Ok(()),
            Err(RecvTimeoutError::Disconnected) => Err(fill::Failure::Gone),
            Err(RecvTimeoutError::Timeout) => Err(fill::Failure::Reason(
                "the Mac answering it went away".into(),
            )),
        }
    }
}

/// The site wants a code: the Mac makes it from its key or asks the person.
fn ask_code(app: &AppHandle, id: &str, refused: usize) -> fill::CodeAnswer {
    let (tx, rx) = sync_channel(1);
    {
        let mut relays = relays();
        let Some(relay) = relays.get_mut(id) else {
            return fill::CodeAnswer::Gone;
        };
        if relay.keyed && refused > 0 {
            return fill::CodeAnswer::NoOther;
        }
        relay.code = Some(tx);
        if !relay.keyed {
            let _ = relay.steps.try_send(Step::Code);
        }
    }
    let _ = app.emit(
        RELAY_EVENT,
        json!({ "kind": "code", "id": id, "refused": refused }),
    );
    match rx.recv_timeout(CODE_WAIT) {
        Ok(Some(code)) if !code.is_empty() => {
            if let Some(relay) = relays().get(id).filter(|r| !r.keyed) {
                let _ = relay.steps.try_send(Step::Filling);
            }
            fill::CodeAnswer::Code(code)
        }
        _ => fill::CodeAnswer::Gone,
    }
}
