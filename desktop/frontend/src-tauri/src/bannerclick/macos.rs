//! NSUserNotificationCenter, which the notification plugin uses here too. Only
//! a program in an app has one: `tauri dev` leaves its banners to the plugin.
#![allow(deprecated)]
use super::Place;
use crate::rt::AppHandle;
use objc2::rc::Retained;
use objc2::runtime::{AnyObject, NSObject, NSObjectProtocol, ProtocolObject};
use objc2::{define_class, msg_send, ClassType, DefinedClass, MainThreadMarker, MainThreadOnly};
use objc2_foundation::{
    ns_string, NSBundle, NSDictionary, NSString, NSUserNotification, NSUserNotificationCenter,
    NSUserNotificationCenterDelegate,
};
use std::sync::OnceLock;

/// Set once, at the start: the plugin gives a program in no app another's id.
static IN_AN_APP: OnceLock<bool> = OnceLock::new();

/// Nil for a program in no app, which the objc2 binding turns into a panic.
pub(crate) fn center() -> Option<Retained<NSUserNotificationCenter>> {
    unsafe {
        msg_send![
            NSUserNotificationCenter::class(),
            defaultUserNotificationCenter
        ]
    }
}

define_class!(
    #[unsafe(super(NSObject))]
    #[thread_kind = MainThreadOnly]
    #[name = "LpmBannerClicks"]
    #[ivars = AppHandle]
    struct Clicks;

    unsafe impl NSObjectProtocol for Clicks {}

    unsafe impl NSUserNotificationCenterDelegate for Clicks {
        #[unsafe(method(userNotificationCenter:didActivateNotification:))]
        fn did_activate(&self, center: &NSUserNotificationCenter, banner: &NSUserNotification) {
            center.removeDeliveredNotification(banner);
            super::opened(self.ivars(), place_of(banner));
        }

        #[unsafe(method(userNotificationCenter:shouldPresentNotification:))]
        fn should_present(&self, _: &NSUserNotificationCenter, banner: &NSUserNotification) -> bool {
            was_asked(banner)
        }
    }

    // Not in the public protocol: a banner closed by hand leaves the list too.
    impl Clicks {
        #[unsafe(method(userNotificationCenter:didDismissAlert:))]
        fn did_dismiss(&self, center: &NSUserNotificationCenter, banner: &NSUserNotification) {
            center.removeDeliveredNotification(banner);
        }
    }
);

pub(super) fn start(app: &AppHandle) {
    if *IN_AN_APP.get_or_init(|| NSBundle::mainBundle().bundleIdentifier().is_some()) {
        let clicks = app.clone();
        let _ = app.run_on_main_thread(move || listen(clicks));
    }
}

fn listen(app: AppHandle) {
    let (Some(mtm), Some(center)) = (MainThreadMarker::new(), center()) else {
        return;
    };
    let clicks = Clicks::alloc(mtm).set_ivars(app);
    let clicks: Retained<Clicks> = unsafe { msg_send![super(clicks), init] };
    unsafe { center.setDelegate(Some(ProtocolObject::from_ref(&*clicks))) };
    // The center doesn't keep it, and it listens for as long as lpm runs.
    std::mem::forget(clicks);
}

pub(super) fn show(
    app: &AppHandle,
    title: &str,
    body: &str,
    place: Option<Place>,
    asked: bool,
) -> bool {
    if IN_AN_APP.get() != Some(&true) {
        return false;
    }
    let (title, body) = (title.to_string(), body.to_string());
    app.run_on_main_thread(move || {
        if let Some(center) = center() {
            center.deliverNotification(&banner(&title, &body, place.as_ref(), asked));
        }
    })
    .is_ok()
}

fn banner(
    title: &str,
    body: &str,
    place: Option<&Place>,
    asked: bool,
) -> Retained<NSUserNotification> {
    let banner = NSUserNotification::new();
    // Two that say the same are still two banners.
    banner.setIdentifier(Some(&NSString::from_str(&uuid::Uuid::new_v4().to_string())));
    banner.setTitle(Some(&NSString::from_str(title)));
    banner.setInformativeText(Some(&NSString::from_str(body)));
    banner.setHasActionButton(false);
    if let Some(place) = place.and_then(|place| serde_json::to_string(place).ok()) {
        let place = NSString::from_str(&place);
        let info = NSDictionary::<NSString, AnyObject>::from_slices(
            &[ns_string!("place"), ns_string!("asked")],
            &[
                place.as_ref(),
                NSString::from_str(if asked { "1" } else { "" }).as_ref(),
            ],
        );
        unsafe { banner.setUserInfo(Some(&info)) };
    }
    banner
}

fn place_of(banner: &NSUserNotification) -> Option<Place> {
    let place = banner.userInfo()?.objectForKey(ns_string!("place"))?;
    let place = place.downcast::<NSString>().ok()?;
    serde_json::from_str(&place.to_string()).ok()
}

fn was_asked(banner: &NSUserNotification) -> bool {
    banner
        .userInfo()
        .and_then(|info| info.objectForKey(ns_string!("asked")))
        .and_then(|asked| asked.downcast::<NSString>().ok())
        .is_some_and(|asked| !asked.to_string().is_empty())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::quiethours::Standing;

    #[test]
    fn a_banner_carries_the_place_it_opens() {
        let place = Place::of(&Standing::of("web", "lpm-3", "Done").unwrap());
        let sent = banner("web · Claude", "Finished in 4m.", Some(&place), false);
        assert_eq!(sent.title().unwrap().to_string(), "web · Claude");
        assert_eq!(
            sent.informativeText().unwrap().to_string(),
            "Finished in 4m."
        );
        assert_eq!(place_of(&sent).as_ref(), Some(&place));
        assert_eq!(place_of(&banner("lpm", "Update ready", None, false)), None);
        assert!(!was_asked(&sent));
        assert!(was_asked(&banner(
            "web",
            "go test finished.",
            Some(&place),
            true
        )));
    }
}
