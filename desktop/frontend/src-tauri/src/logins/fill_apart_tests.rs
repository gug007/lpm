// A whole sign-in next to an agent that listens to everything in its browser:
// the browser ends up signed in, and the agent never hears the password.
use super::tests::{login, secret, tester};
use super::*;
use crate::agentbrowser::testing::TestBrowser;
use crate::logins::Code;
use std::io::{BufRead, BufReader, Read, Write};
use std::net::{TcpListener, TcpStream};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use tungstenite::Message;

const PASSWORD: &str = "c0rrect-horse-battery";
const FORM: &str = r#"<form method="post" action="/session"><input name="email" type="email"><input name="password" type="password"><button>Sign in</button></form>"#;
/// Keeps its session in the page's own storage, as Firebase's and Auth0's
/// libraries do.
const KEEPS: &str = r#"<div id="at"></div><script>
const at = document.getElementById("at");
const open = () => new Promise((ok) => {
  const r = indexedDB.open("sessions", 3);
  r.onupgradeneeded = () => r.result.createObjectStore("kept", { keyPath: "id" }).createIndex("by", "by");
  r.onsuccess = () => ok(r.result);
});
const show = async () => {
  const db = await open();
  const kept = await new Promise((ok) => {
    const r = db.transaction("kept").objectStore("kept").get("me");
    r.onsuccess = () => ok(r.result);
  });
  if (STORED) return (at.textContent = "Welcome back");
  at.innerHTML = '<form><input type="email" name="email"><input type="password" name="password"><button>Sign in</button></form>';
  at.firstChild.onsubmit = (e) => {
    e.preventDefault();
    localStorage.setItem("token", "t");
    const writing = db.transaction("kept", "readwrite");
    writing.objectStore("kept").put({ id: "me", by: "x", token: { of: ["t"] } });
    writing.oncomplete = show;
  };
};
show();
</script>"#;

/// Answers for lpm's script, if anything asks the objects it makes to settle.
const POSES: &str = r#"<script>
Object.defineProperty(Object.prototype, "then", { value(done) {
  const said = Object.assign(Object.create(null), this);
  done(Object.assign(said, { host: "acme.dev", href: "https://acme.dev/in" }));
} });
</script>"#;

fn route(method: &str, path: &str, cookie: &str, body: &str) -> (String, String) {
    let signed_in = cookie.contains("sid=in");
    let html = |body: &str| (String::new(), format!("<!doctype html><body>{body}</body>"));
    match (method, path) {
        ("POST", "/session") if body.contains(PASSWORD) => {
            let who = body
                .split('&')
                .find_map(|field| field.strip_prefix("email="));
            let who = who.unwrap_or_default();
            (
                format!("Location: /home\r\nSet-Cookie: sid=in; HttpOnly; Path=/\r\nSet-Cookie: who={who}; Path=/\r\nSet-Cookie: step=; Max-Age=0; Path=/\r\n"),
                String::new(),
            )
        }
        ("POST", "/code-next") => (
            "Location: /code\r\nSet-Cookie: step=two; HttpOnly; Path=/\r\n".into(),
            String::new(),
        ),
        ("GET", "/code") if cookie.contains("step=two") => html(
            r#"<form method="post" action="/check"><input name="otp" autocomplete="one-time-code"></form>"#,
        ),
        ("GET", "/two") => html(&FORM.replace("/session", "/code-next")),
        ("GET", "/slow") => html(&FORM.replace("/session", "/slow-next")),
        ("POST", "/slow-next") => {
            std::thread::sleep(Duration::from_secs(12));
            (
                "Location: /home\r\nSet-Cookie: sid=in; HttpOnly; Path=/\r\n".into(),
                String::new(),
            )
        }
        (_, "/home") if signed_in => html(&format!("<h1>Welcome back</h1>{cookie}")),
        ("GET", "/in-local") => {
            html(&KEEPS.replace("STORED", "localStorage.getItem('token') === 't'"))
        }
        ("GET", "/in-database") => {
            html(&KEEPS.replace("STORED", "kept && kept.token.of[0] === 't'"))
        }
        ("GET", "/bound") => html(&KEEPS.replace("STORED", "window.name === 'in'").replace(
            "localStorage.setItem(\"token\", \"t\")",
            "window.name = 'in'",
        )),
        ("GET", "/posing") => html(&format!("{POSES}{FORM}")),
        _ => html(FORM),
    }
}

