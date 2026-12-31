// Signing in to a small local site in a real headless Chrome. Run with
// `cargo test --lib logins::fill -- --ignored`; LPM_TEST_CHROME names the
// browser binary when it isn't in a usual place.
use super::*;
use crate::logins::totp::Totp;
use crate::logins::{Code, Rule};
use std::io::{BufRead, BufReader, Read, Write};
use std::net::{TcpListener, TcpStream};
use std::path::PathBuf;
use std::process::{Child, Command, Stdio};
use std::sync::atomic::{AtomicBool, AtomicUsize, Ordering};
use std::sync::Arc;
use zeroize::Zeroizing;

const SECRET: &str = "JBSWY3DPEHPK3PXP";

pub(super) fn totp() -> Totp {
    Totp::parse(SECRET).unwrap()
}

pub(super) fn page(body: &str) -> String {
    format!("<!doctype html><html><head><meta charset=\"utf-8\"></head><body>{body}</body></html>")
}

/// The push sign-in's wait page asks the site every moment whether the person
/// approved it, as Google's and GitHub's do.
const PUSH_WAIT: &str = r#"<h1>Check your phone</h1><p>We sent a notification to your phone. Tap Yes to sign in.</p><script>setInterval(async () => { if ((await (await fetch("/push/state")).text()) === "yes") location = "/home"; }, 300);</script>"#;

/// The test site: an app on 127.0.0.1 and, on localhost, the "Acme" provider
/// it signs in through.
#[derive(Default)]
struct Site {
    port: u16,
    /// The person approved the push sign-in.
    approved: AtomicBool,
    /// Sign-in forms sent to /session.
    tries: AtomicUsize,
}

