//! Control-Return, for the page that has the keyboard. Since macOS 15 it is the
//! system's key for a context menu, and a webview that is a child of its window, as
//! Tauri makes all of lpm's, isn't asked for a key before the system takes it.
//! AppKit then calls `contextMenuKeyDown:`, which passes the key on to the page here,
//! and to the system once the page has no use for it.
use crate::rt::WebviewWindow;
use objc2::runtime::{AnyClass, AnyObject, Bool, Imp, Sel};
use objc2::{ffi, msg_send, sel};
use std::cell::Cell;

const RETURN: u16 = 36;
/// NSEventModifierFlagControl.
const CONTROL: usize = 1 << 18;

thread_local! {
    /// When the key last given to a page was pressed. WebKit sends one the page left
    /// alone through the app again, as the same event.
    static GIVEN: Cell<f64> = const { Cell::new(-1.0) };
}

pub fn give_to_page(win: &WebviewWindow) {
    let _ = win.with_webview(|pv| unsafe {
        if let Some(view) = pv.inner().cast::<AnyObject>().as_ref() {
            teach(view);
        }
    });
}

/// Has `view`'s class handle the key. Asked for with `class`, as something observing
/// the view gives it a passing class of its own.
unsafe fn teach(view: &AnyObject) {
    let class: &AnyClass = msg_send![view, class];
    let _: Bool = ffi::class_addMethod(
        (class as *const AnyClass).cast_mut(),
        sel!(contextMenuKeyDown:),
        std::mem::transmute::<extern "C-unwind" fn(&AnyObject, Sel, &AnyObject), Imp>(
            context_menu_key_down,
        ),
        // Returns nothing, takes the event.
        c"v@:@".as_ptr(),
    );
}

extern "C-unwind" fn context_menu_key_down(view: &AnyObject, _: Sel, event: &AnyObject) {
    unsafe {
        let code: u16 = msg_send![event, keyCode];
        let flags: usize = msg_send![event, modifierFlags];
        let at: f64 = msg_send![event, timestamp];
        if is_control_return(code, flags) && GIVEN.replace(at) != at {
            let _: () = msg_send![view, keyDown: event];
            return;
        }
        let class: &AnyClass = msg_send![view, class];
        if let Some(system) = class.superclass() {
            let _: () = msg_send![super(view, system), contextMenuKeyDown: event];
        }
    }
}

/// The key for a context menu can be changed in System Settings; any other one is
/// only that.
fn is_control_return(code: u16, flags: usize) -> bool {
    code == RETURN && flags & CONTROL != 0
}

#[cfg(test)]
mod tests {
    use super::*;
    use objc2::rc::Retained;
    use objc2::runtime::NSObject;
    use objc2::{define_class, AnyThread, DefinedClass};
    use std::cell::RefCell;

    thread_local! {
        static WENT_TO: RefCell<Vec<&'static str>> = const { RefCell::new(Vec::new()) };
    }

    define_class!(
        #[unsafe(super(NSObject))]
        #[name = "LpmTestSystemView"]
        struct SystemView;

        impl SystemView {
            #[unsafe(method(contextMenuKeyDown:))]
            fn context_menu_key_down(&self, _event: &AnyObject) {
                WENT_TO.with_borrow_mut(|to| to.push("system"));
            }

            #[unsafe(method(keyDown:))]
            fn key_down(&self, _event: &AnyObject) {
                WENT_TO.with_borrow_mut(|to| to.push("page"));
            }
        }
    );

    define_class!(
        #[unsafe(super(SystemView))]
        #[name = "LpmTestAppView"]
        struct AppView;
    );

    struct Press(u16, usize, f64);

    define_class!(
        #[unsafe(super(NSObject))]
        #[name = "LpmTestKeyEvent"]
        #[ivars = Press]
        struct KeyEvent;

        impl KeyEvent {
            #[unsafe(method(keyCode))]
            fn key_code(&self) -> u16 {
                self.ivars().0
            }

            #[unsafe(method(modifierFlags))]
            fn modifier_flags(&self) -> usize {
                self.ivars().1
            }

            #[unsafe(method(timestamp))]
            fn timestamp(&self) -> f64 {
                self.ivars().2
            }
        }
    );

    #[test]
    fn the_page_gets_the_key_and_the_system_what_the_page_left() {
        let view: Retained<AppView> = unsafe { msg_send![AppView::alloc(), init] };
        let press = |code: u16, flags: usize, at: f64| unsafe {
            let event = KeyEvent::alloc().set_ivars(Press(code, flags, at));
            let event: Retained<KeyEvent> = msg_send![super(event), init];
            let _: () = msg_send![&*view, contextMenuKeyDown: &*event];
        };
        unsafe {
            teach(&view);
            teach(&view);
        }

        press(RETURN, CONTROL, 1.0);
        press(RETURN, CONTROL, 2.0);
        press(RETURN, CONTROL, 2.0);
        press(44, 1 << 20, 3.0);
        assert_eq!(WENT_TO.take(), ["page", "page", "system", "system"]);
    }

    #[test]
    fn shift_goes_along_and_no_other_key_does() {
        assert!(is_control_return(RETURN, CONTROL | 1 << 17));
        assert!(!is_control_return(RETURN, 0));
        assert!(!is_control_return(76, CONTROL));
    }
}
