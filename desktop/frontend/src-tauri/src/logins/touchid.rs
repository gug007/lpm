// "Ask with Touch ID": the person confirms with Touch ID, or their Mac password,
// before lpm opens such a login. Until lpm keeps those logins under a key only
// Touch ID unlocks, this check stops agents, not other programs.
#[cfg(target_os = "macos")]
#[link(name = "LocalAuthentication", kind = "framework")]
extern "C" {}

/// Asks for Touch ID or the Mac password, showing `reason` ("sign Codex in to
/// github.com").
#[cfg(target_os = "macos")]
pub fn confirm(reason: &str) -> Result<(), String> {
    use block2::RcBlock;
    use objc2::msg_send;
    use objc2::rc::Retained;
    use objc2::runtime::{AnyClass, AnyObject, Bool};
    use objc2_foundation::NSString;
    use std::time::Duration;
    const WAIT: Duration = Duration::from_secs(120);
    /// LAPolicyDeviceOwnerAuthentication: Touch ID, a watch, or the password.
    const OWNER: isize = 2;

    let class = AnyClass::get(c"LAContext").ok_or("Touch ID isn't available here")?;
    let (tx, rx) = std::sync::mpsc::channel::<bool>();
    unsafe {
        let context: Retained<AnyObject> = msg_send![class, new];
        let reason = NSString::from_str(reason);
        let done = RcBlock::new(move |ok: Bool, _error: *mut AnyObject| {
            let _ = tx.send(ok.as_bool());
        });
        let _: () =
            msg_send![&*context, evaluatePolicy: OWNER, localizedReason: &*reason, reply: &*done];
    }
    match rx.recv_timeout(WAIT) {
        Ok(true) => Ok(()),
        Ok(false) => Err("Touch ID didn't confirm it".into()),
        Err(_) => Err("Touch ID took too long".into()),
    }
}

#[cfg(not(target_os = "macos"))]
pub fn confirm(_reason: &str) -> Result<(), String> {
    Err("this computer can't confirm with Touch ID".into())
}
