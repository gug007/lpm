// Codes a site refuses, on a page made up by the test and, for the ways sites
// have of refusing one, in a real headless Chrome (see fill_tests.rs).
use super::super::tests::{chrome, href, login, page as html, secret, tab, tester, why, Tester};
use super::super::{run, Stop, Stoppable};
use super::*;
use serde_json::{json, Value};
use std::io::{BufRead, BufReader, Read, Write};
use std::net::{TcpListener, TcpStream};
use std::sync::{Arc, Mutex};
use std::time::Duration;

const RIGHT: &str = "482913";

/// The person types each of `codes` in turn.
fn types(codes: &'static [&'static str]) -> Tester {
    let mut person = tester();
    person.code = Box::new(move |refused| CodeAnswer::Code(Zeroizing::new(codes[refused].into())));
    person
}

/// A site asking for a code, which loads its form again for a wrong one.
struct FakeSite {
    path: &'static str,
    /// Where a wrong code leads.
    back: &'static str,
    host: &'static str,
    loads: usize,
    field: String,
    sent: Vec<String>,
    in_my_chrome: bool,
}

fn fake(path: &'static str, back: &'static str) -> FakeSite {
    FakeSite {
        path,
        back,
        host: "acme.dev",
        loads: 1,
        field: String::new(),
        sent: vec![],
        in_my_chrome: false,
    }
}

impl Tab for FakeSite {
    fn call(&mut self, method: &str, params: Value) -> Result<Value, String> {
        if method == "Input.insertText" {
            self.field = params["text"].as_str().unwrap().into();
        }
        if method == "Input.dispatchKeyEvent" && params["type"] == "keyUp" {
            let code = std::mem::take(&mut self.field);
            self.path = match self.path {
                "/in" => "/code",
                _ if code == RIGHT => "/home",
                _ => self.back,
            };
            self.sent.push(code);
            self.loads += 1;
        }
        let expression = params["expression"].as_str().unwrap_or_default();
        let value = if expression.contains("(\"probe\", ") {
            json!({
                "host": self.host, "href": format!("https://{}{}", self.host, self.path),
                "ready": "complete", "doc": self.loads, "user": false, "filled": "",
                "pass": self.path.starts_with("/in"), "code": self.path.starts_with("/code"),
                "coded": !self.field.is_empty(), "captcha": false,
            })
        } else {
            json!(true)
        };
        Ok(json!({ "result": { "value": value } }))
    }

    fn events(&mut self, _: Duration) -> Vec<Value> {
        vec![]
    }

    fn close(self: Box<Self>) {}

    fn lets_agents_in(&self) -> bool {
        self.in_my_chrome
    }
}

fn sign_in(site: &mut FakeSite, person: &mut Tester) -> String {
    let (login, secret) = (login("acme.dev", Code::Ask), secret("pw", false));
    why(run(site, &login, &secret, person))
}

#[test]
fn a_refused_code_is_asked_for_again_and_the_newest_one_signs_in() {
    let mut site = fake("/code", "/code?error=1");
    let mut person = types(&["111111", RIGHT]);
    assert_eq!(sign_in(&mut site, &mut person), "signed in");
    assert_eq!(site.sent, ["111111", RIGHT]);
    assert_eq!(person.sites, ["acme.dev", "acme.dev"]);
}

#[test]
fn three_refused_codes_are_the_last() {
    let mut site = fake("/code", "/code");
    let mut person = types(&["111111", "222222", "333333", RIGHT]);
    assert_eq!(
        sign_in(&mut site, &mut person),
        "acme.dev refused three codes"
    );
    assert_eq!(site.sent, ["111111", "222222", "333333"]);
}

#[test]
fn another_kind_of_code_on_the_next_page_is_no_refusal() {
    let mut site = fake("/code", "/code/email");
    let answers = Arc::new(Mutex::new(vec![]));
    let heard = answers.clone();
    let mut person = tester();
    person.code = Box::new(move |refused| {
        let mut heard = heard.lock().unwrap();
        heard.push(refused);
        let code = if heard.len() == 1 { "111111" } else { RIGHT };
        CodeAnswer::Code(Zeroizing::new(code.into()))
    });
    assert_eq!(sign_in(&mut site, &mut person), "signed in");
    assert_eq!(*answers.lock().unwrap(), [0, 0]);
}

