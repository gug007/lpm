// The page an agent asks to open, as the card shows it, so the person can
// check the agent's reason against it. Links can carry a token of their own, so
// what looks like one in the query or after the # is left out; the names stay.
use super::site_of;

const HIDDEN: &str = "…";
/// Longer runs of letters and digits than a page's own names have.
const RANDOM: usize = 20;
const SECRETS: [&str; 16] = [
    "token", "secret", "key", "code", "sig", "auth", "session", "pass", "pwd", "otp", "ticket",
    "jwt", "cred", "saml", "invit", "magic",
];

/// "github.com/acme/app/settings?tab=keys" from the whole address.
pub(super) fn shown(url: &str) -> String {
    // A paired computer's lpm may be older than the check its address needs.
    let url: &str = &crate::agentbrowser::web_address(url).unwrap_or_else(|_| url.to_string());
    let rest = url.split_once("://").map_or(url, |(_, rest)| rest);
    let rest = &rest[rest.find(['/', '?', '#']).unwrap_or(rest.len())..];
    let (rest, after) = rest
        .split_once('#')
        .map_or((rest, None), |(r, a)| (r, Some(a)));
    let (path, query) = rest
        .split_once('?')
        .map_or((rest, None), |(p, q)| (p, Some(q)));
    let mut out = site_of(url);
    if path != "/" || query.is_some() {
        out.push_str(path);
    }
    for (mark, pairs) in [('?', query), ('#', after)] {
        if let Some(pairs) = pairs.filter(|p| !p.is_empty()) {
            out.push(mark);
            let shown: Vec<String> = pairs.split('&').map(pair).collect();
            out.push_str(&shown.join("&"));
        }
    }
    visible(&out)
}

fn pair(pair: &str) -> String {
    match pair.split_once('=') {
        Some((name, value)) if !value.is_empty() && (names_secret(name) || secret(value)) => {
            format!("{name}={HIDDEN}")
        }
        None if secret(pair) => HIDDEN.into(),
        _ => pair.into(),
    }
}

fn names_secret(name: &str) -> bool {
    let name = name.to_ascii_lowercase();
    SECRETS.iter().any(|word| name.contains(word))
}

/// A long random run, or an address in the value with a secret of its own.
fn secret(value: &str) -> bool {
    let value = urlencoding::decode(value).map_or_else(|_| value.to_string(), |v| v.into_owned());
    let random = value
        .split(|c: char| !c.is_ascii_alphanumeric() && c != '-' && c != '_')
        .any(|run| {
            run.len() >= RANDOM
                && run.bytes().any(|b| b.is_ascii_digit())
                && run.bytes().any(|b| b.is_ascii_alphabetic())
        });
    let names = value.split(['?', '&', '#']).skip(1);
    random
        || names
            .filter_map(|p| p.split_once('='))
            .any(|(name, _)| names_secret(name))
}

/// Marks that hide, or turn text around, are spelled out: an address reads as
/// what it is.
fn visible(address: &str) -> String {
    let mut out = String::with_capacity(address.len());
    for c in address.chars() {
        if c.is_ascii_graphic() || c.is_alphanumeric() || c == '…' {
            out.push(c);
        } else {
            out.push_str(&urlencoding::encode(c.encode_utf8(&mut [0; 4])));
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::shown;

    #[test]
    fn names_the_page_without_its_scheme() {
        for (url, want) in [
            ("https://github.com", "github.com"),
            ("https://github.com/", "github.com"),
            (
                "https://GitHub.com/acme/App/settings/secrets/actions",
                "github.com/acme/App/settings/secrets/actions",
            ),
            (
                "https://github.com/acme/app/issues?q=is%3Aopen&state=all#top",
                "github.com/acme/app/issues?q=is%3Aopen&state=all#top",
            ),
            ("http://localhost:3000/?tab=2", "localhost:3000/?tab=2"),
        ] {
            assert_eq!(shown(url), want);
        }
    }

    #[test]
    fn leaves_out_what_could_sign_someone_in() {
        for (url, want) in [
            ("https://dev:hunter2@acme.dev/in", "acme.dev/in"),
            (
                "https://acme.dev/in?token=abc&next=/billing",
                "acme.dev/in?token=…&next=/billing",
            ),
            (
                "https://acme.dev/cb#access_token=abc",
                "acme.dev/cb#access_token=…",
            ),
            (
                "https://acme.dev/in?t=9f86d081884c7d659a2feaa0c55ad015",
                "acme.dev/in?t=…",
            ),
            (
                "https://acme.dev/in?next=https%3A%2F%2Fapp.dev%2Fcb%3Ftoken%3Dabc",
                "acme.dev/in?next=…",
            ),
            ("https://acme.dev/in?9f86d081884c7d659a2f", "acme.dev/in?…"),
        ] {
            assert_eq!(shown(url), want);
        }
    }

    #[test]
    fn names_the_site_chrome_opens() {
        for (url, want) in [
            (
                "https://evil.example\\@github.com/login",
                "evil.example/@github.com/login",
            ),
            ("https://g\u{456}thub.com/login", "xn--gthub-n2e.com/login"),
            (
                "https://github.com\u{3002}evil.example/",
                "github.com.evil.example",
            ),
        ] {
            assert_eq!(shown(url), want);
        }
    }

    #[test]
    fn spells_out_marks_that_would_disguise_it() {
        assert_eq!(shown("https://acme.dev/a\u{202e}b"), "acme.dev/a%E2%80%AEb");
    }
}
