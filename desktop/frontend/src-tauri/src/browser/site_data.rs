//! Clears what one site keeps in the browser tabs: cookies, storage and cache.
//! The tabs share the web view's own store with lpm's windows, whose addresses
//! aren't http ones, so they're no site's. The agent browser keeps its own.
use crate::rt::{AppHandle, Webview};
use std::sync::mpsc::{self, Sender};
use std::time::Duration;
use tauri::Manager;

#[cfg(target_os = "macos")]
mod macos;
#[cfg(windows)]
pub(super) mod windows;

const WAIT: Duration = Duration::from_secs(10);

/// What only the page itself can empty: its session storage on an older system,
/// and everything of a site WebKit keeps no record of, such as shop.localhost.
const EMPTY_PAGE: &str = "(() => {
  const safely = (run) => { try { run(); } catch {} };
  const each = (list, run) => list.then((all) => all.forEach(run)).catch(() => {});
  safely(() => localStorage.clear());
  safely(() => sessionStorage.clear());
  safely(() => each(indexedDB.databases(), (db) => indexedDB.deleteDatabase(db.name)));
  safely(() => each(caches.keys(), (key) => caches.delete(key)));
  safely(() => each(navigator.serviceWorker.getRegistrations(), (worker) => worker.unregister()));
})()";

/// Clears the data of the site the tab shows and no other's. The page stays as
/// it was drawn until it's loaded again.
#[tauri::command(async)]
pub fn clear_site_data(app: AppHandle, id: String) -> Result<(), String> {
    let page = app.get_webview(&id).ok_or("No page is open.")?;
    let site = page.url().map_err(|e| e.to_string())?;
    if !matches!(site.scheme(), "http" | "https") {
        return Err("This page isn't a website.".into());
    }
    page.eval(EMPTY_PAGE).map_err(|e| e.to_string())?;
    let (done, told) = mpsc::channel();
    clear(&page, &site, done);
    told.recv_timeout(WAIT)
        .map_err(|_| "The web view didn't answer.".to_string())?
}

fn clear(page: &Webview, site: &tauri::Url, done: Sender<Result<(), String>>) {
    #[cfg(target_os = "macos")]
    macos::clear(page, site.host_str().unwrap_or_default().to_string(), done);
    #[cfg(windows)]
    windows::clear(page, site.origin().ascii_serialization(), done);
    #[cfg(not(any(target_os = "macos", windows)))]
    {
        let _ = (page, site);
        let _ = done.send(Err("The web view can't clear one site here.".into()));
    }
}

#[cfg_attr(not(target_os = "macos"), allow(dead_code))]
fn same_host(a: &str, b: &str) -> bool {
    let bare = |name: &str| name.trim_matches(['[', ']']).to_ascii_lowercase();
    !a.is_empty() && bare(a) == bare(b)
}

#[cfg_attr(not(target_os = "macos"), allow(dead_code))]
fn under(domain: &str, host: &str) -> bool {
    !domain.is_empty()
        && host
            .to_ascii_lowercase()
            .strip_suffix(&domain.to_ascii_lowercase())
            .is_some_and(|rest| rest.ends_with('.'))
}

/// Whether the site at `host` gets a cookie of `domain`, which starts with a dot
/// when it's for the domain's other hosts too.
#[cfg_attr(not(target_os = "macos"), allow(dead_code))]
fn gets_cookie(domain: &str, host: &str) -> bool {
    match domain.strip_prefix('.') {
        Some(shared) => same_host(shared, host) || under(shared, host),
        None => same_host(domain, host),
    }
}

/// The record a site at `host` is kept under, out of those there are: its own, or
/// the nearest parent's. To each shop.localhost, plain localhost is another site.
#[cfg_attr(not(target_os = "macos"), allow(dead_code))]
fn record_of(host: &str, names: &[String]) -> Option<usize> {
    (0..names.len())
        .filter(|at| {
            let name = &names[*at];
            same_host(name, host) || (name != "localhost" && under(name, host))
        })
        .max_by_key(|at| names[*at].len())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn record<'a>(host: &str, names: &[&'a str]) -> Option<&'a str> {
        let owned: Vec<String> = names.iter().map(|n| n.to_string()).collect();
        record_of(host, &owned).map(|at| names[at])
    }

    #[test]
    fn a_site_is_kept_under_its_own_name_or_its_parents() {
        let names = ["localhost", "127.0.0.1", "acme.example", "cme.example"];
        assert_eq!(record("localhost", &names), Some("localhost"));
        assert_eq!(record("app.ACME.example", &names), Some("acme.example"));
        assert_eq!(record("127.0.0.1", &names), Some("127.0.0.1"));
        assert_eq!(record("other.example", &names), None);
    }

    #[test]
    fn another_site_with_a_like_name_is_left_alone() {
        assert_eq!(record("notacme.example", &["acme.example", ""]), None);
        assert_eq!(record("acme.example", &["app.acme.example"]), None);
        assert_eq!(record("[::1]", &["::1"]), Some("::1"));
        assert_eq!(record("shop.localhost", &["localhost"]), None);
        assert_eq!(record("localhost", &["shop.localhost"]), None);
    }

    #[test]
    fn cookies_go_by_who_gets_them() {
        assert!(gets_cookie("shop.localhost", "shop.localhost"));
        assert!(!gets_cookie("localhost", "shop.localhost"));
        assert!(gets_cookie(".acme.example", "app.acme.example"));
        assert!(gets_cookie(".acme.example", "acme.example"));
        assert!(!gets_cookie("acme.example", "app.acme.example"));
        assert!(!gets_cookie("", "acme.example"));
    }
}