#[test]
fn a_code_lpm_makes_is_never_tried_again() {
    let mut site = fake("/code", "/code");
    let mut person = types(&[RIGHT]);
    let (login, secret) = (login("acme.dev", Code::Key), secret("pw", true));
    let result = why(run(&mut site, &login, &secret, &mut person));
    assert_eq!(result, "the site didn't take the code");
    assert_eq!((site.sent.len(), person.asked), (1, 0));
}

#[test]
fn a_site_that_starts_over_after_a_code_says_so() {
    let mut site = fake("/in", "/in");
    let mut person = types(&["111111"]);
    assert_eq!(
        sign_in(&mut site, &mut person),
        "acme.dev didn't take the code, and started the sign-in over"
    );
    assert_eq!(
        site.sent,
        ["pw", "111111"],
        "the password isn't typed again"
    );
}

#[test]
fn a_code_is_never_typed_where_the_page_went_while_they_looked_for_it() {
    /// Goes to another site once the person has been asked.
    struct Moves(FakeSite, Arc<Mutex<bool>>);
    impl Tab for Moves {
        fn call(&mut self, method: &str, params: Value) -> Result<Value, String> {
            if *self.1.lock().unwrap() {
                self.0.host = "acme.dev.evil.example";
            }
            self.0.call(method, params)
        }
        fn events(&mut self, _: Duration) -> Vec<Value> {
            vec![]
        }
        fn close(self: Box<Self>) {}
    }
    let asked = Arc::new(Mutex::new(false));
    let mut person = tester();
    let flag = asked.clone();
    person.code = Box::new(move |_| {
        *flag.lock().unwrap() = true;
        CodeAnswer::Code(Zeroizing::new(RIGHT.into()))
    });
    let mut site = Moves(fake("/code", "/code"), asked);
    let (login, secret) = (login("acme.dev", Code::Ask), secret("pw", false));
    let result = why(run(&mut site, &login, &secret, &mut person));
    assert!(result.contains("not acme.dev"), "{result}");
    assert!(site.0.sent.is_empty());
}

#[test]
fn nothing_is_typed_once_its_stopped() {
    let mut site = fake("/code", "/code");
    let stop = Stop::default();
    let pressed = stop.clone();
    let mut person = tester();
    person.code = Box::new(move |_| {
        pressed.stop();
        CodeAnswer::Code(Zeroizing::new(RIGHT.into()))
    });
    let (login, secret) = (login("acme.dev", Code::Ask), secret("pw", false));
    let mut tab = Stoppable {
        tab: &mut site,
        stop: &stop,
    };
    assert_ne!(
        why(run(&mut tab, &login, &secret, &mut person)),
        "signed in"
    );
    assert!(site.sent.is_empty());
}

#[test]
fn in_my_chrome_a_cancel_counts_only_before_the_code_is_typed() {
    let mut site = fake("/code", "/code");
    site.in_my_chrome = true;
    let mut person = types(&[RIGHT]);
    person.cancelled = true;
    assert_eq!(sign_in(&mut site, &mut person), "gave up");
    assert!(site.sent.is_empty(), "the site would have let agents in");
}

/// Sites that check a code each in its own way, counting what they're sent.
fn serve() -> (String, Arc<Mutex<Vec<String>>>) {
    let listener = TcpListener::bind("127.0.0.1:0").unwrap();
    let site = listener.local_addr().unwrap().to_string();
    let sent = Arc::new(Mutex::new(vec![]));
    let checked = sent.clone();
    std::thread::spawn(move || {
        for stream in listener.incoming().flatten() {
            let checked = checked.clone();
            std::thread::spawn(move || answer(stream, &checked));
        }
    });
    (site, sent)
}