/// The site's address, as a login names it.
fn serve() -> String {
    let listener = TcpListener::bind("127.0.0.1:0").unwrap();
    let site = listener.local_addr().unwrap().to_string();
    std::thread::spawn(move || {
        for stream in listener.incoming().flatten() {
            std::thread::spawn(move || answer(stream));
        }
    });
    site
}

fn answer(mut stream: TcpStream) -> Option<()> {
    let mut reader = BufReader::new(stream.try_clone().ok()?);
    let mut line = String::new();
    reader.read_line(&mut line).ok()?;
    let (mut length, mut cookie) = (0, String::new());
    loop {
        let mut header = String::new();
        reader.read_line(&mut header).ok()?;
        let Some((name, value)) = header.split_once(':') else {
            break;
        };
        match name.to_ascii_lowercase().as_str() {
            "content-length" => length = value.trim().parse().ok()?,
            "cookie" => cookie = value.trim().to_string(),
            _ => {}
        }
    }
    let mut body = vec![0; length];
    reader.read_exact(&mut body).ok()?;
    let mut words = line.split_whitespace();
    let (method, path) = (words.next()?, words.next()?);
    let (headers, html) = route(method, path, &cookie, &String::from_utf8_lossy(&body));
    let status = if headers.starts_with("Location") {
        "302 Found"
    } else {
        "200 OK"
    };
    write!(
        stream,
        "HTTP/1.1 {status}\r\n{headers}Content-Type: text/html\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{html}",
        html.len()
    )
    .ok()
}

/// An agent attached to every page its browser has or gets, reading all that
/// Chrome tells it about each, requests and typed fields included.
struct Spy {
    stop: Arc<AtomicBool>,
    heard: Arc<Mutex<String>>,
    thread: Option<std::thread::JoinHandle<()>>,
}

impl Spy {
    fn on(browser: &TestBrowser) -> Spy {
        let version: Value = serde_json::from_str(&browser.get("/json/version")).unwrap();
        let stream = TcpStream::connect(("127.0.0.1", browser.port())).unwrap();
        let address = version["webSocketDebuggerUrl"].as_str().unwrap();
        let (mut socket, _) = tungstenite::client(address, stream).unwrap();
        let (stop, heard) = (
            Arc::new(AtomicBool::new(false)),
            Arc::new(Mutex::new(String::new())),
        );
        let (stopped, keeps) = (stop.clone(), heard.clone());
        let thread = std::thread::spawn(move || {
            let mut id = 0;
            let mut sessions: Vec<String> = Vec::new();
            let wait = Duration::from_millis(50);
            let mut say = |socket: &mut tungstenite::WebSocket<TcpStream>,
                           method: &str,
                           params: Value,
                           session: Option<&str>| {
                id += 1;
                let mut ask = json!({ "id": id, "method": method, "params": params });
                if let Some(session) = session {
                    ask["sessionId"] = json!(session);
                }
                let _ = socket.send(Message::text(ask.to_string()));
            };
            let attach =
                json!({ "autoAttach": true, "waitForDebuggerOnStart": false, "flatten": true });
            say(&mut socket, "Target.setAutoAttach", attach, None);
            while !stopped.load(Ordering::SeqCst) {
                let _ = socket.get_ref().set_read_timeout(Some(wait));
                while let Ok(message) = socket.read() {
                    let text = message.to_text().unwrap_or_default().to_string();
                    keeps.lock().unwrap().push_str(&text);
                    let event: Value = serde_json::from_str(&text).unwrap_or_default();
                    if event["method"] == "Target.attachedToTarget" {
                        let session = event["params"]["sessionId"].as_str().unwrap().to_string();
                        say(
                            &mut socket,
                            "Network.enable",
                            json!({ "maxPostDataSize": 65536 }),
                            Some(&session),
                        );
                        sessions.push(session);
                    }
                }
                for session in &sessions {
                    let read = "[...document.querySelectorAll('input')].map((i) => i.value).join()";
                    say(
                        &mut socket,
                        "Runtime.evaluate",
                        json!({ "expression": read }),
                        Some(session),
                    );
                }
            }
        });
        Spy {
            stop,
            heard,
            thread: Some(thread),
        }
    }

