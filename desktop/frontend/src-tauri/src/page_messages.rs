//! What lpm's own scripts in a page post to lpm: the page's errors
//! (browser_errors.rs), a shortcut the page left alone (browser_keys.rs). The
//! pages' webviews stay out of every capability, so each script has a channel
//! that carries nothing but its messages. The page could post on one itself:
//! whoever listens treats what arrives as untrusted.
use crate::rt::Webview;

#[cfg(target_os = "macos")]
mod macos;
#[cfg(windows)]
mod windows;

/// Which of the page's frames are heard.
#[derive(Clone, Copy, PartialEq)]
#[cfg_attr(target_os = "linux", allow(dead_code))]
pub(crate) enum From {
    Page,
    /// Where the engine tells frames apart; WebView2 hears only the page's own.
    AnyFrame,
}

/// Calls `heard` with each message on `channel`: its length in UTF-16 units, as
/// both engines count, and a way to read it that copies it only then.
#[cfg_attr(not(target_os = "macos"), allow(unused_variables))]
pub(crate) fn listen(
    page: &Webview,
    channel: &'static str,
    from: From,
    heard: impl Fn(usize, &dyn Fn() -> String) + Send + 'static,
) {
    #[cfg(target_os = "macos")]
    macos::listen(page, channel, from, Box::new(heard));
    #[cfg(windows)]
    windows::listen(page, channel, Box::new(heard));
}
