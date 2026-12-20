// What lpm types, on a page made up by the test, with no browser.
use super::tests::{login, secret, tester};
use super::*;
use crate::logins::Code;

const PASSWORD: &str = "c0rrect-horse-battery";

/// A password form at `href` that answers lpm's script and keeps what it's sent.
struct FakeTab {
    href: &'static str,
    typed: Vec<String>,
}

impl Tab for FakeTab {
    fn call(&mut self, method: &str, params: Value) -> Result<Value, String> {
        if method == "Input.insertText" {
            self.typed.push(params["text"].as_str().unwrap().into());
        }
        let expression = params["expression"].as_str().unwrap_or_default();
        let value = if expression.contains("(\"probe\", ") {
            let (_, rest) = self.href.split_once("://").unwrap();
            json!({
                "host": rest.split('/').next(), "href": self.href, "ready": "complete",
                "user": false, "filled": "", "pass": self.typed.is_empty(), "code": false,
                "captcha": false,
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
}

fn sign_in(href: &'static str) -> (Vec<String>, Option<String>) {
    let (login, secret) = (login("acme.dev", Code::None), secret(PASSWORD, false));
    let mut tab = FakeTab {
        href,
        typed: vec![],
    };
    let why = match run(&mut tab, &login, &secret, &mut tester()) {
        Err(Failure::Reason(why)) => Some(why),
        _ => None,
    };
    (tab.typed, why)
}

#[test]
fn a_password_is_typed_only_on_its_own_site_over_https() {
    assert_eq!(sign_in("https://acme.dev/in").0, [PASSWORD]);
    let (typed, why) = sign_in("http://acme.dev/in");
    assert!(typed.is_empty(), "{typed:?}");
    assert!(
        why.as_deref()
            .is_some_and(|why| why.contains("isn't secure")),
        "{why:?}"
    );
    let (typed, why) = sign_in("https://acme.dev.evil.example/in");
    assert!(typed.is_empty(), "{typed:?}");
    assert!(
        why.as_deref()
            .is_some_and(|why| why.contains("not acme.dev")),
        "{why:?}"
    );
}