fn route(method: &str, path: &str, form: &str, site: &Site) -> (u16, String, String) {
    let (approved, port) = (&site.approved, site.port);
    if (method, path) == ("POST", "/session") {
        site.tries.fetch_add(1, Ordering::SeqCst);
    }
    let field = |name: &str| {
        form.split('&')
            .find_map(|pair| pair.strip_prefix(&format!("{name}=")))
            .map(|v| {
                urlencoding::decode(&v.replace('+', " "))
                    .unwrap()
                    .into_owned()
            })
            .unwrap_or_default()
    };
    let right = || field("password") == "s3cret!" && field("email") == "dev@acme.dev";
    let see = |to: &str| (302, to.to_string(), String::new());
    let show = |html: &str| (200, String::new(), page(html));
    match (method, path) {
        ("GET", "/login") => show(
            r#"<h1>Acme</h1><form method="post" action="/session"><input name="email" type="email" autocomplete="username"><input name="password" type="password"><button type="submit">Sign in</button></form>"#,
        ),
        ("POST", "/session") if right() => see("/home"),
        ("POST", "/session") => show(
            r#"<p>Wrong password</p><form method="post" action="/session"><input name="email" type="email" value="dev@acme.dev"><input name="password" type="password"><button>Sign in</button></form>"#,
        ),
        ("GET", "/two") => show(
            r#"<form method="post" action="/two/next"><label>Email <input name="identifier"></label><button>Next</button></form>"#,
        ),
        ("POST", "/two/next") => show(&format!(
            r#"<form method="post" action="/two/pass"><input type="hidden" name="email" value="{}"><input name="password" type="password"><button>Sign in</button></form>"#,
            field("identifier")
        )),
        ("POST", "/two/pass") if right() => see("/two/code"),
        ("GET", "/two/code") => show(
            r#"<form method="post" action="/two/check"><input name="otp" autocomplete="one-time-code" inputmode="numeric"><button>Verify</button></form>"#,
        ),
        ("POST", "/two/check") if field("otp") == totp().now().unwrap() => see("/home"),
        ("GET", "/push") => show(
            r#"<form method="post" action="/push/session"><input name="email" type="email"><input name="password" type="password"><button>Sign in</button></form>"#,
        ),
        ("POST", "/push/session") if right() => see("/push/wait"),
        ("GET", "/push/wait") => show(PUSH_WAIT),
        ("GET", "/push/state") => (
            200,
            String::new(),
            if approved.load(Ordering::SeqCst) {
                "yes"
            } else {
                "no"
            }
            .into(),
        ),
        ("GET", "/app") => show(&format!(
            r#"<h1>Notes</h1><a href="http://localhost:{port}/other">Continue with GitHub</a><a href="http://localhost:{port}/acme/login">Continue with Acme</a>"#
        )),
        ("GET", "/app/chooser") => show(&format!(
            r#"<button onclick="location = 'http://localhost:{port}/acme/choose'">Sign in with Acme</button>"#
        )),
        ("GET", "/app/popup") => show(&format!(
            r#"<button onclick="window.open('http://localhost:{port}/acme/login', 'acme', 'width=500,height=600')">Continue with Acme</button>"#
        )),
        ("GET", "/app/blocked") => show(&format!(
            r#"<a href="http://localhost:{port}/acme/blocked">Continue with Acme</a>"#
        )),
        ("GET", "/acme/login") => show(
            r#"<form method="post" action="/acme/session"><input name="email" type="email"><input name="password" type="password"><button>Sign in</button></form>"#,
        ),
        ("POST", "/acme/session") if right() => see(&format!("http://127.0.0.1:{port}/app/home")),
        ("GET", "/acme/choose") => show(
            r#"<h1>Choose an account</h1><div role="link" onclick="location = '/acme/pick?u=other'">other@acme.dev</div><div role="link" data-identifier="dev@acme.dev" onclick="location = '/acme/pick?u=dev'"><span>Dev</span> <span>dev@acme.dev</span></div><div role="button" onclick="location = '/acme/login'">Use another account</div>"#,
        ),
        ("GET", "/acme/pick?u=dev") => see(&format!("http://127.0.0.1:{port}/app/home")),
        ("GET", "/acme/pick?u=other") => see(&format!("http://127.0.0.1:{port}/app/wrong")),
        ("GET", "/acme/blocked") => {
            show("<h1>Couldn’t sign you in</h1><p>This browser or app may not be secure.</p>")
        }
        ("GET", "/") => show(
            r#"<nav><a href="/about">About</a><a href="/login">Login</a><a href="/join">Join</a></nav><h1>Acme</h1>"#,
        ),
        ("GET", "/news") => show(
            r#"<nav><a href="/login">Log in</a></nav><form method="post" action="/subscribe"><input name="email" type="email" placeholder="Email"><button>Subscribe</button></form>"#,
        ),
        ("GET", "/hy") => show(r#"<nav><a href="/enter">Մուտք</a></nav><h1>Acme</h1>"#),
        ("GET", "/enter") => route(method, "/login", form, site),
        ("GET", "/modal") => show(
            r#"<button onclick="document.getElementById('f').style.display = 'block'">Sign in</button><form id="f" style="display: none" method="post" action="/session"><input name="email" type="email"><input name="password" type="password"><button type="submit">Continue</button></form>"#,
        ),
        ("GET", "/join") => show(
            r#"<h1>Join Acme</h1><a href="/register">Sign up</a><a href="/login/forgot">Forgot password?</a>"#,
        ),
        ("GET", "/home" | "/app/home") => show("<h1>Welcome back</h1>"),
        _ => show("<p>No such page</p>"),
    }
}

fn serve() -> u16 {
    serve_site().port
}

fn serve_site() -> Arc<Site> {
    let listener = TcpListener::bind("127.0.0.1:0").unwrap();
    let site = Arc::new(Site {
        port: listener.local_addr().unwrap().port(),
        ..Site::default()
    });
    let serving = site.clone();
    std::thread::spawn(move || {
        for stream in listener.incoming().flatten() {
            let site = serving.clone();
            std::thread::spawn(move || answer(stream, &site));
        }
    });
    site
}

fn answer(stream: TcpStream, site: &Site) {
    let mut reader = BufReader::new(stream.try_clone().unwrap());
    let mut line = String::new();
    if reader.read_line(&mut line).is_err() {
        return;
    }
    let mut parts = line.split_whitespace();
    let (method, path) = (
        parts.next().unwrap_or("").to_string(),
        parts.next().unwrap_or("").to_string(),
    );
    let mut length = 0;
    loop {
        let mut header = String::new();
        if reader.read_line(&mut header).is_err() || header.trim().is_empty() {
            break;
        }
        if let Some(v) = header.to_ascii_lowercase().strip_prefix("content-length:") {
            length = v.trim().parse().unwrap_or(0);
        }
    }
    let mut body = vec![0; length];
    let _ = reader.read_exact(&mut body);
    let (status, location, html) = route(&method, &path, &String::from_utf8_lossy(&body), site);
    let mut stream = stream;
    let head = if status == 302 {
        format!("HTTP/1.1 302 Found\r\nLocation: {location}\r\nContent-Length: 0\r\nConnection: close\r\n\r\n")
    } else {
        format!("HTTP/1.1 200 OK\r\nContent-Type: text/html\r\nContent-Length: {}\r\nConnection: close\r\n\r\n", html.len())
    };
    let _ = stream.write_all(head.as_bytes());
    let _ = stream.write_all(html.as_bytes());
}

pub(super) struct Chrome {
    child: Child,
    port: u16,
    _profile: tempfile::TempDir,
}

impl Drop for Chrome {
    fn drop(&mut self) {
        let _ = self.child.kill();
        let _ = self.child.wait();
    }
}

fn binary() -> PathBuf {
    if let Ok(bin) = std::env::var("LPM_TEST_CHROME") {
        return bin.into();
    }
    let home = dirs::home_dir().unwrap();
    let cache = home.join("Library/Caches/ms-playwright");
    let testing = std::fs::read_dir(&cache).into_iter().flatten().flatten().find_map(|dir| {
        let app = dir.path().join("chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing");
        app.exists().then_some(app)
    });
    testing.unwrap_or_else(|| "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome".into())
}

pub(super) fn chrome() -> Chrome {
    let profile = tempfile::tempdir().unwrap();
    let child = Command::new(binary())
        .arg(format!("--user-data-dir={}", profile.path().display()))
        .args([
            "--headless=new",
            "--remote-debugging-port=0",
            "--no-first-run",
            "--no-default-browser-check",
            "about:blank",
        ])
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .spawn()
        .expect("start Chrome (set LPM_TEST_CHROME)");
    let file = profile.path().join("DevToolsActivePort");
    for _ in 0..100 {
        if let Some(port) = std::fs::read_to_string(&file)
            .ok()
            .and_then(|t| t.lines().next()?.parse().ok())
        {
            return Chrome {
                child,
                port,
                _profile: profile,
            };
        }
        std::thread::sleep(Duration::from_millis(100));
    }
    panic!("Chrome didn't open its debugging port");
}

pub(super) fn tab(chrome: &Chrome, url: &str) -> Box<dyn Tab> {
    crate::agentbrowser::attach_tab_for_tests(chrome.port, &target(chrome, url)).unwrap()
}

fn target(chrome: &Chrome, url: &str) -> Value {
    let mut stream = TcpStream::connect(("127.0.0.1", chrome.port)).unwrap();
    write!(
        stream,
        "PUT /json/new?{} HTTP/1.1\r\nHost: 127.0.0.1\r\nConnection: close\r\n\r\n",
        urlencoding::encode(url)
    )
    .unwrap();
    let mut reply = Vec::new();
    let mut buf = [0u8; 4096];
    let target: Value = loop {
        let n = stream.read(&mut buf).unwrap();
        reply.extend_from_slice(&buf[..n]);
        let text = String::from_utf8_lossy(&reply);
        if let Some(Ok(target)) = text.split("\r\n\r\n").nth(1).map(serde_json::from_str) {
            break target;
        }
        assert!(n > 0, "Chrome closed before naming the tab");
    };
    target
}

pub(super) fn login(site: &str, code: Code) -> Login {
    Login {
        id: "t".into(),
        site: site.into(),
        asks: vec![],
        username: "dev@acme.dev".into(),
        rule: Rule::Ask,
        code,
        owner: String::new(),
        with: vec![],
        saved: 0,
        item: String::new(),
    }
}

pub(super) fn secret(password: &str, with_key: bool) -> Secret {
    Secret {
        password: password.into(),
        totp: with_key.then(totp),
        item: None,
    }
}

pub(super) fn href(tab: &mut dyn Tab) -> String {
    let path = agentbrowser::evaluate(tab, "location.pathname").unwrap();
    path.as_str().unwrap_or_default().to_string()
}

/// The person, as each test needs them.
pub(super) struct Tester {
    /// Their code, after so many the site refused.
    pub code: Box<dyn FnMut(usize) -> CodeAnswer>,
    pub asked: usize,
    /// The site named each time.
    pub sites: Vec<String>,
    /// What approving on their phone does.
    approve: Box<dyn FnMut()>,
    approvals: usize,
    /// They stop the sign-in once asked to approve it.
    stops: bool,
    /// They cancelled before the sign-in reached the agents.
    pub cancelled: bool,
    pub commits: usize,
    pub another: bool,
}

pub(super) fn tester() -> Tester {
    Tester {
        code: Box::new(|_| CodeAnswer::Gone),
        asked: 0,
        sites: vec![],
        approve: Box::new(|| {}),
        approvals: 0,
        stops: false,
        cancelled: false,
        commits: 0,
        another: false,
    }
}

impl Person for Tester {
    fn another_account(&self) -> bool {
        self.another
    }

    fn code(&mut self, site: &str, refused: usize) -> CodeAnswer {
        self.asked += 1;
        self.sites.push(site.into());
        (self.code)(refused)
    }

    fn approve(&mut self) -> Result<(), Failure> {
        self.approvals += 1;
        (self.approve)();
        Ok(())
    }

    fn still_waiting(&mut self) -> Result<(), Failure> {
        if self.stops {
            Err(Failure::Gone)
        } else {
            Ok(())
        }
    }

    fn commit(&mut self) -> Result<(), Failure> {
        self.commits += 1;
        match self.cancelled {
            true => Err(Failure::Gone),
            false => Ok(()),
        }
    }
}

pub(super) fn why(result: Result<(), Failure>) -> String {
    match result {
        Err(failure) => failure.why().unwrap_or("gave up".into()),
        Ok(()) => "signed in".into(),
    }
}

#[test]
#[ignore = "drives a real Chrome"]
fn signs_in_on_one_page() {
    let (site, chrome) = (format!("127.0.0.1:{}", serve()), chrome());
    let mut tab = tab(&chrome, &format!("http://{site}/login"));
    let mut person = tester();
    let result = run(
        tab.as_mut(),
        &login(&site, Code::None),
        &secret("s3cret!", false),
        &mut person,
    );
    assert_eq!(why(result), "signed in");
    assert_eq!(href(tab.as_mut()), "/home");
    assert_eq!(
        person.approvals, 0,
        "a plain sign-in asks nobody to approve it"
    );
}

/// From a page with no form that leads to one, in `path`.
fn signs_in_from(path: &str) {
    let (site, chrome) = (format!("127.0.0.1:{}", serve()), chrome());
    let mut tab = tab(&chrome, &format!("http://{site}{path}"));
    let result = run(
        tab.as_mut(),
        &login(&site, Code::None),
        &secret("s3cret!", false),
        &mut tester(),
    );
    assert_eq!(why(result), "signed in", "from {path}");
    assert_eq!(href(tab.as_mut()), "/home", "from {path}");
}

#[test]
#[ignore = "drives a real Chrome"]
fn follows_the_sites_log_in_link_to_its_form() {
    signs_in_from("/");
    signs_in_from("/hy");
    signs_in_from("/news");
}

#[test]
#[ignore = "drives a real Chrome"]
fn presses_a_sign_in_button_that_shows_the_form() {
    signs_in_from("/modal");
}

#[test]
#[ignore = "drives a real Chrome"]
fn follows_two_pages_and_types_the_authenticator_code() {
    let (site, chrome) = (format!("127.0.0.1:{}", serve()), chrome());
    let mut tab = tab(&chrome, &format!("http://{site}/two"));
    let result = run(
        tab.as_mut(),
        &login(&site, Code::Key),
        &secret("s3cret!", true),
        &mut tester(),
    );
    assert_eq!(why(result), "signed in");
    assert_eq!(href(tab.as_mut()), "/home");
}

#[test]
#[ignore = "drives a real Chrome"]
fn asks_the_person_for_a_code_it_cant_make() {
    let (site, chrome) = (format!("127.0.0.1:{}", serve()), chrome());
    let mut tab = tab(&chrome, &format!("http://{site}/two"));
    let mut person = Tester {
        code: Box::new(|_| CodeAnswer::Code(Zeroizing::new(totp().now().unwrap()))),
        ..tester()
    };
    let result = run(
        tab.as_mut(),
        &login(&site, Code::Ask),
        &secret("s3cret!", false),
        &mut person,
    );
    assert_eq!(why(result), "signed in");
    assert_eq!(person.asked, 1);
}

#[test]
#[ignore = "drives a real Chrome"]
fn waits_for_the_person_to_approve_the_sign_in() {
    let served = serve_site();
    let site = format!("127.0.0.1:{}", served.port);
    let chrome = chrome();
    let mut tab = tab(&chrome, &format!("http://{site}/push"));
    let mut person = Tester {
        approve: Box::new(move || served.approved.store(true, Ordering::SeqCst)),
        ..tester()
    };
    let result = run(
        tab.as_mut(),
        &login(&site, Code::None),
        &secret("s3cret!", false),
        &mut person,
    );
    assert_eq!(why(result), "signed in");
    assert_eq!(person.approvals, 1);
    assert_eq!(href(tab.as_mut()), "/home");
}

#[test]
#[ignore = "drives a real Chrome"]
fn says_nothing_of_signed_in_while_the_site_waits_on_the_person() {
    let (site, chrome) = (format!("127.0.0.1:{}", serve()), chrome());
    let mut tab = tab(&chrome, &format!("http://{site}/push"));
    let mut person = Tester {
        stops: true,
        ..tester()
    };
    let result = run(
        tab.as_mut(),
        &login(&site, Code::None),
        &secret("s3cret!", false),
        &mut person,
    );
    assert_eq!(why(result), "gave up");
    assert_eq!(person.approvals, 1);
    assert_eq!(href(tab.as_mut()), "/push/wait");
}

#[test]
#[ignore = "drives a real Chrome"]
fn says_when_the_password_is_wrong() {
    let (served, chrome) = (serve_site(), chrome());
    let site = format!("127.0.0.1:{}", served.port);
    let mut tab = tab(&chrome, &format!("http://{site}/login"));
    let started = Instant::now();
    let result = run(
        tab.as_mut(),
        &login(&site, Code::None),
        &secret("old-password", false),
        &mut tester(),
    );
    assert_eq!(
        why(result),
        "the site didn't take the password; it may have changed"
    );
    assert_eq!(
        served.tries.load(Ordering::SeqCst),
        1,
        "the form the site showed again is never sent empty"
    );
    assert!(
        started.elapsed() < STEP_WAIT,
        "a page loaded again is a page that moved on"
    );
}

#[test]
#[ignore = "drives a real Chrome"]
fn a_browser_signed_in_already_is_signed_in() {
    let (served, chrome) = (serve_site(), chrome());
    let site = format!("127.0.0.1:{}", served.port);
    let mut tab = tab(&chrome, &format!("http://{site}/home"));
    let started = Instant::now();
    let result = run(
        tab.as_mut(),
        &login(&site, Code::None),
        &secret("s3cret!", false),
        &mut tester(),
    );
    assert_eq!(why(result), "signed in");
    assert!(started.elapsed() < FORM_WAIT, "without waiting for a form");
    assert_eq!(served.tries.load(Ordering::SeqCst), 0, "typing nothing");
}

#[test]
#[ignore = "drives a real Chrome"]
fn a_site_that_cant_be_reached_isnt_signed_in() {
    let chrome = chrome();
    let closed = TcpListener::bind("127.0.0.1:0")
        .unwrap()
        .local_addr()
        .unwrap();
    let mut tab = tab(&chrome, &format!("http://{closed}/home"));
    let result = run(
        tab.as_mut(),
        &login(&closed.to_string(), Code::None),
        &secret("s3cret!", false),
        &mut tester(),
    );
    assert_eq!(why(result), "lpm found no sign-in form on the page");
}

#[test]
#[ignore = "drives a real Chrome"]
fn types_nothing_on_another_host() {
    let (port, chrome) = (serve(), chrome());
    let mut tab = tab(&chrome, &format!("http://127.0.0.1:{port}/login"));
    let result = run(
        tab.as_mut(),
        &login("console.acme.dev", Code::None),
        &secret("s3cret!", false),
        &mut tester(),
    );
    assert_eq!(
        why(result),
        format!("the sign-in form is on 127.0.0.1:{port}, not console.acme.dev, so lpm didn't type there")
    );
}

#[test]
#[ignore = "drives a real Chrome"]
fn notes_what_the_person_signs_in_with() {
    let (site, chrome) = (format!("127.0.0.1:{}", serve()), chrome());
    let target = target(&chrome, &format!("http://{site}/two"));
    let attach = || crate::agentbrowser::attach_tab_for_tests(chrome.port, &target).unwrap();
    let watch = crate::logins::capture::watch(attach());
    let mut person = attach();
    let result = run(
        person.as_mut(),
        &login(&site, Code::Key),
        &secret("s3cret!", true),
        &mut tester(),
    );
    assert_eq!(why(result), "signed in");
    let seen = watch.finish();
    assert_eq!(
        (
            seen.host.as_str(),
            seen.username.as_str(),
            seen.password.as_str()
        ),
        (site.as_str(), "dev@acme.dev", "s3cret!")
    );
}

#[test]
#[ignore = "drives a real Chrome"]
fn tells_a_sign_in_page_from_a_signed_in_one() {
    let port = serve();
    let chrome = chrome();
    let site = format!("127.0.0.1:{port}");
    let mut form = tab(&chrome, &format!("http://{site}/login"));
    assert_eq!(asks_to_sign_in(form.as_mut(), &site), Some(true));
    let mut code = tab(&chrome, &format!("http://{site}/two/code"));
    assert_eq!(asks_to_sign_in(code.as_mut(), &site), Some(true));
    let mut door = tab(&chrome, &format!("http://{site}/"));
    assert_eq!(
        asks_to_sign_in(door.as_mut(), &site),
        Some(true),
        "a page with a Log in link is signed out"
    );
    let mut join = tab(&chrome, &format!("http://{site}/join"));
    assert_eq!(asks_to_sign_in(join.as_mut(), &site), Some(false));
    let mut home = tab(&chrome, &format!("http://{site}/home"));
    assert_eq!(asks_to_sign_in(home.as_mut(), &site), Some(false));
    assert_eq!(
        asks_to_sign_in(home.as_mut(), "console.acme.dev"),
        Some(false),
        "a page with no form on another host isn't a sign-in"
    );
}

/// The app on 127.0.0.1 with a login saved for its provider, Acme, on localhost.
fn through_acme(path: &str) -> (Chrome, Box<dyn Tab>, Login) {
    let port = serve();
    let chrome = chrome();
    let tab = tab(&chrome, &format!("http://127.0.0.1:{port}{path}"));
    (chrome, tab, login(&format!("localhost:{port}"), Code::None))
}

#[test]
#[ignore = "drives a real Chrome"]
fn signs_in_to_an_app_through_its_providers_button() {
    let (_chrome, mut tab, login) = through_acme("/app");
    let result = run(
        tab.as_mut(),
        &login,
        &secret("s3cret!", false),
        &mut tester(),
    );
    assert_eq!(why(result), "signed in");
    assert_eq!(href(tab.as_mut()), "/app/home");
}

#[test]
#[ignore = "drives a real Chrome"]
fn picks_the_saved_account_where_the_provider_lists_them() {
    let (_chrome, mut tab, login) = through_acme("/app/chooser");
    let result = run(
        tab.as_mut(),
        &login,
        &secret("s3cret!", false),
        &mut tester(),
    );
    assert_eq!(why(result), "signed in");
    assert_eq!(href(tab.as_mut()), "/app/home");
}

#[test]
#[ignore = "drives a real Chrome"]
fn says_when_the_providers_button_opens_a_window() {
    let (_chrome, mut tab, login) = through_acme("/app/popup");
    let result = run(
        tab.as_mut(),
        &login,
        &secret("s3cret!", false),
        &mut tester(),
    );
    let why = why(result);
    assert!(why.contains("If it opens a separate window"), "{why}");
}

#[test]
#[ignore = "drives a real Chrome"]
fn stops_where_the_provider_turns_automated_browsers_away() {
    let (_chrome, mut tab, login) = through_acme("/app/blocked");
    let result = run(
        tab.as_mut(),
        &login,
        &secret("s3cret!", false),
        &mut tester(),
    );
    let why = why(result);
    assert!(why.contains("turns away automated browsers"), "{why}");
}
