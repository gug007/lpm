//! Where explaincast keeps its settings and its tools, as its own
//! scripts/lib/platform.js finds them. On Linux that is up to the login shell the
//! agents run in, which can name other folders than lpm's own environment does.
//! Asking can wait for that shell (login_env.rs): never on the UI thread.
use std::path::PathBuf;
use std::process::Command;

const NAME: &str = "explaincast";
const CONFIG_HOME: &str = "XDG_CONFIG_HOME";
const CACHE_HOME: &str = "XDG_CACHE_HOME";

/// Its settings file and, on Linux, its keys.
pub(crate) fn config() -> Option<PathBuf> {
    in_shell(CONFIG_HOME)
        .or_else(dirs::config_dir)
        .map(|dir| dir.join(NAME))
}

/// The tools and the voice it installs for itself.
pub(crate) fn cache() -> Option<PathBuf> {
    in_shell(CACHE_HOME)
        .or_else(dirs::cache_dir)
        .map(|dir| dir.join(NAME))
}

/// Sends an explaincast that `cmd` runs outside a terminal to the same folders.
pub(crate) fn apply(cmd: &mut Command) {
    for name in [CONFIG_HOME, CACHE_HOME] {
        if let Some(dir) = in_shell(name) {
            cmd.env(name, dir);
        }
    }
}

fn in_shell(name: &str) -> Option<PathBuf> {
    if !cfg!(target_os = "linux") {
        return None;
    }
    absolute(crate::login_env::exported(name)?)
}

/// What explaincast takes from such a variable: it ignores a relative one.
fn absolute(dir: String) -> Option<PathBuf> {
    Some(PathBuf::from(dir)).filter(|dir| dir.is_absolute())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_relative_folder_is_ignored_as_explaincast_ignores_it() {
        assert_eq!(absolute("cfg".into()), None);
        let named = std::env::temp_dir();
        let said = named.to_string_lossy().into_owned();
        assert_eq!(absolute(said), Some(named));
    }

    #[test]
    fn settings_and_tools_are_in_folders_of_its_own() {
        assert!(config().unwrap().ends_with(NAME));
        assert!(cache().unwrap().ends_with(NAME));
    }

    /// Run alone, as `HOME=<empty folder with a .profile that exports both>`.
    #[cfg(target_os = "linux")]
    #[test]
    #[ignore = "needs a login shell that names other folders: run it alone"]
    fn the_login_shells_folders_come_first() {
        let home = dirs::home_dir().unwrap();
        assert_eq!(config(), Some(home.join(".cfg").join(NAME)));
        assert_eq!(cache(), Some(home.join(".tmp-cache").join(NAME)));
        let mut cmd = Command::new("true");
        apply(&mut cmd);
        let given: Vec<_> = cmd
            .get_envs()
            .map(|(name, dir)| (name, dir.unwrap()))
            .collect();
        assert!(given.contains(&(CONFIG_HOME.as_ref(), home.join(".cfg").as_os_str())));
        assert!(given.contains(&(CACHE_HOME.as_ref(), home.join(".tmp-cache").as_os_str())));
    }
}
