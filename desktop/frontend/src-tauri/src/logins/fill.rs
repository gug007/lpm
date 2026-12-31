// Typing a saved login into a site's sign-in form, in a browser agents can't
// reach (agentbrowser/signin.rs). lpm types only on the login's own host and
// never over a connection others can read, goes there through an app's "Continue
// with Google" when the login is a provider's, follows a form split over two
// pages and a code asked for after the password, waits while the site waits for
// the person to approve the sign-in, and then gives the sign-in to the project's
// browser: the agent's tabs share it once they reload.
use super::{another, Login, Secret};
use crate::agentbrowser::{self, Signin, Tab};
use serde_json::{json, Value};
use std::time::{Duration, Instant};

const SCRIPT: &str = include_str!("fill.js");
const FORM_WAIT: Duration = Duration::from_secs(20);
const STEP_WAIT: Duration = Duration::from_secs(15);
const ENTER_WAIT: Duration = Duration::from_secs(2);
const POLL: Duration = Duration::from_millis(300);
/// For a page that draws its sign-in form after it loads.
const SETTLE: Duration = Duration::from_secs(2);
/// Room for every step of a sign-in, and a code typed three times.
const STEPS: usize = 12;
/// A page that's still mid sign-in for this long, past settling, waits on the
/// person rather than on a slow redirect.
const QUIET_WAIT: Duration = Duration::from_secs(3);
/// For them to approve it: a push prompt lasts a few minutes at most.
const APPROVE_WAIT: Duration = Duration::from_secs(5 * 60);

fn reason(text: impl Into<String>) -> Failure {
    Failure::Reason(text.into())
}

/// Sign in at `url` with `login`, asking `person` for what lpm can't do itself.
/// `stop` ends it from another thread, up to the person's `commit`.
pub fn sign_in(
    project: &str,
    url: &str,
    login: &Login,
    secret: &Secret,
    person: &mut dyn Person,
    stop: &Stop,
) -> Result<(), Failure> {
    let signin = agentbrowser::open_signin(project, url).map_err(Failure::Reason)?;
    sign_in_on(signin, login, secret, person, stop)
}

fn sign_in_on(
    mut signin: Signin,
    login: &Login,
    secret: &Secret,
    person: &mut dyn Person,
    stop: &Stop,
) -> Result<(), Failure> {
    let closes = signin.closer().map(|close| stop.closes(close));
    let mut tab = Stoppable {
        tab: signin.tab(),
        stop,
    };
    let result = run(&mut tab, login, secret, person).and_then(|()| person.commit());
    let another = person.another_account();
    drop(closes);
    match result {
        Ok(()) => hand_to_agents(signin, another).map_err(Failure::Reason),
        Err(why) => {
            signin.discard();
            Err(if stop.stopped() { Failure::Gone } else { why })
        }
    }
}

