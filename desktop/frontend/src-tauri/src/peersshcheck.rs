//! What a server is, asked once before anything is downloaded to it.
//!
//! The installer finds most of this out for itself, but only after a 45 MB
//! download, and in its own words on its own terminal. Asking first turns an
//! ARM box, a Fedora machine, an old Ubuntu or a full disk into one plain
//! sentence before the server has been touched, and tells the setup whether it
//! will need the user's sudo password.

use crate::peerssh::Installed;
use crate::peertunnel::SshTarget;

const MARK: &str = "LPM_SYS:";
/// The installer's own floor (install.sh `NEED_GLIBC`): Ubuntu 22.04.
const NEED_GLIBC: (u32, u32) = (2, 35);
/// The release unpacked next to its tarball: the app and its page.
const TMP_NEED_MB: u64 = 220;
/// The GTK runtime apt fetches on a machine that has never had it, plus lpm
/// itself.
const ROOT_NEED_MB: u64 = 550;
/// lpm alone, where the runtime is already there, with the Node it fetches
/// on a machine that has none new enough.
const ROOT_NEED_MB_WITH_RUNTIME: u64 = 350;

#[derive(Debug, Default, Clone, PartialEq)]
pub struct System {
    pub arch: String,
    pub os: String,
    pub root: bool,
    pub sudo: bool,
    /// sudo works here without a password.
    pub sudo_free: bool,
    pub apt: bool,
    pub downloader: bool,
    pub glibc: Option<(u32, u32)>,
    pub tmp_free_mb: Option<u64>,
    pub root_free_mb: Option<u64>,
    pub runtime: bool,
    /// The login user can already talk to a running lpm, so pairing needs no
    /// sudo.
    pub app_reachable: bool,
    pub installed: Installed,
    pub git: bool,
}

fn script() -> String {
    format!(
        "m() {{ printf '{MARK}%s=%s\\n' \"$1\" \"$2\"; }}; \
         m arch \"$(uname -m 2>/dev/null)\"; \
         if [ -r /etc/os-release ]; then . /etc/os-release; m os \"${{PRETTY_NAME:-$NAME}}\"; fi; \
         m uid \"$(id -u)\"; \
         if command -v sudo >/dev/null 2>&1; then m sudo yes; \
         sudo -n true >/dev/null 2>&1 && m sudo_free yes; fi; \
         command -v apt-get >/dev/null 2>&1 && m apt yes; \
         {{ command -v curl || command -v wget; }} >/dev/null 2>&1 && m downloader yes; \
         command -v git >/dev/null 2>&1 && m git yes; \
         m glibc \"$(ldd --version 2>/dev/null | head -1 | awk '{{print $NF}}')\"; \
         m tmp_kb \"$(df -Pk \"${{TMPDIR:-/tmp}}\" 2>/dev/null | awk 'NR==2{{print $4}}')\"; \
         m root_kb \"$(df -Pk / 2>/dev/null | awk 'NR==2{{print $4}}')\"; \
         dpkg-query -W -f='${{Status}}\n' libgtk-3-0 libgtk-3-0t64 2>/dev/null | grep -q 'ok installed' && m runtime yes; \
         lpm connections >/dev/null 2>&1 && m app yes; \
         {}",
        crate::peerssh::installed_probe_body()
    )
}

pub fn command() -> String {
    format!("sh -c {}", crate::config::shell_quote(&script()))
}

pub fn check(target: &SshTarget) -> Result<System, String> {
    crate::peerssh::ssh_capture(target, &command()).map(|out| parse(&out))
}

fn parse(out: &str) -> System {
    let mut sys = System {
        installed: crate::peerssh::parse_installed(out),
        ..System::default()
    };
    for line in out.lines() {
        let Some((key, value)) = line
            .trim()
            .strip_prefix(MARK)
            .and_then(|l| l.split_once('='))
        else {
            continue;
        };
        let value = value.trim();
        let yes = value == "yes";
        match key {
            "arch" => sys.arch = value.to_string(),
            "os" => sys.os = value.trim_matches('"').to_string(),
            "uid" => sys.root = value == "0",
            "sudo" => sys.sudo = yes,
            "sudo_free" => sys.sudo_free = yes,
            "apt" => sys.apt = yes,
            "downloader" => sys.downloader = yes,
            "git" => sys.git = yes,
            "glibc" => sys.glibc = parse_version(value),
            "tmp_kb" => sys.tmp_free_mb = value.parse::<u64>().ok().map(|kb| kb / 1024),
            "root_kb" => sys.root_free_mb = value.parse::<u64>().ok().map(|kb| kb / 1024),
            "runtime" => sys.runtime = yes,
            "app" => sys.app_reachable = yes,
            _ => {}
        }
    }
    sys
}

fn parse_version(v: &str) -> Option<(u32, u32)> {
    let (major, minor) = v.split_once('.')?;
    let minor: String = minor.chars().take_while(char::is_ascii_digit).collect();
    Some((major.parse().ok()?, minor.parse().ok()?))
}

