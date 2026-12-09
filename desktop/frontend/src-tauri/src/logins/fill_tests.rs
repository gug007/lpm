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
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;

const SECRET: &str = "JBSWY3DPEHPK3PXP";

fn totp() -> Totp {
    Totp::parse(SECRET).unwrap()
}

fn page(body: &str) -> String {
    format!("<!doctype html><html><body>{body}</body></html>")
}

/// The push sign-in's wait page asks the site every moment whether the person
/// approved it, as Google's and GitHub's do.
const PUSH_WAIT: &str = r#"<h1>Check your phone</h1><p>We sent a notification to your phone. Tap Yes to sign in.</p><script>setInterval(async () => { if ((await (await fetch("/push/state")).text()) === "yes") location = "/home"; }, 300);</script>"#;

fn route(method: &str, path: &str, form: &str, approved: &AtomicBool) -> (u16, String, String) {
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
        ("GET", "/home") => show("<h1>Welcome back</h1>"),
        _ => show("<p>No such page</p>"),
    }
}

fn serve() -> u16 {
    serve_approving(Arc::default())
}

/// A site whose push sign-in goes through once `approved` is set.
fn serve_approving(approved: Arc<AtomicBool>) -> u16 {
    let listener = TcpListener::bind("127.0.0.1:0").unwrap();
    let port = listener.local_addr().unwrap().port();
    std::thread::spawn(move || {
        for stream in listener.incoming().flatten() {
            let approved = approved.clone();
            std::thread::spawn(move || answer(stream, &approved));
        }
    });
    port
}

fn answer(stream: TcpStream, approved: &AtomicBool) {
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
    let (status, location, html) = route(&method, &path, &String::from_utf8_lossy(&body), approved);
    let mut stream = stream;
    let head = if status == 302 {
        format!("HTTP/1.1 302 Found\r\nLocation: {location}\r\nContent-Length: 0\r\nConnection: close\r\n\r\n")
    } else {
        format!("HTTP/1.1 200 OK\r\nContent-Type: text/html\r\nContent-Length: {}\r\nConnection: close\r\n\r\n", html.len())
    };
    let _ = stream.write_all(head.as_bytes());
    let _ = stream.write_all(html.as_bytes());
}

struct Chrome {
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

fn chrome() -> Chrome {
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

fn tab(chrome: &Chrome, url: &str) -> Box<dyn Tab> {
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

fn login(site: &str, code: Code) -> Login {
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
    }
}

fn secret(password: &str, with_key: bool) -> Secret {
    Secret {
        password: password.into(),
        totp: with_key.then(totp),
    }
}

fn href(tab: &mut dyn Tab) -> String {
    let reply = tab
        .call(
            "Runtime.evaluate",
            json!({ "expression": "location.pathname", "returnByValue": true }),
        )
        .unwrap();
    reply["result"]["value"]
        .as_str()
        .unwrap_or_default()
        .to_string()
}

/// The person, as each test needs them.
struct Tester {
    code: Box<dyn FnMut() -> CodeAnswer>,
    asked: usize,
    /// What approving on their phone does.
    approve: Box<dyn FnMut()>,
    approvals: usize,
    /// They stop the sign-in once asked to approve it.
    stops: bool,
}

fn tester() -> Tester {
    Tester {
        code: Box::new(|| CodeAnswer::Gone),
        asked: 0,
        approve: Box::new(|| {}),
        approvals: 0,
        stops: false,
    }
}

impl Person for Tester {
    fn code(&mut self) -> CodeAnswer {
        self.asked += 1;
        (self.code)()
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
}

fn why(result: Result<(), Failure>) -> String {
    match result {
        Err(Failure::Reason(why)) => why,
        Err(_) => "gave up".into(),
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
        code: Box::new(|| CodeAnswer::Code(Zeroizing::new(totp().now().unwrap()))),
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
    let approved = Arc::new(AtomicBool::new(false));
    let site = format!("127.0.0.1:{}", serve_approving(approved.clone()));
    let chrome = chrome();
    let mut tab = tab(&chrome, &format!("http://{site}/push"));
    let mut person = Tester {
        approve: Box::new(move || approved.store(true, Ordering::SeqCst)),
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
    let (site, chrome) = (format!("127.0.0.1:{}", serve()), chrome());
    let mut tab = tab(&chrome, &format!("http://{site}/login"));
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
    let seen = watch.finish().expect("saw the sign-in");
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
    let mut home = tab(&chrome, &format!("http://{site}/home"));
    assert_eq!(asks_to_sign_in(home.as_mut(), &site), Some(false));
    assert_eq!(
        asks_to_sign_in(home.as_mut(), "console.acme.dev"),
        Some(false),
        "a page with no form on another host isn't a sign-in"
    );
}
