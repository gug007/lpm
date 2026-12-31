// Whether macOS keeps lpm off the local network, which it does until someone turns
// lpm on under Privacy & Security, Local Network. Nothing says so while it is off:
// nearby Macs just never show. macOS has no question to ask about it, but Bonjour
// answers a search with an error of its own (Apple's TN3179).
use crate::rt::AppHandle;

/// False everywhere but on macOS, and while nothing says otherwise. Once lpm is
/// let back on, the network is searched again for the panes that are looking.
#[tauri::command(async)]
pub fn local_network_blocked(app: AppHandle) -> bool {
    #[cfg(target_os = "macos")]
    {
        use std::sync::atomic::{AtomicBool, Ordering};
        static WAS_BLOCKED: AtomicBool = AtomicBool::new(false);
        let blocked = bonjour::denied();
        if WAS_BLOCKED.swap(blocked, Ordering::SeqCst) && !blocked {
            crate::peerdiscovery::search_again(&app);
        }
        blocked
    }
    #[cfg(not(target_os = "macos"))]
    {
        let _ = app;
        false
    }
}

/// macOS has no link to the list itself: this opens the page it is on.
#[tauri::command(async)]
pub fn open_local_network_settings() -> Result<(), String> {
    if !cfg!(target_os = "macos") {
        return Err("Only macOS has this setting.".into());
    }
    tauri_plugin_opener::open_url(
        "x-apple.systempreferences:com.apple.settings.PrivacySecurity.extension?Privacy_LocalNetwork",
        None::<&str>,
    )
    .map_err(|e| e.to_string())
}

#[cfg(target_os = "macos")]
mod bonjour {
    use std::ffi::{c_char, c_int, c_void};
    use std::ptr::{null, null_mut};
    use std::sync::atomic::{AtomicI32, Ordering};

    const POLICY_DENIED: i32 = -65570;
    /// The refusal comes at once; an allowed search with nobody near says nothing.
    const ANSWER_WITHIN_MS: c_int = 400;

    type ServiceRef = *mut c_void;
    type BrowseReply = extern "C" fn(
        ServiceRef,
        u32,
        u32,
        i32,
        *const c_char,
        *const c_char,
        *const c_char,
        *mut c_void,
    );

    extern "C" {
        fn DNSServiceBrowse(
            service: *mut ServiceRef,
            flags: u32,
            interface: u32,
            kind: *const c_char,
            domain: *const c_char,
            reply: BrowseReply,
            context: *mut c_void,
        ) -> i32;
        fn DNSServiceRefSockFD(service: ServiceRef) -> c_int;
        fn DNSServiceProcessResult(service: ServiceRef) -> i32;
        fn DNSServiceRefDeallocate(service: ServiceRef);
    }

    extern "C" fn answered(
        _: ServiceRef,
        _: u32,
        _: u32,
        error: i32,
        _: *const c_char,
        _: *const c_char,
        _: *const c_char,
        context: *mut c_void,
    ) {
        unsafe { &*(context as *const AtomicI32) }.store(error, Ordering::SeqCst);
    }

    pub(super) fn denied() -> bool {
        search().is_err_and(|error| error == POLICY_DENIED)
    }

    /// What a search of the network for lpm on other Macs comes to: fine, or the
    /// error Bonjour gives.
    pub(super) fn search() -> Result<(), i32> {
        let said = AtomicI32::new(0);
        let mut service: ServiceRef = null_mut();
        let started = unsafe {
            DNSServiceBrowse(
                &mut service,
                0,
                0,
                c"_lpm-peer._tcp".as_ptr(),
                null(),
                answered,
                &said as *const AtomicI32 as *mut c_void,
            )
        };
        if started != 0 {
            return Err(started);
        }
        let mut waiting = libc::pollfd {
            fd: unsafe { DNSServiceRefSockFD(service) },
            events: libc::POLLIN,
            revents: 0,
        };
        let mut failed = 0;
        if unsafe { libc::poll(&mut waiting, 1, ANSWER_WITHIN_MS) } > 0 {
            failed = unsafe { DNSServiceProcessResult(service) };
        }
        unsafe { DNSServiceRefDeallocate(service) };
        match (said.load(Ordering::SeqCst), failed) {
            (0, 0) => Ok(()),
            (0, error) | (error, _) => Err(error),
        }
    }
}

#[cfg(all(test, target_os = "macos"))]
mod tests {
    // What runs the tests is let onto the network, so a search there is fine.
    #[test]
    fn a_search_that_macos_allows_is_not_taken_for_a_blocked_one() {
        assert_eq!(super::bonjour::search(), Ok(()));
        assert!(!super::bonjour::denied());
    }
}
