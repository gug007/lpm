// Settings › Notifications › Test a banner: sends one the way every banner goes
// out, and says only what lpm can know about it. No system tells an app whether
// its banner was seen (a focus mode hides it without a word), so the best
// answer is that it was sent. What can be known is that the system's settings
// keep lpm's banners off, and that nobody left lpm, whose banners wait for that.
use crate::rt::AppHandle;
use crate::statusnotify::{can_show_banners, notify_now, window_attended};
use serde::Serialize;
use std::time::Duration;

const WAIT: Duration = Duration::from_secs(5);

#[derive(Serialize, Clone, Copy, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub(crate) enum BannerTest {
    /// Handed to the system, which says no more about it.
    Sent,
    /// lpm was still in front, where it shows none.
    InFront,
    /// The system's settings turn lpm's notifications off.
    TurnedOff,
    /// ...or let them in without a banner on screen.
    NoBanners,
    /// Nothing here shows banners: a computer with no desktop.
    NoDesktop,
}

fn kept_off(app_id: &str) -> Option<BannerTest> {
    if !can_show_banners() {
        return Some(BannerTest::NoDesktop);
    }
    system::kept_off(app_id)
}

/// Waits before sending, so there's time to leave lpm.
#[tauri::command]
pub async fn test_banner(app: AppHandle) -> Result<BannerTest, String> {
    tauri::async_runtime::spawn_blocking(move || {
        if let Some(off) = kept_off(&app.config().identifier) {
            return off;
        }
        std::thread::sleep(WAIT);
        if window_attended(&app) {
            return BannerTest::InFront;
        }
        notify_now(
            &app,
            "Banners from lpm reach you",
            "This is the test you asked for.",
        );
        BannerTest::Sent
    })
    .await
    .map_err(|e| e.to_string())
}

/// What the system's settings do to lpm's banners, asked as the test asks it but
/// sending none. None while nothing is known to be in their way.
#[tauri::command]
pub async fn banners_kept_off(app: AppHandle) -> Option<BannerTest> {
    tauri::async_runtime::spawn_blocking(move || {
        kept_off(&app.config().identifier).filter(|how| *how != BannerTest::NoDesktop)
    })
    .await
    .ok()
    .flatten()
}

/// The system's page for lpm's notifications. Every Linux desktop has its own,
/// so there's none to open there.
#[tauri::command(async)]
pub fn open_notification_settings(app: AppHandle) -> Result<(), String> {
    let page = settings_page(&app.config().identifier)
        .ok_or("Open your desktop's own notification settings.")?;
    tauri_plugin_opener::open_url(page, None::<&str>).map_err(|e| e.to_string())
}

fn settings_page(app_id: &str) -> Option<String> {
    if cfg!(target_os = "macos") {
        Some(format!(
            "x-apple.systempreferences:com.apple.Notifications-Settings.extension?id={app_id}"
        ))
    } else if cfg!(windows) {
        Some("ms-settings:notifications".into())
    } else {
        None
    }
}

#[cfg(target_os = "macos")]
mod system {
    use super::BannerTest;
    use block2::RcBlock;
    use objc2::msg_send;
    use objc2::rc::Retained;
    use objc2::runtime::{AnyClass, AnyObject};
    use objc2_foundation::NSInteger;
    use std::sync::mpsc;
    use std::time::Duration;

    const DENIED: NSInteger = 1;
    const STYLE_NONE: NSInteger = 0;
    const ALERTS_OFF: NSInteger = 1;

    pub(super) fn read(
        status: NSInteger,
        alerts: NSInteger,
        style: NSInteger,
    ) -> Option<BannerTest> {
        if status == DENIED {
            return Some(BannerTest::TurnedOff);
        }
        (alerts == ALERTS_OFF && style == STYLE_NONE).then_some(BannerTest::NoBanners)
    }

    /// None when nothing is known to be in the way, and when macOS won't say.
    pub(super) fn kept_off(_app_id: &str) -> Option<BannerTest> {
        // The notification center throws for a program that isn't in an app.
        let bundle = AnyClass::get(c"NSBundle")?;
        let in_an_app = unsafe {
            let main: Option<Retained<AnyObject>> = msg_send![bundle, mainBundle];
            let id: Option<Retained<AnyObject>> = msg_send![&*main?, bundleIdentifier];
            id.is_some()
        };
        if !in_an_app {
            return None;
        }
        let class = AnyClass::get(c"UNUserNotificationCenter")?;
        let (tx, rx) = mpsc::channel();
        let answer = RcBlock::new(move |settings: *mut AnyObject| {
            if settings.is_null() {
                return;
            }
            let (status, alerts, style): (NSInteger, NSInteger, NSInteger) = unsafe {
                (
                    msg_send![settings, authorizationStatus],
                    msg_send![settings, alertSetting],
                    msg_send![settings, alertStyle],
                )
            };
            let _ = tx.send(read(status, alerts, style));
        });
        unsafe {
            let center: Option<Retained<AnyObject>> = msg_send![class, currentNotificationCenter];
            let _: () =
                msg_send![&*center?, getNotificationSettingsWithCompletionHandler: &*answer];
        }
        rx.recv_timeout(Duration::from_secs(2)).ok().flatten()
    }
}

#[cfg(windows)]
mod system {
    use super::BannerTest;
    use windows_sys::Win32::System::Registry::{RegGetValueW, HKEY_CURRENT_USER, RRF_RT_REG_DWORD};

    fn is_off(key: &str, value: &str) -> bool {
        let wide = |s: &str| s.encode_utf16().chain([0]).collect::<Vec<u16>>();
        let (key, value) = (wide(key), wide(value));
        let mut data: u32 = 1;
        let mut size = std::mem::size_of::<u32>() as u32;
        let read = unsafe {
            RegGetValueW(
                HKEY_CURRENT_USER,
                key.as_ptr(),
                value.as_ptr(),
                RRF_RT_REG_DWORD,
                std::ptr::null_mut(),
                (&mut data as *mut u32).cast(),
                &mut size,
            )
        };
        read == 0 && data == 0
    }

    /// Windows keeps the master switch and each app's own as values that are
    /// only there once someone changed them.
    pub(super) fn kept_off(app_id: &str) -> Option<BannerTest> {
        const BASE: &str = r"Software\Microsoft\Windows\CurrentVersion";
        let app = format!(r"{BASE}\Notifications\Settings\{app_id}");
        if is_off(&format!(r"{BASE}\PushNotifications"), "ToastEnabled") || is_off(&app, "Enabled")
        {
            return Some(BannerTest::TurnedOff);
        }
        is_off(&app, "ShowBanner").then_some(BannerTest::NoBanners)
    }
}

#[cfg(not(any(target_os = "macos", windows)))]
mod system {
    pub(super) fn kept_off(_app_id: &str) -> Option<super::BannerTest> {
        None
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_settings_page_is_lpms_own_where_the_system_has_one() {
        let page = settings_page("com.example.app");
        if cfg!(target_os = "macos") {
            assert!(page.unwrap().ends_with("?id=com.example.app"));
        } else {
            assert_eq!(page.is_some(), cfg!(windows));
        }
    }

    #[cfg(target_os = "macos")]
    #[test]
    fn only_what_macos_turned_off_is_in_the_way() {
        assert_eq!(system::read(1, 1, 0), Some(BannerTest::TurnedOff));
        assert_eq!(system::read(2, 1, 0), Some(BannerTest::NoBanners));
        assert_eq!(system::read(2, 2, 1), None);
        // Never asked, which is how it starts.
        assert_eq!(system::read(0, 0, 0), None);
    }
}
