//! The line in a shell's setup file that turns on Tab completion for `lpm`. The
//! app adds it when it installs the command and takes it out when lpm is removed;
//! `lpm completions <shell> --install` adds it too. The CLI compiles this same
//! file (cli/src/completions.rs); keep it free of anything app-only.

use std::io::Write;
use std::path::{Path, PathBuf};

/// Ends the line, which is how it's found again.
const MARK: &str = "# lpm completions";

#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Shell {
    Zsh,
    Bash,
    Fish,
}

impl Shell {
    pub const ALL: [Shell; 3] = [Shell::Zsh, Shell::Bash, Shell::Fish];

    /// The one `path` runs, such as `/bin/zsh` or `C:\Program Files\Git\bin\bash.exe`.
    #[allow(dead_code)]
    pub fn of(path: &str) -> Option<Shell> {
        let name = path.rsplit(['/', '\\']).next()?.to_ascii_lowercase();
        let name = name.strip_suffix(".exe").unwrap_or(&name);
        Shell::ALL.into_iter().find(|shell| shell.name() == name)
    }

    pub fn name(self) -> &'static str {
        match self {
            Shell::Zsh => "zsh",
            Shell::Bash => "bash",
            Shell::Fish => "fish",
        }
    }

    /// Does nothing once `lpm` is gone, whoever took it away.
    fn line(self) -> String {
        let line = match self {
            Shell::Zsh => {
                "if command -v lpm >/dev/null; then eval \"$(lpm completions zsh 2>/dev/null)\"; fi"
            }
            // A login shell that isn't bash may read ~/.profile as well.
            Shell::Bash => {
                "if [ -n \"$BASH_VERSION\" ] && command -v lpm >/dev/null; then eval \"$(lpm completions bash 2>/dev/null)\"; fi"
            }
            Shell::Fish => "if command -q lpm; lpm completions fish 2>/dev/null | source; end",
        };
        format!("{line} {MARK}")
    }
}

/// Where each shell keeps its setup, given the places that move it.
pub struct Homes {
    pub home: PathBuf,
    /// `ZDOTDIR`, zsh's own folder for it.
    pub zsh: Option<PathBuf>,
    /// `XDG_CONFIG_HOME`, which fish follows.
    pub config: Option<PathBuf>,
}

impl Homes {
    pub fn from_env() -> Option<Homes> {
        let folder = |name| std::env::var_os(name).filter(|v| !v.is_empty()).map(PathBuf::from);
        Some(Homes {
            home: dirs::home_dir()?,
            zsh: folder("ZDOTDIR"),
            config: folder("XDG_CONFIG_HOME"),
        })
    }

    /// The file a new terminal's shell reads.
    pub fn file(&self, shell: Shell) -> PathBuf {
        match shell {
            Shell::Zsh => self.zsh.as_ref().unwrap_or(&self.home).join(".zshrc"),
            Shell::Fish => {
                let config = self.config.clone().unwrap_or_else(|| self.home.join(".config"));
                config.join("fish").join("config.fish")
            }
            Shell::Bash => self.bash_file(cfg!(target_os = "macos")),
        }
    }

    /// macOS opens every terminal as a login shell, and bash then reads the first
    /// of these there is instead of `.bashrc`: making a new one would switch off
    /// the one in use.
    fn bash_file(&self, login: bool) -> PathBuf {
        if !login {
            return self.home.join(".bashrc");
        }
        [".bash_profile", ".bash_login", ".profile"]
            .map(|name| self.home.join(name))
            .into_iter()
            .find(|file| file.exists())
            .unwrap_or_else(|| self.home.join(".bash_profile"))
    }

    /// Every file the line may be in.
    #[allow(dead_code)]
    fn all(&self) -> Vec<PathBuf> {
        let mut files = vec![self.file(Shell::Zsh), self.home.join(".zshrc"), self.file(Shell::Fish)];
        files.extend(
            [".bashrc", ".bash_profile", ".bash_login", ".profile"].map(|name| self.home.join(name)),
        );
        files.dedup();
        files
    }
}

