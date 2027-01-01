//! WebKit keeps a site's data in a record named after its registered domain,
//! every subdomain and port in one. Only http sites have them.
use super::{gets_cookie, record_of};
use crate::rt::Webview;
use block2::RcBlock;
use objc2::rc::Retained;
use objc2::runtime::AnyObject;
use objc2::{class, msg_send};
use objc2_foundation::{NSArray, NSString};
use std::ptr::null_mut;
use std::sync::mpsc::Sender;

type Done = Sender<Result<(), String>>;

pub(super) fn clear(page: &Webview, host: String, done: Done) {
    let refused = done.clone();
    let asked = page.with_webview(move |pv| unsafe {
        let view: *mut AnyObject = pv.inner().cast();
        if view.is_null() {
            return;
        }
        let config: Retained<AnyObject> = msg_send![view, configuration];
        let store: Retained<AnyObject> = msg_send![&*config, websiteDataStore];
        let kinds: Retained<AnyObject> =
            msg_send![class!(WKWebsiteDataStore), allWebsiteDataTypes];
        let (kept, every) = (store.clone(), kinds.clone());
        let found = RcBlock::new(move |records: *mut NSArray<AnyObject>| {
            let records: Vec<_> = records.as_ref().map_or_else(Vec::new, |all| all.to_vec());
            let names: Vec<String> = records
                .iter()
                .map(|record| {
                    let name: Retained<NSString> = msg_send![&**record, displayName];
                    name.to_string()
                })
                .collect();
            let Some(at) = record_of(&host, &names) else {
                return clear_cookies(&kept, host.clone(), done.clone());
            };
            let mine = NSArray::from_retained_slice(&records[at..=at]);
            let done = done.clone();
            let cleared = RcBlock::new(move || {
                let _ = done.send(Ok(()));
            });
            let _: () = msg_send![&*kept, removeDataOfTypes: &*every, forDataRecords: &*mine, completionHandler: &*cleared];
        });
        let _: () =
            msg_send![&*store, fetchDataRecordsOfTypes: &*kinds, completionHandler: &*found];
    });
    if let Err(err) = asked {
        let _ = refused.send(Err(err.to_string()));
    }
}

/// A site without a record still has its cookies in the store.
unsafe fn clear_cookies(store: &AnyObject, host: String, done: Done) {
    let jar: Retained<AnyObject> = msg_send![store, httpCookieStore];
    let held = jar.clone();
    let found = RcBlock::new(move |cookies: *mut NSArray<AnyObject>| {
        for cookie in cookies.as_ref().map_or_else(Vec::new, |all| all.to_vec()) {
            let domain: Retained<NSString> = msg_send![&*cookie, domain];
            if gets_cookie(&domain.to_string(), &host) {
                let _: () = msg_send![&*held, deleteCookie: &*cookie, completionHandler: null_mut::<block2::Block<dyn Fn()>>()];
            }
        }
        // Answered once those before it are gone.
        let done = done.clone();
        let gone = RcBlock::new(move |_: *mut NSArray<AnyObject>| {
            let _ = done.send(Ok(()));
        });
        let _: () = msg_send![&*held, getAllCookies: &*gone];
    });
    let _: () = msg_send![&*jar, getAllCookies: &*found];
}
