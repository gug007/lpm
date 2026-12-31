//! WebView2 says how each load ended, and shows a page of its own for a failed
//! one, which stays for all it alone can tell of.
use crate::rt::Webview;
use tauri::Manager;
use webview2_com::Microsoft::Web::WebView2::Win32::{
    COREWEBVIEW2_WEB_ERROR_STATUS, COREWEBVIEW2_WEB_ERROR_STATUS_CANNOT_CONNECT,
    COREWEBVIEW2_WEB_ERROR_STATUS_CONNECTION_RESET, COREWEBVIEW2_WEB_ERROR_STATUS_DISCONNECTED,
    COREWEBVIEW2_WEB_ERROR_STATUS_HOST_NAME_NOT_RESOLVED,
    COREWEBVIEW2_WEB_ERROR_STATUS_SERVER_UNREACHABLE, COREWEBVIEW2_WEB_ERROR_STATUS_TIMEOUT,
};
use webview2_com::{take_pwstr, NavigationCompletedEventHandler};
use windows_core::{BOOL, PWSTR};

use super::{tell, Reason};

fn reason_for(status: COREWEBVIEW2_WEB_ERROR_STATUS) -> Option<Reason> {
    match status {
        COREWEBVIEW2_WEB_ERROR_STATUS_HOST_NAME_NOT_RESOLVED => Some(Reason::Name),
        COREWEBVIEW2_WEB_ERROR_STATUS_CANNOT_CONNECT
        | COREWEBVIEW2_WEB_ERROR_STATUS_CONNECTION_RESET
        | COREWEBVIEW2_WEB_ERROR_STATUS_SERVER_UNREACHABLE => Some(Reason::NoAnswer),
        COREWEBVIEW2_WEB_ERROR_STATUS_TIMEOUT => Some(Reason::TimedOut),
        COREWEBVIEW2_WEB_ERROR_STATUS_DISCONNECTED => Some(Reason::Offline),
        _ => None,
    }
}

pub(super) fn watch(page: &Webview) {
    let app = page.app_handle().clone();
    let id = page.label().to_string();
    let _ = page.with_webview(move |pv| unsafe {
        let Ok(core) = pv.controller().CoreWebView2() else {
            return;
        };
        let ended = NavigationCompletedEventHandler::create(Box::new(move |core, args| {
            let (Some(core), Some(args)) = (core, args) else {
                return Ok(());
            };
            let mut success = BOOL::default();
            args.IsSuccess(&mut success)?;
            let mut status = COREWEBVIEW2_WEB_ERROR_STATUS::default();
            args.WebErrorStatus(&mut status)?;
            if let Some(reason) = reason_for(status).filter(|_| !success.as_bool()) {
                let mut url = PWSTR::null();
                core.Source(&mut url)?;
                tell(&app, &id, &take_pwstr(url), reason, "");
            }
            Ok(())
        }));
        let _ = core.add_NavigationCompleted(&ended, &mut 0);
    });
}
