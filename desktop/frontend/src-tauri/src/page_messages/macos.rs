//! WebKit's own way for a page to post to the app that shows it, under a name
//! used for nothing else.
use crate::rt::Webview;
use objc2::rc::Retained;
use objc2::runtime::{NSObject, NSObjectProtocol, ProtocolObject};
use objc2::{define_class, msg_send, DefinedClass, MainThreadMarker, MainThreadOnly};
use objc2_foundation::NSString;
use objc2_web_kit::{WKScriptMessage, WKScriptMessageHandler, WKUserContentController};

use super::From;

type Heard = Box<dyn Fn(usize, &dyn Fn() -> String) + Send>;

struct Ear {
    from: From,
    heard: Heard,
}

define_class!(
    #[unsafe(super(NSObject))]
    #[thread_kind = MainThreadOnly]
    #[name = "LpmPageMessageListener"]
    #[ivars = Ear]
    struct Listener;

    unsafe impl NSObjectProtocol for Listener {}

    unsafe impl WKScriptMessageHandler for Listener {
        #[unsafe(method(userContentController:didReceiveScriptMessage:))]
        fn did_receive(&self, _from: &WKUserContentController, message: &WKScriptMessage) {
            let Ear { from, heard } = self.ivars();
            if *from == From::Page && !unsafe { message.frameInfo().isMainFrame() } {
                return;
            }
            let Ok(body) = unsafe { message.body() }.downcast::<NSString>() else {
                return;
            };
            heard(body.length(), &|| body.to_string());
        }
    }
);

impl Listener {
    fn new(mtm: MainThreadMarker, ear: Ear) -> Retained<Self> {
        let this = Self::alloc(mtm).set_ivars(ear);
        unsafe { msg_send![super(this), init] }
    }
}

/// The controller keeps the listener, and both go when the page's webview closes.
pub(super) fn listen(page: &Webview, channel: &'static str, from: From, heard: Heard) {
    let _ = page.with_webview(move |pv| {
        let controller = pv.controller().cast::<WKUserContentController>();
        let (Some(mtm), Some(controller)) =
            (MainThreadMarker::new(), unsafe { controller.as_ref() })
        else {
            return;
        };
        let listener = Listener::new(mtm, Ear { from, heard });
        unsafe {
            controller.addScriptMessageHandler_name(
                ProtocolObject::from_ref(&*listener),
                &NSString::from_str(channel),
            );
        }
    });
}
