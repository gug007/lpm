//! WebView2's own way clears a whole profile, so the page's DevTools are asked
//! for the one site, and to load it again past the cache.
use crate::rt::Webview;
use std::sync::mpsc::Sender;
use webview2_com::CallDevToolsProtocolMethodCompletedHandler;
use windows_core::HSTRING;

type Done = Sender<Result<(), String>>;

pub(super) fn clear(page: &Webview, origin: String, done: Done) {
    let params = serde_json::json!({ "origin": origin, "storageTypes": "all" });
    ask(page, "Storage.clearDataForOrigin", params, done);
}

pub(in crate::browser) fn reload_past_cache(page: &Webview) -> Result<(), String> {
    let (done, told) = std::sync::mpsc::channel();
    ask(
        page,
        "Page.reload",
        serde_json::json!({ "ignoreCache": true }),
        done,
    );
    told.recv_timeout(super::WAIT)
        .map_err(|_| "The web view didn't answer.".to_string())?
}

fn ask(page: &Webview, method: &'static str, params: serde_json::Value, done: Done) {
    let refused = done.clone();
    let asked = page.with_webview(move |pv| unsafe {
        let Ok(core) = pv.controller().CoreWebView2() else {
            let _ = done.send(Err("The page is gone.".into()));
            return;
        };
        let failed = done.clone();
        let handler =
            CallDevToolsProtocolMethodCompletedHandler::create(Box::new(move |result, _json| {
                let _ = done.send(result.map_err(|e| e.to_string()));
                Ok(())
            }));
        let (method, params) = (HSTRING::from(method), HSTRING::from(params.to_string()));
        if let Err(err) = core.CallDevToolsProtocolMethod(&method, &params, &handler) {
            let _ = failed.send(Err(err.to_string()));
        }
    });
    if let Err(err) = asked {
        let _ = refused.send(Err(err.to_string()));
    }
}
