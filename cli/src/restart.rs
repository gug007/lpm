//! A service's `restart`, parsed by the app's own restartspec.rs so both accept
//! the same YAML. The app does the restarting.

#[path = "../../desktop/frontend/src-tauri/src/restartspec.rs"]
mod spec;

pub use spec::RestartSpec;