/// Give the sign-in to the project's browser, and see that the site takes it
/// there. Nothing the site kept there for `another` account stays.
fn hand_to_agents(mut signin: Signin, another: bool) -> Result<(), String> {
    let ended = probe(signin.tab()).unwrap_or_default();
    let Some(mut there) = signin.finish(another)? else {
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
    fn code(&mut self, _site: &str, _refused: usize) -> CodeAnswer {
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
        Ok(()) => hand_to_agents(signin, false).map(|()| true),
        Err(Failure::SignInMyself) => signin.hand_over().map(|()| false),
        Err(failure) => {
            signin.discard();
            Err(failure
                .why()
                .unwrap_or_else(|| "the sign-in stopped".into()))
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
    let until = Instant::now() + SETTLE;
    while Instant::now() < until && !tab.stopped() {
        std::thread::sleep(POLL.min(until.saturating_duration_since(Instant::now())));
    }
    probe(tab)
}

pub(super) fn run(
    tab: &mut dyn Tab,
    login: &Login,
    secret: &Secret,
    person: &mut dyn Person,
) -> Result<(), Failure> {
    let provider = provider::of(&login.site);
    let mut first = first_page(tab, provider, &login.site);
    if let Some(First::SignedIn(page)) = &first {
        if !person.another_account() {
            // Another agent, or the person, signed the browser in since it asked.
            return Ok(());
        }
        another::start_over(tab, [&page.host, &login.site])?;
        first = first_page(tab, provider, &login.site);
    }
    let mut page = match first {
        Some(First::Form(page)) => page,
        Some(First::SignedIn(_)) | None => {
            return Err(reason(match provider {
                Some(p) => format!(
                    "lpm found no sign-in form or {} button on the page",
                    p.button_name()
                ),
                None => "lpm found no sign-in form on the page".into(),
            }))
        }
    };
    let (mut typed_user, mut typed_pass, mut codes) = (false, false, Codes::default());
    let (mut approved, mut through, mut picked) = (false, false, false);
    for _ in 0..STEPS {
        if tab.stopped() {
            return Err(Failure::Gone);
        }
        refused(&page)?;
        if let Some(p) = provider.filter(|_| !through && page.host != login.site) {
            if let Some(next) = p.go_through(tab, person, &page, &login.site)? {
                (page, through) = (next, true);
                continue;
            }
        }
        let typed = typed_user || typed_pass || codes.typed();
        if !page.any_field() && (typed || through) {
            page = settled(tab, STEP_WAIT).unwrap_or(page);
            refused(&page)?;
            if !page.any_field() && through && !typed && !picked && page.host == login.site {
                if let Some(next) = provider::pick_account(tab, person, &login.username, &page)? {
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
            if let Some(p) =
                provider.filter(|_| through && !(typed_pass || codes.typed() || approved))
            {
                if page.host != login.site && p.offered(tab) {
                    return Err(p.stayed(&page.host));
                }
            }
            return if typed_pass || codes.typed() || approved || through {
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
            if tab.lets_agents_in() {
                person.commit()?;
            }
            type_into(tab, "pass", &secret.password)?;
            submit(tab, "pass", &before);
            typed_pass = true;
        } else if page.user && !page.pass && !typed_user && !typed_pass {
            type_into(tab, "user", &login.username)?;
            submit(tab, "user", &before);
            typed_user = true;
        } else if page.code {
            page = codes.enter(tab, login, secret, person, &page)?;
            continue;
        } else if codes.typed() && (page.pass || page.sign_in_path()) {
            return Err(reason(code::started_over(&page)));
        } else {
            return Err(stuck(&page));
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
        if tab.stopped() {
            return Err(Failure::Gone);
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
    SignedIn(Page),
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
                    return Some(First::SignedIn(page));
                }
            }
        }
        if Instant::now() >= deadline || tab.stopped() {
            return None;
        }
        std::thread::sleep(POLL);
    }
}

/// Google turns automated browsers away: no use going on.
fn refused(page: &Page) -> Result<(), Failure> {
    if page.blocked {
        return Err(Failure::TurnedAway(page.host.clone()));
    }
    Ok(())
}

fn stuck(page: &Page) -> Failure {
    match (page.pass, page.captcha) {
        (true, false) => Failure::WrongPassword(page.host.clone()),
        (true, true) => {
            reason("the site didn't take the password; it may have changed, and it shows a captcha")
        }
        (false, false) => reason("the site didn't move on after lpm typed the username"),
        (false, true) => {
            reason("the site didn't move on after lpm typed the username, and it shows a captcha")
        }
    }
}

fn probe(tab: &mut dyn Tab) -> Option<Page> {
    serde_json::from_value(script(tab, "probe", "").ok()?).ok()
}

fn wait_for(
    tab: &mut dyn Tab,
    limit: Duration,
    mut done: impl FnMut(&Page) -> bool,
) -> Option<Page> {
    let deadline = Instant::now() + limit;
    let mut last = None;
    loop {
        if let Some(page) = probe(tab) {
            if done(&page) {
                return Some(page);
            }
            last = Some(page);
        }
        if Instant::now() >= deadline || tab.stopped() {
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

#[path = "fill_code.rs"]
mod code;
#[path = "fill_door.rs"]
mod door;
#[path = "fill_page.rs"]
mod page;
#[path = "fill_person.rs"]
mod person;
#[path = "fill_provider.rs"]
mod provider;
#[path = "fill_stop.rs"]
mod stop;
#[path = "fill_typing.rs"]
mod typing;
use code::Codes;
use page::Page;
pub use person::{CodeAnswer, Failure, Person};
use provider::Provider;
pub use stop::Stop;
use stop::Stoppable;
use typing::{press_enter, submit, type_into};

#[cfg(test)]
#[path = "fill_apart_tests.rs"]
mod apart_tests;
#[cfg(test)]
#[path = "fill_tests.rs"]
mod tests;
#[cfg(test)]
#[path = "fill_typed_tests.rs"]
mod typed_tests;
