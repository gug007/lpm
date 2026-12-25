//! WebKit's own `loading`, watched the way an app watches a web view's
//! progress. It goes off when a page is done, fails or is stopped.
use crate::rt::{AppHandle, Webview};
use objc2::rc::Retained;
use objc2::runtime::{AnyObject, NSObject, NSObjectProtocol};
use objc2::{define_class, msg_send, DefinedClass, MainThreadMarker, MainThreadOnly};
use objc2_foundation::{ns_string, NSString};
use std::cell::RefCell;
use std::collections::HashMap;
use std::ffi::c_void;
use std::ptr::null_mut;
use tauri::Manager;

use super::update;

/// NSKeyValueObservingOptionNew, and ...Initial for what is loading by now.
const NOW_AND_ON: usize = 1 | 4;

thread_local! {
    /// By tab id, on the main thread: a web view holds on to none of its
    /// observers.
    static WATCHED: RefCell<HashMap<String, Retained<Observer>>> = RefCell::default();
}

struct Page {
    app: AppHandle,
    id: String,
    view: Retained<NSObject>,
}

define_class!(
    #[unsafe(super(NSObject))]
    #[thread_kind = MainThreadOnly]
    #[name = "LpmPageLoadingObserver"]
    #[ivars = Page]
    struct Observer;

    unsafe impl NSObjectProtocol for Observer {}

    impl Observer {
        #[unsafe(method(observeValueForKeyPath:ofObject:change:context:))]
        fn changed(
            &self,
            _path: Option<&NSString>,
            _object: Option<&AnyObject>,
            _change: Option<&AnyObject>,
            _context: *mut c_void,
        ) {
            let Page { app, id, view } = self.ivars();
            let loading: bool = unsafe { msg_send![&**view, isLoading] };
            update(app, id, |tab| tab.engine(loading));
        }
    }
);

impl Observer {
    fn watching(mtm: MainThreadMarker, page: Page) -> Retained<Self> {
        let this = Self::alloc(mtm).set_ivars(page);
        let this: Retained<Self> = unsafe { msg_send![super(this), init] };
        unsafe {
            let _: () = msg_send![
                &*this.ivars().view,
                addObserver: &*this,
                forKeyPath: ns_string!("loading"),
                options: NOW_AND_ON,
                context: null_mut::<c_void>(),
            ];
        }
        this
    }
}

impl Drop for Observer {
    fn drop(&mut self) {
        unsafe {
            let _: () = msg_send![
                &*self.ivars().view,
                removeObserver: &*self,
                forKeyPath: ns_string!("loading"),
            ];
        }
    }
}

pub(super) fn watch(page: &Webview) {
    let app = page.app_handle().clone();
    let id = page.label().to_string();
    let _ = page.with_webview(move |pv| {
        let view = unsafe { Retained::retain(pv.inner().cast::<NSObject>()) };
        let (Some(mtm), Some(view)) = (MainThreadMarker::new(), view) else {
            return;
        };
        let key = id.clone();
        let observer = Observer::watching(mtm, Page { app, id, view });
        let before = WATCHED.with_borrow_mut(|watched| watched.insert(key, observer));
        drop(before);
    });
}

/// Before the web view closes, so it goes with its tab.
pub(super) fn forget(page: &Webview) {
    let id = page.label().to_string();
    let _ = page.with_webview(move |_| {
        let observer = WATCHED.with_borrow_mut(|watched| watched.remove(&id));
        drop(observer);
    });
}