impl System {
    fn x86(&self) -> bool {
        matches!(self.arch.as_str(), "x86_64" | "amd64")
    }

    /// `Ubuntu 24.04.1 LTS · x86-64`, for the step that found it out.
    pub fn summary(&self) -> String {
        let arch = match self.arch.as_str() {
            "x86_64" | "amd64" => "x86-64",
            "aarch64" | "arm64" => "ARM64",
            other => other,
        };
        [self.os.as_str(), arch]
            .into_iter()
            .filter(|s| !s.is_empty())
            .collect::<Vec<_>>()
            .join(" · ")
    }

    /// Whether getting this machine paired goes through sudo: installing does,
    /// and so does asking a running host for an invite when the login can't
    /// reach it (the service runs as root).
    pub fn needs_root(&self, installing: bool) -> bool {
        !self.root && (installing || (self.installed == Installed::Host && !self.app_reachable))
    }

    /// Why lpm can't be installed here, in words for the person who picked this
    /// server. Only what is known for certain: a check that couldn't tell is not
    /// a reason to turn a machine away.
    pub fn refusal(&self, host: &str) -> Option<String> {
        self.unsupported(host).or_else(|| self.not_ready(host))
    }

    /// The refusals no second try changes: the machine itself, or an account
    /// that can't install anything on it.
    pub fn unsupported(&self, host: &str) -> Option<String> {
        if !self.arch.is_empty() && !self.x86() {
            return Some(format!(
                "{host} has {} processor, and lpm's server version runs on x86-64 (Intel or AMD) \
                 machines only for now.",
                article(&self.summary_arch()),
            ));
        }
        if !self.apt {
            let os = if self.os.is_empty() {
                "a system"
            } else {
                self.os.as_str()
            };
            return Some(format!(
                "{host} runs {os}. lpm installs on Debian and Ubuntu servers for now."
            ));
        }
        if let Some(have) = self.glibc.filter(|v| *v < NEED_GLIBC) {
            let os = if self.os.is_empty() {
                format!("glibc {}.{}", have.0, have.1)
            } else {
                self.os.clone()
            };
            return Some(format!(
                "{host} runs {os}, which is too old for lpm: it needs Ubuntu 22.04, Debian 12 or newer."
            ));
        }
        if !self.root && !self.sudo {
            return Some(no_sudo(host));
        }
        None
    }

    /// The refusals someone can clear on the server and try again.
    pub fn not_ready(&self, host: &str) -> Option<String> {
        if !self.downloader {
            return Some(format!(
                "{host} has neither curl nor wget, so it can't download lpm. Install one of them \
                 there (sudo apt-get install -y curl) and try again."
            ));
        }
        let root_need = if self.runtime {
            ROOT_NEED_MB_WITH_RUNTIME
        } else {
            ROOT_NEED_MB
        };
        for (free, need) in [
            (self.root_free_mb, root_need),
            (self.tmp_free_mb, TMP_NEED_MB),
        ] {
            if let Some(free) = free.filter(|f| *f < need) {
                return Some(format!(
                    "{host} has {free} MB of free disk space, and installing lpm needs about \
                     {need} MB. Free up some space there and try again."
                ));
            }
        }
        None
    }

    fn summary_arch(&self) -> String {
        match self.arch.as_str() {
            "aarch64" | "arm64" => "ARM".to_string(),
            other => other.to_string(),
        }
    }
}

fn article(word: &str) -> String {
    let vowel = word.starts_with(['A', 'E', 'I', 'O', 'U', 'a', 'e', 'i', 'o', 'u']);
    format!("{} {word}", if vowel { "an" } else { "a" })
}

