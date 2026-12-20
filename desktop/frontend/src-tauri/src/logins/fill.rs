// Typing a saved login into a site's sign-in form, in a browser agents can't
// reach (agentbrowser/signin.rs). lpm types only on the login's own host and
// never over a connection others can read, goes there through an app's "Continue
// with Google" when the login is a provider's, follows a form split over two
// pages and a code asked for after the password, waits while the site waits for
// the person to approve the sign-in, and then gives the sign-in to the project's
// browser: the agent's tabs share it once they reload.
use super::{Code, Login, Secret};
use crate::agentbrowser::{self, Signin, Tab};
use serde_json::{json, Value};
use std::time::{Duration, Instant};
use zeroize::Zeroizing;

const SCRIPT: &str = include_str!("fill.js");
const FORM_WAIT: Duration = Duration::from_secs(20);
const STEP_WAIT: Duration = Duration::from_secs(15);
const ENTER_WAIT: Duration = Duration::from_secs(2);
const POLL: Duration = Duration::from_millis(300);
/// For a page that draws its sign-in form after it loads.
const SETTLE: Duration = Duration::from_secs(2);
const RETYPE_WAIT: Duration = Duration::from_millis(300);
const STEPS: usize = 8;
/// A page that's still mid sign-in for this long, past settling, waits on the
/// person rather than on a slow redirect.
const QUIET_WAIT: Duration = Duration::from_secs(3);
/// For them to approve it: a push prompt lasts a few minutes at most.
const APPROVE_WAIT: Duration = Duration::from_secs(5 * 60);
/// The person's answer when the site asks for a code lpm can't make.
pub enum CodeAnswer {
    Code(Zeroizing<String>),
    SignInMyself,
    Gone,
}

pub enum Failure {
    /// Why lpm couldn't, in words for the card.
    Reason(String),
    SignInMyself,
    Gone,
}

/// What lpm needs from the person while it signs in.
pub trait Person {
    /// A code the site asks for that lpm can't make.
    fn code(&mut self) -> CodeAnswer;
    /// The site waits for them to approve the sign-in: a prompt on their
    /// phone, a security key. Err hands the sign-in to them, or stops it.
    fn approve(&mut self) -> Result<(), Failure>;
    /// Asked while lpm waits on that approval: Err once they've stopped it.
    fn still_waiting(&mut self) -> Result<(), Failure>;
}

fn reason(text: impl Into<String>) -> Failure {
    Failure::Reason(text.into())
}

/// Sign in at `url` with `login`, asking `person` for what lpm can't do itself.
pub fn sign_in(
    project: &str,
    url: &str,
    login: &Login,
    secret: &Secret,
    person: &mut dyn Person,
) -> Result<(), Failure> {
    let signin = agentbrowser::open_signin(project, url).map_err(Failure::Reason)?;
    sign_in_on(signin, login, secret, person)
}

fn sign_in_on(
    mut signin: Signin,
    login: &Login,
    secret: &Secret,
    person: &mut dyn Person,
) -> Result<(), Failure> {
    match run(signin.tab(), login, secret, person) {
        Ok(()) => hand_to_agents(signin).map_err(Failure::Reason),
        Err(why) => {
            signin.discard();
            Err(why)
        }
    }
}

/// Give the sign-in to the project's browser, and see that the site takes it
/// there.
fn hand_to_agents(mut signin: Signin) -> Result<(), String> {
    let ended = probe(signin.tab()).unwrap_or_default();
    let Some(mut there) = signin.finish()? else {
        return Ok(());
    };
    let page = settled(there.as_mut(), FORM_WAIT);
    there.close();
    match page {
        Some(page) if page.signed_out_next_to(&ended) => Err(format!(
            "{} let lpm in, but asked again when lpm moved the sign-in to the agent browser",
            page.host
        )),
        _ => Ok(()),
    }
}

/// The person at the Sites list, who is shown the page for whatever lpm can't
/// do.
struct AtTheTab;

impl Person for AtTheTab {
    fn code(&mut self) -> CodeAnswer {
        CodeAnswer::SignInMyself
    }

