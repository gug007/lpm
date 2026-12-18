//! WebView2 has one way for a page to post to the app that shows it, and Tauri
//! listens on it too. Tauri reads only messages that are strings, so the page
//! sends an object, which only this listener reads.
use crate::rt::{AppHandle, Webview};
use tauri::Manager;
use webview2_com::{take_pwstr, WebMessageReceivedEventHandler};
use windows_core::PWSTR;

use super::received;

pub(super) fn listen(page: &Webview) {
    let app: AppHandle = page.app_handle().clone();
    let id = page.label().to_string();
    let _ = page.with_webview(move |pv| unsafe {
        let Ok(core) = pv.controller().CoreWebView2() else {
            return;
        };
        let handler = WebMessageReceivedEventHandler::create(Box::new(move |_, args| {
            let Some(args) = args else {
                return Ok(());
            };
            let mut body = PWSTR::null();
            args.WebMessageAsJson(&mut body)?;
            let body = take_pwstr(body);
            // Tauri's own messages come by here too.
            if body.starts_with('{') {
                received(&app, &id, body.encode_utf16().count(), || body);
            }
            Ok(())
        }));
        let _ = core.add_WebMessageReceived(&handler, &mut 0);
    });
}