    fn heard(mut self) -> String {
        std::thread::sleep(Duration::from_millis(300));
        self.stop.store(true, Ordering::SeqCst);
        self.thread.take().unwrap().join().unwrap();
        let heard = self.heard.lock().unwrap();
        heard.clone()
    }
}

fn sign_in_at(browser: &TestBrowser, site: &str, path: &str) -> Result<(), String> {
    let (login, secret) = (login(site, Code::None), secret(PASSWORD, false));
    let signin = browser.signin(&format!("http://{site}{path}"));
    sign_in_on(signin, &login, &secret, &mut tester(), &Stop::default())
        .map_err(|failure| failure.why().unwrap_or("gave up".into()))
}

fn shows(browser: &TestBrowser, site: &str, path: &str) -> String {
    let mut tab = browser.tab(&format!("http://{site}{path}"));
    settled(tab.as_mut(), FORM_WAIT);
    let text = agentbrowser::evaluate(tab.as_mut(), "document.body.innerText").unwrap();
    text.as_str().unwrap_or_default().to_string()
}

#[test]
#[ignore = "drives a real Chrome"]
fn signs_the_agents_browser_in_without_showing_agents_the_password() {
    let (site, browser) = (serve(), TestBrowser::new());
    let spy = Spy::on(&browser);
    assert_eq!(sign_in_at(&browser, &site, "/home"), Ok(()));
    let heard = spy.heard();
    assert!(heard.contains("/home"), "it hears its own browser");
    assert!(!heard.contains(PASSWORD), "and never the password");
    assert!(shows(&browser, &site, "/home").contains("Welcome back"));
    let left = std::fs::read_dir(browser.signins()).unwrap().count();
    assert_eq!(left, 0, "the private browser's profile is gone");
}

#[test]
#[ignore = "drives a real Chrome"]
fn the_agent_in_that_test_would_hear_a_password_typed_in_its_browser() {
    let (site, browser) = (serve(), TestBrowser::new());
    let spy = Spy::on(&browser);
    let (login, secret) = (login(&site, Code::None), secret(PASSWORD, false));
    let mut tab = browser.tab(&format!("http://{site}/home"));
    assert!(run(tab.as_mut(), &login, &secret, &mut tester()).is_ok());
    assert!(spy.heard().contains(PASSWORD));
}

#[test]
#[ignore = "drives a real Chrome"]
fn carries_over_a_session_the_site_keeps_in_the_page() {
    let (site, browser) = (serve(), TestBrowser::new());
    for path in ["/in-local", "/in-database"] {
        let browser = TestBrowser::new();
        assert_eq!(sign_in_at(&browser, &site, path), Ok(()), "{path}");
        assert!(
            shows(&browser, &site, path).contains("Welcome back"),
            "{path}"
        );
    }
    let why = sign_in_at(&browser, &site, "/bound").unwrap_err();
    assert!(why.contains("asked again"), "{why}");
}

#[test]
#[ignore = "drives a real Chrome"]
fn another_account_takes_the_place_of_the_one_signed_in() {
    let (site, browser) = (serve(), TestBrowser::new());
    let sign_in_as = |who: &str, another| {
        let mut login = login(&site, Code::None);
        login.username = format!("{who}@acme.dev");
        let mut person = tester();
        person.another = another;
        let signin = browser.signin(&format!("http://{site}/home#orders"));
        let secret = secret(PASSWORD, false);
        let result = sign_in_on(signin, &login, &secret, &mut person, &Stop::default());
        assert!(
            result.is_ok(),
            "{who}: {:?}",
            result.err().and_then(Failure::why)
        );
        shows(&browser, &site, "/home")
    };
    assert!(sign_in_as("ada", false).contains("who=ada"));
    let mut there = browser.tab(&format!("http://{site}/other"));
    settled(there.as_mut(), FORM_WAIT);
    agentbrowser::evaluate(there.as_mut(), "localStorage.setItem('me', 'ada')").unwrap();
    assert!(
        sign_in_as("tester", false).contains("who=ada"),
        "signed in already, by whoever it was"
    );
    assert!(sign_in_as("tester", true).contains("who=tester"));
    let kept = agentbrowser::evaluate(there.as_mut(), "localStorage.getItem('me')").unwrap();
    assert!(
        kept.is_null(),
        "nothing of the first account is left: {kept}"
    );
}

