//! Whether a browser tab's page is light or dark.

#[cfg(target_os = "macos")]
pub(super) fn apply_webview_appearance(wv: &crate::rt::Webview, dark: bool) {
    use objc2::{class, msg_send, runtime::AnyObject};
    use objc2_foundation::NSString;
    // NSAppearanceName values are plain NSStrings; built by literal to avoid
    // objc2-app-kit's per-type feature gates.
    let name = if dark {
        "NSAppearanceNameDarkAqua"
    } else {
        "NSAppearanceNameAqua"
    };
    let _ = wv.with_webview(move |pv| unsafe {
        let view: *mut AnyObject = pv.inner().cast();
        if view.is_null() {
            return;
        }
        let ns_name = NSString::from_str(name);
        let appearance: *mut AnyObject =
            msg_send![class!(NSAppearance), appearanceNamed: &*ns_name];
        let _: () = msg_send![view, setAppearance: appearance];
    });
}

#[cfg(not(target_os = "macos"))]
pub(super) fn apply_webview_appearance(_wv: &crate::rt::Webview, _dark: bool) {}
