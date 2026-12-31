// An app that signs in through another site's login: the person signed in to it
// with "Continue with Google" (or GitHub, or a company's sign-in page) and lpm
// keeps a login for that site, so agents asking for the app get that login, and
// lpm goes through the app's button to use it (fill_provider.rs).
use super::{find, lock, Found};

/// The person signed in to `asked` themselves, the tab going through `went`
/// (hosts, in order). When it went out to a site the project keeps a login for
/// and came back, that login signs in to `asked` from now on.
pub(crate) fn round_trip(project: &str, asked: &str, went: &[String]) {
    let Some(back) = went.iter().rposition(|h| h == asked) else {
        return;
    };
    let through = went[..back]
        .iter()
        .rev()
        .filter(|h| *h != asked)
        .find_map(|host| find(project, host).filter(|f| f.login.site == *host));
    if let Some(through) = through {
        link(project, asked, &through);
    }
}

/// `through` signs in to `asked` from now on, unless `asked` keeps a login of
/// its own. It takes over from a login `asked` was linked to before.
pub(crate) fn link(project: &str, asked: &str, through: &Found) {
    if through.login.site == asked {
        return;
    }
    match find(project, asked) {
        Some(now) if now.login.id == through.login.id || now.login.site == asked => {}
        before => {
            if let Some(before) = before {
                let _ = set_asks(&before, asked, false);
            }
            let _ = set_asks(through, asked, true);
        }
    }
}

fn set_asks(found: &Found, host: &str, on: bool) -> Result<(), String> {
    let place = found.place();
    let _held = lock();
    let mut logins = place.logins();
    let login = logins
        .iter_mut()
        .find(|l| l.id == found.login.id)
        .ok_or("that login is gone")?;
    login.asks.retain(|h| h != host);
    if on {
        login.asks.push(host.to_string());
    }
    place.write_logins(logins)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::logins::{save, Code, NewLogin, Rule, Share};
    use zeroize::Zeroizing;

    fn login(site: &str, username: &str) -> NewLogin {
        NewLogin {
            site: site.into(),
            asks: Vec::new(),
            username: username.into(),
            password: Zeroizing::new("s3cret!".into()),
            item: None,
            totp: None,
            code: Code::None,
            rule: Rule::Ask,
            share: Share::Only,
        }
    }

    fn went(hosts: &[&str]) -> Vec<String> {
        hosts.iter().map(|h| h.to_string()).collect()
    }

    #[test]
    #[ignore = "sets LPM_DIR for the whole process: run it alone"]
    fn an_app_signed_in_to_through_a_provider_gets_its_login() {
        let dir = std::env::temp_dir().join(format!("lpm-linked-{}", uuid::Uuid::new_v4()));
        std::fs::create_dir_all(&dir).unwrap();
        unsafe { std::env::set_var(crate::config::DIR_ENV, &dir) };

        save("shop", login("accounts.google.com", "dev@gmail.com")).unwrap();
        save("shop", login("github.com", "dev")).unwrap();

        round_trip("shop", "notes.acme.dev", &went(&["accounts.google.com"]));
        assert!(
            find("shop", "notes.acme.dev").is_none(),
            "never came back to the app"
        );

        round_trip(
            "shop",
            "notes.acme.dev",
            &went(&[
                "notes.acme.dev",
                "github.com",
                "accounts.google.com",
                "notes.acme.dev",
            ]),
        );
        let found = find("shop", "notes.acme.dev").expect("linked");
        assert_eq!(
            found.login.site, "accounts.google.com",
            "the last one before coming back"
        );

        let github = find("shop", "github.com").unwrap();
        link("shop", "notes.acme.dev", &github);
        assert_eq!(
            find("shop", "notes.acme.dev").unwrap().login.site,
            "github.com"
        );
        assert!(
            find("shop", "accounts.google.com")
                .unwrap()
                .login
                .asks
                .is_empty(),
            "moved off the login it was linked to before"
        );

        save("shop", login("notes.acme.dev", "dev@acme.dev")).unwrap();
        assert_eq!(
            find("shop", "notes.acme.dev").unwrap().login.site,
            "notes.acme.dev",
            "its own login comes first"
        );
        assert!(
            find("docs", "notes.acme.dev").is_none(),
            "another project's"
        );

        let _ = std::fs::remove_dir_all(&dir);
    }
}
