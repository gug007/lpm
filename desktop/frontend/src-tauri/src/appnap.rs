// Keeps macOS from napping lpm while a phone or another Mac shows live output
// from it. Napped, with its window hidden, the app's short timers (a terminal's
// 4 ms output flush, a link's send pacing) can wait seconds, which the other
// screen shows as output arriving in clumps.
//
// Also while it duplicates a project: it copies the files itself, and a napped
// app's disk work waits behind everyone else's.
use std::sync::Mutex;

/// Held for as long as a phone or another Mac shows live output, or a project
/// is being duplicated.
pub(crate) struct Awake(());

static HELD: Mutex<(usize, Option<platform::Activity>)> = Mutex::new((0, None));

pub(crate) fn hold() -> Awake {
    let mut held = HELD.lock().unwrap();
    held.0 += 1;
    if held.0 == 1 {
        held.1 = platform::begin();
    }
    Awake(())
}

impl Drop for Awake {
    fn drop(&mut self) {
        let mut held = HELD.lock().unwrap();
        held.0 -= 1;
        if held.0 == 0 {
            if let Some(activity) = held.1.take() {
                platform::end(activity);
            }
        }
    }
}

#[cfg(target_os = "macos")]
mod platform {
    use objc2::rc::{autoreleasepool, Retained};
    use objc2::runtime::AnyObject;
    use objc2::{class, msg_send};
    use objc2_foundation::NSString;

    /// NSActivityUserInitiatedAllowingIdleSystemSleep: no App Nap, while the
    /// Mac may still sleep when idle (keep-awake decides that).
    const NO_NAP: u64 = 0x00FF_FFFF & !(1 << 20);

    pub(super) struct Activity(Retained<AnyObject>);

    // The token only goes back to NSProcessInfo, which is thread-safe.
    unsafe impl Send for Activity {}

    pub(super) fn begin() -> Option<Activity> {
        autoreleasepool(|_| unsafe {
            let info: Retained<AnyObject> = msg_send![class!(NSProcessInfo), processInfo];
            let reason = NSString::from_str("Showing live output elsewhere, or duplicating");
            let token: Option<Retained<AnyObject>> =
                msg_send![&*info, beginActivityWithOptions: NO_NAP, reason: &*reason];
            token.map(Activity)
        })
    }

    pub(super) fn end(activity: Activity) {
        autoreleasepool(|_| unsafe {
            let info: Retained<AnyObject> = msg_send![class!(NSProcessInfo), processInfo];
            let _: () = msg_send![&*info, endActivity: &*activity.0];
        })
    }
}

#[cfg(not(target_os = "macos"))]
mod platform {
    pub(super) struct Activity;

    pub(super) fn begin() -> Option<Activity> {
        None
    }

    pub(super) fn end(_: Activity) {}
}

#[cfg(test)]
mod tests {
    use super::*;

    fn active() -> bool {
        HELD.lock().unwrap().1.is_some()
    }

    #[test]
    fn held_while_any_device_shows_live_output() {
        let first = hold();
        let second = hold();
        assert_eq!(active(), cfg!(target_os = "macos"));
        drop(first);
        assert_eq!(active(), cfg!(target_os = "macos"));
        drop(second);
        assert!(!active());
        assert_eq!(HELD.lock().unwrap().0, 0);
    }
}
