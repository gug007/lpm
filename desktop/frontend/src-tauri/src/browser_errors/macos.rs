//! WebKit's own way for a page to post to the app that shows it, under a name
//! used for nothing else.
use crate::rt::{AppHandle, Webview};
use objc2::rc::Retained;
use objc2::runtime::{NSObject, NSObjectProtocol, ProtocolObject};
use objc2::{define_class, msg_send, DefinedClass, MainThreadMarker, MainThreadOnly};
use objc2_foundation::NSString;
use objc2_web_kit::{WKScriptMessage, WKScriptMessageHandler, WKUserContentController};
use tauri::Manager;

use super::{received, CHANNEL};

struct Tab {
    app: AppHandle,
    id: String,
}

define_class!(
    #[unsafe(super(NSObject))]
    #[thread_kind = MainThreadOnly]
    #[name = "LpmPageErrorListener"]
    #[ivars = Tab]
    struct Listener;

    unsafe impl NSObjectProtocol for Listener {}

    unsafe impl WKScriptMessageHandler for Listener {
        #[unsafe(method(userContentController:didReceiveScriptMessage:))]
        fn did_receive(&self, _from: &WKUserContentController, message: &WKScriptMessage) {
            if !unsafe { message.frameInfo().isMainFrame() } {
                return;
            }
            let Ok(body) = unsafe { message.body() }.downcast::<NSString>() else {
                return;
            };
            let Tab { app, id } = self.ivars();
            received(app, id, body.length(), || body.to_string());
        }
    }
);

impl Listener {
    fn new(mtm: MainThreadMarker, tab: Tab) -> Retained<Self> {
        let this = Self::alloc(mtm).set_ivars(tab);
        unsafe { msg_send![super(this), init] }
    }
}

/// The controller keeps the listener, and both go when the tab's webview closes.
pub(super) fn listen(page: &Webview) {
    let tab = Tab {
        app: page.app_handle().clone(),
        id: page.label().to_string(),
    };
    let _ = page.with_webview(move |pv| {
        let controller = pv.controller().cast::<WKUserContentController>();
        let (Some(mtm), Some(controller)) =
            (MainThreadMarker::new(), unsafe { controller.as_ref() })
        else {
            return;
        };
        let listener = Listener::new(mtm, tab);
        unsafe {
            controller.addScriptMessageHandler_name(
                ProtocolObject::from_ref(&*listener),
                &NSString::from_str(CHANNEL),
            );
        }
    });
}