fn answer(mut stream: TcpStream, sent: &Mutex<Vec<String>>) -> Option<()> {
    let mut reader = BufReader::new(stream.try_clone().ok()?);
    let mut line = String::new();
    reader.read_line(&mut line).ok()?;
    let mut length = 0;
    loop {
        let mut header = String::new();
        reader.read_line(&mut header).ok()?;
        if header.trim().is_empty() {
            break;
        }
        if let Some(v) = header.to_ascii_lowercase().strip_prefix("content-length:") {
            length = v.trim().parse().ok()?;
        }
    }
    let mut body = vec![0; length];
    reader.read_exact(&mut body).ok()?;
    let body = String::from_utf8_lossy(&body).into_owned();
    let mut words = line.split_whitespace();
    let (method, path) = (words.next()?, words.next()?);
    let mut right = false;
    if method == "POST" {
        // Slower than Enter's own wait: lpm doesn't send the code twice.
        if path == "/check" {
            std::thread::sleep(ENTER_WAIT + Duration::from_secs(1));
        }
        let code = body.trim_start_matches("otp=").to_string();
        right = code == RIGHT;
        sent.lock().unwrap().push(code);
    }
    let form = |to: &str, said: &str| {
        format!(
            r#"<h1>Two-factor</h1><p>{said}</p><form method="post" action="{to}"><input name="otp" autocomplete="one-time-code"><button>Verify</button></form>"#
        )
    };
    let script = |refuse: &str| {
        format!(
            r#"<h1>Enter your code</h1><p id="say"></p><form><input name="otp" autocomplete="one-time-code"><button>Verify</button></form><script>
const box = document.querySelector("input");
document.querySelector("form").onsubmit = async (e) => {{
  e.preventDefault();
  const ok = await (await fetch("/check", {{ method: "POST", body: "otp=" + box.value }})).text();
  if (ok === "yes") location = "/home";
  else {{ {refuse} }}
}};
</script>"#
        )
    };
    let (status, headers, html) = match (method, path) {
        ("GET", "/again") => ("200 OK", String::new(), html(&form("/again", ""))),
        ("GET", "/there") => ("200 OK", String::new(), html(&form("/sent-there", ""))),
        ("POST", "/check") => (
            "200 OK",
            String::new(),
            if right { "yes" } else { "no" }.into(),
        ),
        ("POST", _) if right => ("302 Found", "Location: /home\r\n".into(), String::new()),
        ("POST", to) => (
            "200 OK",
            String::new(),
            html(&form(to, "That code is incorrect.")),
        ),
        ("GET", "/says") => (
            "200 OK",
            String::new(),
            html(&script("say.textContent = 'Invalid code, try again';")),
        ),
        ("GET", "/marks") => (
            "200 OK",
            String::new(),
            html(&script("box.setAttribute('aria-invalid', 'true');")),
        ),
        ("GET", "/empties") => ("200 OK", String::new(), html(&script("box.value = '';"))),
        _ => ("200 OK", String::new(), html("<h1>Welcome back</h1>")),
    };
    write!(
        stream,
        "HTTP/1.1 {status}\r\n{headers}Content-Type: text/html\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{html}",
        html.len()
    )
    .ok()
}

#[test]
#[ignore = "drives a real Chrome"]
fn hears_each_way_a_site_has_of_refusing_a_code() {
    for path in ["/again", "/there", "/says", "/marks", "/empties"] {
        let ((site, sent), chrome) = (serve(), chrome());
        let mut tab = tab(&chrome, &format!("http://{site}{path}"));
        let mut person = types(&["111111", "222222", RIGHT]);
        let started = Instant::now();
        let result = run(
            tab.as_mut(),
            &login(&site, Code::Ask),
            &secret("pw", false),
            &mut person,
        );
        assert_eq!(why(result), "signed in", "{path}");
        assert_eq!(*sent.lock().unwrap(), ["111111", "222222", RIGHT], "{path}");
        assert_eq!(href(tab.as_mut()), "/home", "{path}");
        assert!(
            started.elapsed() < STEP_WAIT * 3,
            "{path} took {:?}",
            started.elapsed()
        );
    }
}
