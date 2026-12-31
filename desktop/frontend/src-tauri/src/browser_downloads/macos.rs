//! wry says only that a download failed. Its delegate's own method is told why,
//! so that is heard first, just before wry tells the rest.
use objc2::runtime::{AnyClass, AnyObject, Imp, Sel};
use objc2::sel;
use objc2_foundation::NSError;
use std::cell::RefCell;
use std::sync::OnceLock;

use super::Failure;

type DidFail =
    extern "C-unwind" fn(*mut AnyObject, Sel, *mut AnyObject, *mut NSError, *mut AnyObject);

static OWN: OnceLock<Option<Imp>> = OnceLock::new();
const CANCELLED: isize = -999;

thread_local! {
    static LAST: RefCell<Option<Failure>> = const { RefCell::new(None) };
}

extern "C-unwind" fn did_fail(
    this: *mut AnyObject,
    method: Sel,
    download: *mut AnyObject,
    error: *mut NSError,
    resume: *mut AnyObject,
) {
    if let Some(error) = unsafe { error.as_ref() } {
        LAST.set(Some(Failure {
            called_off: error.code() == CANCELLED,
            reason: error.localizedDescription().to_string(),
        }));
    }
    if let Some(Some(own)) = OWN.get() {
        let own: DidFail = unsafe { std::mem::transmute(*own) };
        own(this, method, download, error, resume);
    }
    LAST.set(None);
}

/// Once for the app: every web view's downloads have the same class of delegate.
pub(super) fn listen_for_failures() {
    OWN.get_or_init(|| {
        let class = AnyClass::classes()
            .iter()
            .find(|class| {
                class
                    .name()
                    .to_string_lossy()
                    .contains("WryDownloadDelegate")
            })
            .copied()?;
        let method = class.instance_method(sel!(download:didFailWithError:resumeData:))?;
        let own = method.implementation();
        unsafe { method.set_implementation(std::mem::transmute::<DidFail, Imp>(did_fail)) };
        Some(own)
    });
}

/// Why the download being told of now failed.
pub(super) fn last_failure() -> Option<Failure> {
    LAST.take()
}