pub fn no_sudo(host: &str) -> String {
    format!(
        "lpm has to install as root on {host}, and this account isn't root and has no sudo there. \
         Connect as root instead, or install sudo on {host}."
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    fn ubuntu() -> System {
        parse(
            "Welcome to Ubuntu\n\
             LPM_SYS:arch=x86_64\nLPM_SYS:os=Ubuntu 24.04.1 LTS\nLPM_SYS:uid=1000\n\
             LPM_SYS:sudo=yes\nLPM_SYS:apt=yes\nLPM_SYS:downloader=yes\nLPM_SYS:git=yes\n\
             LPM_SYS:glibc=2.39\nLPM_SYS:tmp_kb=8000000\nLPM_SYS:root_kb=20000000\n\
             LPM_INSTALL:none\n",
        )
    }

    #[test]
    fn reads_the_servers_answer_through_its_banner() {
        let sys = ubuntu();
        assert_eq!(sys.summary(), "Ubuntu 24.04.1 LTS · x86-64");
        assert!(!sys.root && sys.sudo && !sys.sudo_free && sys.apt && sys.git);
        assert_eq!(sys.glibc, Some((2, 39)));
        assert_eq!(sys.root_free_mb, Some(19531));
        assert_eq!(sys.installed, Installed::Nothing);
        assert_eq!(sys.refusal("build-box"), None);
    }

    #[test]
    fn an_arm_server_is_named_as_one() {
        let mut sys = ubuntu();
        sys.arch = "aarch64".into();
        let why = sys.refusal("build-box").unwrap();
        assert!(
            why.starts_with("build-box has an ARM processor, and"),
            "{why}"
        );
        assert!(why.contains("x86-64"), "{why}");
    }

    #[test]
    fn a_system_without_apt_is_named() {
        let mut sys = ubuntu();
        sys.apt = false;
        sys.os = "Fedora Linux 41 (Server Edition)".into();
        let why = sys.refusal("build-box").unwrap();
        assert!(why.contains("runs Fedora Linux 41"), "{why}");
        assert!(why.contains("Debian and Ubuntu"), "{why}");
    }

    #[test]
    fn an_old_release_is_too_old() {
        let mut sys = ubuntu();
        sys.os = "Ubuntu 20.04.6 LTS".into();
        sys.glibc = Some((2, 31));
        let why = sys.refusal("build-box").unwrap();
        assert!(
            why.contains("Ubuntu 20.04.6 LTS, which is too old"),
            "{why}"
        );
        assert_eq!(parse_version("2.35"), Some((2, 35)));
        assert_eq!(parse_version("2.39-0ubuntu8"), Some((2, 39)));
        assert_eq!(parse_version(""), None);
    }

    #[test]
    fn a_full_disk_says_how_much_is_needed() {
        let mut sys = ubuntu();
        sys.root_free_mb = Some(400);
        let why = sys.refusal("build-box").unwrap();
        assert!(why.contains("400 MB of free disk space"), "{why}");
        assert!(why.contains("about 550 MB"), "{why}");
        sys.runtime = true;
        assert_eq!(
            sys.refusal("build-box"),
            None,
            "the runtime is already there"
        );
    }

    // Only what a second try can't change offers the way round it.
    #[test]
    fn what_can_be_cleared_on_the_server_is_told_apart_from_what_cannot() {
        let mut arm = ubuntu();
        arm.arch = "aarch64".into();
        arm.downloader = false;
        assert!(arm.unsupported("build-box").is_some());
        let mut no_admin = ubuntu();
        no_admin.sudo = false;
        assert!(no_admin.unsupported("build-box").is_some());
        let mut full = ubuntu();
        full.root_free_mb = Some(10);
        assert_eq!(full.unsupported("build-box"), None);
        assert!(full.not_ready("build-box").is_some());
        let mut bare = ubuntu();
        bare.downloader = false;
        assert_eq!(bare.unsupported("build-box"), None);
        assert!(bare.refusal("build-box").unwrap().contains("curl"));
    }

    // Anything the server didn't say is not held against it.
    #[test]
    fn what_the_check_could_not_tell_is_no_reason_to_refuse() {
        let sys = parse("LPM_SYS:apt=yes\nLPM_SYS:downloader=yes\nLPM_SYS:uid=0\n");
        assert_eq!(sys.refusal("build-box"), None);
    }

    #[test]
    fn sudo_is_needed_to_install_and_to_reach_a_root_service() {
        let mut sys = ubuntu();
        assert!(sys.needs_root(true));
        assert!(
            !sys.needs_root(false),
            "nothing installed and nothing to install"
        );
        sys.installed = Installed::Host;
        assert!(sys.needs_root(false));
        sys.app_reachable = true;
        assert!(!sys.needs_root(false));
        sys.root = true;
        assert!(!sys.needs_root(true));
    }

    #[test]
    fn a_login_without_sudo_is_told_to_connect_as_root() {
        let mut sys = ubuntu();
        sys.sudo = false;
        assert!(sys
            .refusal("build-box")
            .unwrap()
            .contains("Connect as root instead"));
    }

    // The script itself, run under sh against this machine: every answer comes
    // back under its own mark, whatever this machine is. The PATH holds only the
    // basics, so the test never runs this machine's sudo or lpm.
    #[cfg(unix)]
    #[test]
    fn the_check_runs_under_sh() {
        let bin = tempfile::tempdir().unwrap();
        for tool in ["uname", "id", "awk", "df", "head", "grep"] {
            if let Some(found) = ["/usr/bin", "/bin"]
                .iter()
                .map(|d| std::path::Path::new(d).join(tool))
                .find(|p| p.exists())
            {
                std::os::unix::fs::symlink(found, bin.path().join(tool)).unwrap();
            }
        }
        let out = std::process::Command::new("/bin/sh")
            .arg("-c")
            .arg(script())
            .env("PATH", bin.path())
            .output()
            .unwrap();
        let out = String::from_utf8_lossy(&out.stdout);
        assert!(out.contains("LPM_SYS:arch="), "{out}");
        assert!(out.contains("LPM_SYS:uid="), "{out}");
        assert!(out.contains("LPM_INSTALL:"), "{out}");
        assert!(!parse(&out).arch.is_empty());
    }
}
