//! The Tauri runtime this build drives. The app is one program everywhere; only
//! what draws it differs: the system webview on a desktop, and on a headless host
//! (the `headless` build) a runtime with no display whose page runs out of sight
//! (headless/).

#[cfg(all(feature = "desktop", feature = "headless"))]
compile_error!("build the headless host with --no-default-features --features headless");

#[cfg(feature = "desktop")]
pub type Rt = tauri::Wry;
#[cfg(feature = "headless")]
pub type Rt = crate::headless::HeadlessRuntime<tauri::EventLoopMessage>;

pub type AppHandle = tauri::AppHandle<Rt>;
pub type Webview = tauri::Webview<Rt>;
pub type WebviewWindow = tauri::WebviewWindow<Rt>;
pub type Window = tauri::Window<Rt>;