    fn approve(&mut self) -> Result<(), Failure> {
        Err(Failure::SignInMyself)
    }

    fn still_waiting(&mut self) -> Result<(), Failure> {
        Ok(())
    }
}

/// For the person, from the Sites list: sign in at `url` with `login`, and
/// when the site wants a code lpm can't make or waits for them to approve the
/// sign-in, show them the page to finish there. Ok(true) once signed in,
/// Ok(false) when it's theirs now.
pub fn sign_in_or_show(
    project: &str,
    url: &str,
    login: &Login,
    secret: &Secret,
) -> Result<bool, String> {
    let mut signin = agentbrowser::open_signin(project, url)?;
    match run(signin.tab(), login, secret, &mut AtTheTab) {
        Ok(()) => hand_to_agents(signin).map(|()| true),
        Err(Failure::SignInMyself) => signin.hand_over().map(|()| false),
        Err(failure) => {
            signin.discard();
            Err(match failure {
                Failure::Reason(why) => why,
                _ => "the sign-in stopped".into(),
            })
        }
    }
}

/// Whether the page in `tab` asks to sign in to `site` once it has settled: a
/// password or code field, a sign-in address, a username field elsewhere, or
/// a "Log in" link or button.
pub fn asks_to_sign_in(tab: &mut dyn Tab, site: &str) -> Option<bool> {
    let page = settled(tab, FORM_WAIT)?;
    Some(
        page.pass
            || page.code
            || page.sign_in_path()
            || (page.user && page.host != site)
            || door::offered(tab),
    )
}

/// The page once it has loaded and drawn what it draws after.
fn settled(tab: &mut dyn Tab, limit: Duration) -> Option<Page> {
    wait_for(tab, limit, |page| page.ready == "complete")?;
    std::thread::sleep(SETTLE);
    probe(tab)
}

pub(super) fn run(
    tab: &mut dyn Tab,
    login: &Login,
    secret: &Secret,
    person: &mut dyn Person,
) -> Result<(), Failure> {
    let provider = provider::of(&login.site);
    let mut page = match first_page(tab, provider, &login.site) {
        Some(First::Form(page)) => page,
        // Another agent, or the person, signed the browser in since it asked.
        Some(First::SignedIn) => return Ok(()),
        None => {
            return Err(reason(match provider {
                Some(p) => format!(
                    "lpm found no sign-in form or {} button on the page",
                    p.button_name()
                ),
                None => "lpm found no sign-in form on the page".into(),
            }))
        }
    };
    let (mut typed_user, mut typed_pass, mut typed_code) = (false, false, false);
    let (mut approved, mut through, mut picked) = (false, false, false);
    for _ in 0..STEPS {
        refused(&page)?;
        if let Some(p) = provider.filter(|_| !through && page.host != login.site) {
            if let Some(next) = p.go_through(tab, &page, &login.site)? {
                (page, through) = (next, true);
                continue;
            }
        }
        let typed = typed_user || typed_pass || typed_code;
        if !page.any_field() && (typed || through) {
            page = settled(tab, STEP_WAIT).unwrap_or(page);
            refused(&page)?;
            if !page.any_field() && through && !typed && !picked && page.host == login.site {
                if let Some(next) = provider::pick_account(tab, &login.username, &page) {
                    (page, picked) = (next, true);
                    continue;
                }
            }
            if !page.any_field() && page.mid_sign_in() {
                page = await_person(tab, person, page)?;
                approved = true;
            }
        }
        if !page.any_field() {
            if let Some(p) = provider.filter(|_| through && !(typed_pass || typed_code || approved))
            {
                if page.host != login.site && p.offered(tab) {
                    return Err(p.stayed(&page.host));
                }
            }
            return if typed_pass || typed_code || approved || through {
                Ok(())
            } else {
                Err(reason(
                    "the sign-in form went away before lpm could type in it",
                ))
            };
        }
        if page.host != login.site {
            return Err(reason(format!(
                "the sign-in form is on {}, not {}, so lpm didn't type there",
                page.host, login.site
            )));
        }
        if page.read_by_others() {
            return Err(reason(format!(
                "{} isn't secure (http://), so lpm didn't type there",
                page.host
            )));
        }
        let before = page.clone();
        if page.pass && !typed_pass {
            if page.user && !login.username.is_empty() && page.filled != login.username {
                type_into(tab, "user", &login.username)?;
            }
            type_into(tab, "pass", &secret.password)?;
            submit(tab, "pass", &before);
            typed_pass = true;
        } else if page.user && !page.pass && !typed_user && !typed_pass {
            type_into(tab, "user", &login.username)?;
            submit(tab, "user", &before);
            typed_user = true;
        } else if page.code && !typed_code {
            let code = match (login.code, &secret.totp) {
                (Code::Key, Some(totp)) => Zeroizing::new(totp.now().map_err(Failure::Reason)?),
                _ => match person.code() {
                    CodeAnswer::Code(code) => code,
                    CodeAnswer::SignInMyself => return Err(Failure::SignInMyself),
                    CodeAnswer::Gone => return Err(Failure::Gone),
                },
            };
            type_into(tab, "code", &code)?;
            submit(tab, "code", &before);
            typed_code = true;
        } else {
            return Err(reason(stuck(&page, typed_code)));
        }
        page = wait_for(tab, STEP_WAIT, |now| now.moved_on_from(&before)).unwrap_or(before);
    }
    Err(reason("the site kept asking for more than lpm can type"))
}

