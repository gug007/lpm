//! wry's own navigation delegate has no method for a load that failed, and a web
//! view takes only one delegate, so its class is given one. WebKit looks up what
//! a delegate answers to when it's set, so each tab's is set again after.
use crate::rt::{AppHandle, Webview};
use objc2::ffi::class_addMethod;
use objc2::runtime::{AnyClass, AnyObject, Imp, Sel};
use objc2::{msg_send, sel};
use objc2_foundation::{ns_string, NSDictionary, NSError, NSString, NSURL};
use std::cell::RefCell;
use std::collections::HashMap;
use tauri::Manager;

use super::{tell, Reason};

thread_local! {
    /// The tab each web view belongs to, by its address, on the main thread.
    static TABS: RefCell<HashMap<usize, (AppHandle, String)>> = RefCell::default();
}

/// None for a load that was called off, by the user or for a download.
fn reason_for(domain: &str, code: isize) -> Option<Reason> {
    Some(match (domain, code) {
        ("NSURLErrorDomain", -999) | ("WebKitErrorDomain", 102 | 204) => return None,
        ("NSURLErrorDomain", -1003 | -1006) => Reason::Name,
        ("NSURLErrorDomain", -1004 | -1005) => Reason::NoAnswer,
        ("NSURLErrorDomain", -1001) => Reason::TimedOut,
        ("NSURLErrorDomain", -1204..=-1201) => Reason::Certificate,
        ("NSURLErrorDomain", -1200) => Reason::Insecure,
        ("NSURLErrorDomain", -1009 | -1020..=-1018) => Reason::Offline,
        _ => Reason::Other,
    })
}

/// The address that failed. macOS 27 leaves out the one in plain text.
fn failing_url(info: &NSDictionary<NSString, AnyObject>) -> Option<String> {
    let of = |key| info.objectForKey(key);
    of(ns_string!("NSErrorFailingURLKey"))
        .and_then(|url| url.downcast::<NSURL>().ok())
        .and_then(|url| url.absoluteString())
        .or_else(|| {
            of(ns_string!("NSErrorFailingURLStringKey"))?
                .downcast()
                .ok()
        })
        .map(|url| url.to_string())
}

extern "C-unwind" fn did_fail(
    _delegate: *mut AnyObject,
    _method: Sel,
    view: *mut AnyObject,
    _navigation: *mut AnyObject,
    error: *mut NSError,
) {
    let Some(error) = (unsafe { error.as_ref() }) else {
        return;
    };
    let tab = TABS.with_borrow(|tabs| tabs.get(&(view as usize)).cloned());
    let (Some((app, id)), Some(reason)) =
        (tab, reason_for(&error.domain().to_string(), error.code()))
    else {
        return;
    };
    let url = failing_url(&error.userInfo()).unwrap_or_default();
    let message = error.localizedDescription().to_string();
    tell(&app, &id, &url, reason, &message);
}

pub(super) fn watch(page: &Webview) {
    let app = page.app_handle().clone();
    let id = page.label().to_string();
    let _ = page.with_webview(move |pv| unsafe {
        let view: *mut AnyObject = pv.inner().cast();
        if view.is_null() {
            return;
        }
        let delegate: *mut AnyObject = msg_send![view, navigationDelegate];
        let Some(own) = delegate.as_ref() else {
            return;
        };
        let class: *const AnyClass = own.class();
        // Adds it once: the class turns away a method it has.
        class_addMethod(
            class.cast_mut(),
            sel!(webView:didFailProvisionalNavigation:withError:),
            std::mem::transmute::<
                extern "C-unwind" fn(
                    *mut AnyObject,
                    Sel,
                    *mut AnyObject,
                    *mut AnyObject,
                    *mut NSError,
                ),
                Imp,
            >(did_fail),
            c"v@:@@@".as_ptr(),
        );
        TABS.with_borrow_mut(|tabs| tabs.insert(view as usize, (app, id)));
        let _: () = msg_send![view, setNavigationDelegate: std::ptr::null_mut::<AnyObject>()];
        let _: () = msg_send![view, setNavigationDelegate: delegate];
    });
}

pub(super) fn forget(page: &Webview) {
    let _ = page.with_webview(|pv| {
        let view = pv.inner() as usize;
        TABS.with_borrow_mut(|tabs| tabs.remove(&view));
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn finds_the_address_that_failed_however_it_is_given() {
        let text = NSString::from_str("https://nope.invalid/");
        let url = NSURL::URLWithString(&text).unwrap();
        let info = |key: &NSString, value: &AnyObject| {
            NSDictionary::<NSString, AnyObject>::from_slices(&[key], &[value])
        };
        let found = Some("https://nope.invalid/".to_string());
        assert_eq!(
            failing_url(&info(ns_string!("NSErrorFailingURLKey"), &url)),
            found
        );
        assert_eq!(
            failing_url(&info(ns_string!("NSErrorFailingURLStringKey"), &text)),
            found
        );
        assert_eq!(failing_url(&NSDictionary::new()), None);
    }

    #[test]
    fn says_why_and_leaves_out_what_was_called_off() {
        let url = |code| reason_for("NSURLErrorDomain", code);
        assert_eq!(url(-1003), Some(Reason::Name));
        assert_eq!(url(-1004), Some(Reason::NoAnswer));
        assert_eq!(url(-1001), Some(Reason::TimedOut));
        assert_eq!(url(-1202), Some(Reason::Certificate));
        assert_eq!(url(-1200), Some(Reason::Insecure));
        assert_eq!(url(-1009), Some(Reason::Offline));
        assert_eq!(url(-1007), Some(Reason::Other));
        assert_eq!(url(-999), None);
        assert_eq!(reason_for("WebKitErrorDomain", 102), None);
        assert_eq!(reason_for("WebKitErrorDomain", 103), Some(Reason::Other));
    }
}
