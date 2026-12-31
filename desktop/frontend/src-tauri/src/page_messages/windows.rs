//! WebView2 has one way for a page to post to the app that shows it, and Tauri
//! listens on it too. Tauri reads only messages that are strings, so the page
//! sends an object with the channel's name as its field.
use crate::rt::Webview;
use webview2_com::{take_pwstr, WebMessageReceivedEventHandler};
use windows_core::PWSTR;

type Heard = Box<dyn Fn(usize, &dyn Fn() -> String) + Send>;

pub(super) fn listen(page: &Webview, channel: &'static str, heard: Heard) {
    let start = format!("{{\"{channel}\":");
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
            // Tauri's own messages and the other channels' come by here too.
            if body.starts_with(&start) {
                heard(body.encode_utf16().count(), &|| body.clone());
            }
            Ok(())
        }));
        let _ = core.add_WebMessageReceived(&handler, &mut 0);
    });
}