/// The site shows nothing to type but isn't done: it waits for the person to
/// approve the sign-in on their phone or with a security key. Tell them once
/// it's plainly waiting on them, not on a slow redirect, and wait for the page
/// to move on.
fn await_person(
    tab: &mut dyn Tab,
    person: &mut dyn Person,
    mut page: Page,
) -> Result<Page, Failure> {
    let start = Instant::now();
    let mut told = false;
    while !page.any_field() && page.mid_sign_in() {
        refused(&page)?;
        if told {
            person.still_waiting()?;
        } else if start.elapsed() >= QUIET_WAIT {
            person.approve()?;
            told = true;
        }
        if start.elapsed() >= APPROVE_WAIT {
            return Err(reason(format!(
                "{} waited for the sign-in to be approved, and nobody did",
                page.host
            )));
        }
        std::thread::sleep(POLL);
        if let Some(now) = probe(tab) {
            page = now;
        }
    }
    Ok(page)
}

enum First {
    /// A sign-in form, or an app's page with the provider's button.
    Form(Page),
    /// Already signed in: the page settled with nothing to sign in with and
    /// no "Log in" to follow.
    SignedIn,
}

/// The first page lpm can act on: a sign-in form, or for a provider's login an
/// app's page with its button. A page with neither that has settled, such as a
/// site's home page or one it shows signed-out visitors, gets its "Log in"
/// followed once; one with no "Log in" either is signed in already.
fn first_page(tab: &mut dyn Tab, provider: Option<&Provider>, site: &str) -> Option<First> {
    let mut deadline = Instant::now() + FORM_WAIT;
    let (mut ready_at, mut knocked, mut no_door) = (None::<Instant>, false, false);
    loop {
        if let Some(page) = probe(tab) {
            if page.any_field() || page.blocked {
                return Some(First::Form(page));
            }
            let elsewhere = !page.host.is_empty() && page.host != site;
            if elsewhere && provider.is_some_and(|p| p.offered(tab)) {
                if let Some(now) = probe(tab).filter(|now| now.href == page.href) {
                    return Some(First::Form(now));
                }
            }
            if page.ready != "complete" {
                ready_at = None;
            } else {
                let settled = ready_at.get_or_insert_with(Instant::now).elapsed();
                if !knocked && settled >= SETTLE {
                    knocked = true;
                    if door::follow(tab, &page) {
                        ready_at = None;
                        deadline = Instant::now() + FORM_WAIT;
                    } else {
                        no_door = true;
                    }
                } else if no_door
                    && settled >= SETTLE + QUIET_WAIT
                    && page.looks_signed_in()
                    && !door::offered(tab)
                {
                    return Some(First::SignedIn);
                }
            }
        }
        if Instant::now() >= deadline {
            return None;
        }
        std::thread::sleep(POLL);
    }
}