fn is_ours(line: &str) -> bool {
    line.trim_end().ends_with(MARK)
}

/// Adds the line to `file`. False when it was already there.
pub fn add(file: &Path, shell: Shell) -> std::io::Result<bool> {
    let before = match std::fs::read(file) {
        Ok(bytes) => String::from_utf8_lossy(&bytes).into_owned(),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => String::new(),
        Err(e) => return Err(e),
    };
    if before.lines().any(is_ours) {
        return Ok(false);
    }
    if let Some(folder) = file.parent() {
        std::fs::create_dir_all(folder)?;
    }
    let gap = if before.is_empty() || before.ends_with('\n') { "" } else { "\n" };
    let mut out = std::fs::OpenOptions::new().create(true).append(true).open(file)?;
    out.write_all(format!("{gap}{}\n", shell.line()).as_bytes())?;
    Ok(true)
}

/// Takes the line out of every file it may be in, leaving the rest as it is.
#[allow(dead_code)]
pub fn remove_all(homes: &Homes) {
    for file in homes.all() {
        let _ = remove(&file);
    }
}

#[allow(dead_code)]
fn remove(file: &Path) -> std::io::Result<()> {
    let before = std::fs::read(file)?;
    let mut after = Vec::with_capacity(before.len());
    for line in before.split_inclusive(|byte| *byte == b'\n') {
        if !is_ours(&String::from_utf8_lossy(line)) {
            after.extend_from_slice(line);
        }
    }
    if after.len() == before.len() {
        return Ok(());
    }
    std::fs::write(file, after)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn homes(home: &Path) -> Homes {
        Homes {
            home: home.to_path_buf(),
            zsh: None,
            config: None,
        }
    }

    #[test]
    fn the_line_goes_in_once_and_comes_out_alone() {
        let dir = tempfile::tempdir().unwrap();
        let homes = homes(dir.path());
        for shell in Shell::ALL {
            let file = homes.file(shell);
            std::fs::create_dir_all(file.parent().unwrap()).unwrap();
            std::fs::write(&file, "alias ll='ls -l'").unwrap();
            assert!(add(&file, shell).unwrap());
            assert!(!add(&file, shell).unwrap());
            let text = std::fs::read_to_string(&file).unwrap();
            assert_eq!(text.lines().count(), 2, "{text}");
            assert!(text.contains(&format!("lpm completions {}", shell.name())), "{text}");
        }
        remove_all(&homes);
        for shell in Shell::ALL {
            let text = std::fs::read_to_string(homes.file(shell)).unwrap();
            assert_eq!(text, "alias ll='ls -l'\n");
        }
    }

    #[test]
    fn a_missing_file_is_made_and_removal_makes_none() {
        let dir = tempfile::tempdir().unwrap();
        let homes = homes(dir.path());
        remove_all(&homes);
        assert_eq!(std::fs::read_dir(dir.path()).unwrap().count(), 0);
        assert!(add(&homes.file(Shell::Fish), Shell::Fish).unwrap());
        assert!(homes.file(Shell::Fish).ends_with("fish/config.fish"));
    }

    #[test]
    fn bash_keeps_the_login_file_it_already_reads() {
        let dir = tempfile::tempdir().unwrap();
        let homes = homes(dir.path());
        assert!(homes.bash_file(false).ends_with(".bashrc"));
        assert!(homes.bash_file(true).ends_with(".bash_profile"));
        std::fs::write(dir.path().join(".profile"), "").unwrap();
        assert!(homes.bash_file(true).ends_with(".profile"));
    }

    #[test]
    fn shells_are_told_by_their_program() {
        assert_eq!(Shell::of("/bin/zsh"), Some(Shell::Zsh));
        assert_eq!(Shell::of(r"C:\Program Files\Git\bin\bash.exe"), Some(Shell::Bash));
        assert_eq!(Shell::of("/usr/bin/nu"), None);
    }
}
