// What lpm sees of a page while it signs in (fill.js's "probe"), and what that
// says about where the sign-in stands.
use serde::Deserialize;
use std::net::IpAddr;

/// Addresses of a sign-in, as the health check reads them too.
const SIGN_IN_PATHS: [&str; 8] = [
    "login", "log-in", "signin", "sign-in", "sign_in", "/auth", "/sso", "/session",
];
/// A second step's addresses. A signed-in page can have them too
/// ("/settings/2fa"), so they count only right after lpm typed.
const STEP_PATHS: [&str; 5] = ["challenge", "two-factor", "two_factor", "2fa", "mfa"];

#[derive(Deserialize, Default, Clone, PartialEq)]
pub(super) struct Page {
    pub host: String,
    pub href: String,
    /// When the page's document began: a page loaded again at the same
    /// address is another.
    #[serde(default)]
    pub doc: f64,
    #[serde(default)]
    pub ready: String,
    pub user: bool,
    pub filled: String,
    pub pass: bool,
    pub code: bool,
    /// The code field has something in it.
    #[serde(default)]
    pub coded: bool,
    /// It says a code was wrong.
    #[serde(default)]
    pub wrong: bool,
    pub captcha: bool,
    /// Words asking the person to approve the sign-in somewhere else.
    #[serde(default)]
    pub waits: bool,
    /// Google's "This browser or app may not be secure".
    #[serde(default)]
    pub blocked: bool,
}

impl Page {
    pub fn any_field(&self) -> bool {
        self.user || self.pass || self.code
    }

    pub fn moved_on_from(&self, before: &Page) -> bool {
        self.href != before.href
            || self.doc != before.doc
            || (self.user, self.pass, self.code) != (before.user, before.pass, before.code)
    }

    /// The same page of the site, whatever its query says.
    pub fn same_address(&self, other: &Page) -> bool {
        self.host == other.host && self.bare_path() == other.bare_path()
    }

    fn bare_path(&self) -> String {
        let path = self.path();
        let end = path.find(['?', '#']).unwrap_or(path.len());
        path[..end].trim_end_matches('/').to_string()
    }

    fn path(&self) -> String {
        self.href
            .split_once("://")
            .and_then(|(_, rest)| rest.find('/').map(|at| rest[at..].to_ascii_lowercase()))
            .unwrap_or_default()
    }

    /// Unencrypted on its way to a site on the internet, where anyone in between
    /// could read what's typed or have served the page. This computer, and the
    /// names and addresses of a network of one's own, have no https to use.
    pub fn read_by_others(&self) -> bool {
        const OWN: [&str; 6] = [
            ".localhost",
            ".test",
            ".local",
            ".internal",
            ".lan",
            ".home.arpa",
        ];
        if !self.href.starts_with("http://") {
            return false;
        }
        let host = self.host.rsplit_once(':').map_or(&*self.host, |(h, port)| {
            match port.bytes().all(|b| b.is_ascii_digit()) {
                true => h,
                false => &self.host,
            }
        });
        let own = match host.trim_matches(['[', ']']).parse::<IpAddr>() {
            Ok(IpAddr::V4(ip)) => ip.is_loopback() || ip.is_private() || ip.is_link_local(),
            Ok(IpAddr::V6(ip)) => {
                ip.is_loopback() || ip.is_unique_local() || ip.is_unicast_link_local()
            }
            Err(_) => !host.contains('.') || OWN.iter().any(|name| host.ends_with(name)),
        };
        !own
    }

    pub fn sign_in_path(&self) -> bool {
        let path = self.path();
        SIGN_IN_PATHS.iter().any(|word| path.contains(word))
    }

    /// Asks to sign in where `ended`, the page lpm's sign-in ended on, didn't.
    pub fn signed_out_next_to(&self, ended: &Page) -> bool {
        (self.pass && !ended.pass)
            || (self.code && !ended.code)
            || (self.sign_in_path() && !ended.sign_in_path())
    }

    /// A site's own page with nothing on it to sign in with: no field, no
    /// sign-in address, captcha or words waiting on the person. Chrome's page
    /// for a site it couldn't reach isn't one.
    pub fn looks_signed_in(&self) -> bool {
        let web = self.href.starts_with("https://") || self.href.starts_with("http://");
        web && !self.any_field() && !self.captcha && !self.blocked && !self.mid_sign_in()
    }

    /// Nothing left to type, but not signed in yet: the site waits for the
    /// person, on their phone, a security key or a choice in the page.
    pub fn mid_sign_in(&self) -> bool {
        let path = self.path();
        self.waits || self.sign_in_path() || STEP_PATHS.iter().any(|word| path.contains(word))
    }
}

#[cfg(test)]
mod tests {
    use super::Page;

    fn at(href: &str) -> Page {
        let (_, rest) = href.split_once("://").unwrap();
        Page {
            host: rest.split('/').next().unwrap().to_string(),
            href: href.to_string(),
            ..Page::default()
        }
    }

    #[test]
    fn a_password_goes_unencrypted_only_to_a_network_of_ones_own() {
        for own in [
            "https://acme.dev/login",
            "https://acme.dev:8443/login",
            "http://localhost:3000/login",
            "http://127.0.0.1:3000/login",
            "http://[::1]:3000/login",
            "http://192.168.1.10/login",
            "http://10.0.0.4:8080/login",
            "http://shop.test/login",
            "http://shop.localhost:3000/login",
            "http://nas.local/login",
            "http://nas/login",
        ] {
            assert!(!at(own).read_by_others(), "{own}");
        }
        for open in [
            "http://acme.dev/login",
            "http://acme.dev:8080/login",
            "http://127.0.0.1.evil.example/login",
            "http://localhost.evil.example/login",
            "http://8.8.8.8/login",
            "http://[2001:db8::1]:80/login",
        ] {
            assert!(at(open).read_by_others(), "{open}");
        }
    }

    #[test]
    fn tells_a_page_that_asks_again_from_one_that_doesnt() {
        let home = at("https://acme.dev/home");
        let mut form = at("https://acme.dev/home");
        form.pass = true;
        assert!(form.signed_out_next_to(&home));
        assert!(at("https://acme.dev/login").signed_out_next_to(&home));
        assert!(!home.signed_out_next_to(&home));
        assert!(
            !form.signed_out_next_to(&form),
            "a signed-in page can have a password field, as its settings do"
        );
    }

    #[test]
    fn a_page_with_nothing_to_sign_in_with_looks_signed_in() {
        assert!(at("https://acme.dev/home").looks_signed_in());
        let mut form = at("https://acme.dev/home");
        form.pass = true;
        assert!(!form.looks_signed_in());
        let mut captcha = at("https://acme.dev/home");
        captcha.captcha = true;
        assert!(
            !captcha.looks_signed_in(),
            "a challenge page isn't the site yet"
        );
        assert!(!at("https://acme.dev/login?next=/").looks_signed_in());
        assert!(!at("https://acme.dev/account/2fa").looks_signed_in());
        assert!(
            !at("chrome-error://chromewebdata/").looks_signed_in(),
            "Chrome couldn't reach the site"
        );
    }
}