/// Google turns automated browsers away: no use going on.
fn refused(page: &Page) -> Result<(), Failure> {
    if page.blocked {
        return Err(reason(format!(
            "{} turns away automated browsers like the agent browser. Switch the project to My \
             Chrome to sign in with your own Chrome",
            page.host
        )));
    }
    Ok(())
}

fn stuck(page: &Page, typed_code: bool) -> String {
    let mut why = if page.code && typed_code {
        "the site didn't take the code".to_string()
    } else if page.pass {
        "the site didn't take the password; it may have changed".to_string()
    } else {
        "the site didn't move on after lpm typed the username".to_string()
    };
    if page.captcha {
        why.push_str(", and it shows a captcha");
    }
    why
}

fn probe(tab: &mut dyn Tab) -> Option<Page> {
    serde_json::from_value(script(tab, "probe", "").ok()?).ok()
}

fn wait_for(tab: &mut dyn Tab, limit: Duration, done: impl Fn(&Page) -> bool) -> Option<Page> {
    let deadline = Instant::now() + limit;
    let mut last = None;
    loop {
        if let Some(page) = probe(tab) {
            if done(&page) {
                return Some(page);
            }
            last = Some(page);
        }
        if Instant::now() >= deadline {
            return last;
        }
        std::thread::sleep(POLL);
    }
}

fn script(tab: &mut dyn Tab, action: &str, kind: &str) -> Result<Value, String> {
    let function = SCRIPT.trim().trim_end_matches(';');
    let expression = format!("({function})({}, {})", json!(action), json!(kind));
    agentbrowser::evaluate(tab, &expression)
}

fn type_into(tab: &mut dyn Tab, kind: &str, text: &str) -> Result<(), Failure> {
    match type_once(tab, kind, text) {
        // In the person's own Chrome, another extension's frame in the page (a
        // password manager's fill menu) cuts lpm off it for a moment.
        Err(Failure::Reason(why)) if cut_off(&why) => {
            std::thread::sleep(RETYPE_WAIT);
            type_once(tab, kind, text)
        }
        typed => typed,
    }
}

fn cut_off(why: &str) -> bool {
    why.contains("Detached while handling command") || why.contains("Debugger is not attached")
}

/// Focusing the field selects what's in it, so typing again replaces it.
fn type_once(tab: &mut dyn Tab, kind: &str, text: &str) -> Result<(), Failure> {
    let focused = script(tab, "focus", kind).map_err(Failure::Reason)?;
    if focused != Value::Bool(true) {
        return Err(reason("the sign-in form changed while lpm was typing"));
    }
    tab.call("Input.insertText", json!({ "text": text }))
        .map(|_| ())
        .map_err(Failure::Reason)
}

/// Enter, as a person would; the form's button when Enter does nothing.
fn submit(tab: &mut dyn Tab, kind: &str, before: &Page) {
    for (kind_of_event, text) in [("keyDown", Some("\r")), ("keyUp", None)] {
        let mut event = json!({
            "type": kind_of_event, "key": "Enter", "code": "Enter",
            "windowsVirtualKeyCode": 13, "nativeVirtualKeyCode": 13,
        });
        if let Some(text) = text {
            event["text"] = json!(text);
        }
        let _ = tab.call("Input.dispatchKeyEvent", event);
    }
    if wait_for(tab, ENTER_WAIT, |now| now.moved_on_from(before))
        .is_some_and(|now| !now.moved_on_from(before))
    {
        let _ = script(tab, "click", kind);
    }
}

#[path = "fill_door.rs"]
mod door;
#[path = "fill_page.rs"]
mod page;
#[path = "fill_provider.rs"]
mod provider;
use page::Page;
use provider::Provider;

#[cfg(test)]
#[path = "fill_apart_tests.rs"]
mod apart_tests;
#[cfg(test)]
#[path = "fill_tests.rs"]
mod tests;
#[cfg(test)]
#[path = "fill_typed_tests.rs"]
mod typed_tests;