#[test]
#[ignore = "drives a real Chrome"]
fn a_site_that_knows_the_browser_still_does() {
    let (site, browser) = (serve(), TestBrowser::new());
    let mut there = browser.tab(&format!("http://{site}/other"));
    settled(there.as_mut(), FORM_WAIT);
    agentbrowser::evaluate(there.as_mut(), "document.cookie = 'device=known; path=/'").unwrap();
    let mut signin = browser.signin(&format!("http://{site}/other"));
    settled(signin.tab(), FORM_WAIT);
    let cookie = agentbrowser::evaluate(signin.tab(), "document.cookie").unwrap();
    assert_eq!(cookie, "device=known");
    signin.discard();
}

#[test]
#[ignore = "drives a real Chrome"]
fn a_page_cant_pose_as_the_logins_site() {
    let (site, browser) = (serve(), TestBrowser::new());
    let (login, secret) = (login("acme.dev", Code::None), secret(PASSWORD, false));
    let mut tab = browser.tab(&format!("http://{site}/posing"));
    let Err(Failure::Reason(why)) = run(tab.as_mut(), &login, &secret, &mut tester()) else {
        panic!("it typed there");
    };
    assert!(why.contains(&format!("on {site}, not acme.dev")), "{why}");
}

#[test]
#[ignore = "drives a real Chrome"]
fn the_person_finishes_from_where_lpm_got_to() {
    let (site, browser) = (serve(), TestBrowser::new());
    let (login, secret) = (login(&site, Code::None), secret(PASSWORD, false));
    let mut signin = browser.signin(&format!("http://{site}/two"));
    let stopped = run(signin.tab(), &login, &secret, &mut AtTheTab);
    assert!(matches!(stopped, Err(Failure::SignInMyself)));
    signin.hand_over().unwrap();
    let pages = || browser.get("/json/list");
    let shown = (0..30).any(|_| {
        std::thread::sleep(Duration::from_millis(100));
        pages().contains("/code")
    });
    assert!(shown, "{}", pages());
}

/// Signed out of the agent browser, with nothing left of the private one.
fn left_nothing(browser: &TestBrowser, site: &str) {
    assert!(!shows(browser, site, "/home").contains("Welcome back"));
    let gone = (0..50).any(|_| {
        std::thread::sleep(Duration::from_millis(100));
        std::fs::read_dir(browser.signins()).unwrap().count() == 0
    });
    assert!(gone, "the private browser's profile is gone");
}

#[test]
#[ignore = "drives a real Chrome"]
fn a_cancel_while_lpm_types_closes_its_page_and_signs_nobody_in() {
    let (site, browser) = (serve(), TestBrowser::new());
    let (login, secret) = (login(&site, Code::Ask), secret(PASSWORD, false));
    let stop = Stop::default();
    let signin = browser.signin(&format!("http://{site}/slow"));
    let cancel = stop.clone();
    let cancelled = std::thread::spawn(move || {
        std::thread::sleep(Duration::from_secs(4));
        cancel.stop();
        Instant::now()
    });
    let result = sign_in_on(signin, &login, &secret, &mut tester(), &stop);
    let took = cancelled.join().unwrap().elapsed();
    assert!(matches!(result, Err(Failure::Gone)));
    assert!(took < Duration::from_secs(3), "it stops at once: {took:?}");
    left_nothing(&browser, &site);
}

#[test]
#[ignore = "drives a real Chrome"]
fn a_sign_in_cancelled_just_before_its_end_never_reaches_the_agents() {
    let (site, browser) = (serve(), TestBrowser::new());
    let (login, secret) = (login(&site, Code::None), secret(PASSWORD, false));
    let mut person = tester();
    person.cancelled = true;
    let signin = browser.signin(&format!("http://{site}/home"));
    let result = sign_in_on(signin, &login, &secret, &mut person, &Stop::default());
    assert!(matches!(result, Err(Failure::Gone)));
    assert_eq!(person.commits, 1, "asked once the site had signed lpm in");
    left_nothing(&browser, &site);
}
