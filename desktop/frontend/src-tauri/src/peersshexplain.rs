//! ssh's and sudo's failures, told apart and put in plain words.
//!
//! Setting up a server is often the first time someone uses SSH from this
//! computer, and ssh's own lines ("Host key verification failed.", "Permission
//! denied (publickey).") say what broke without saying what to do. Each kind
//! here is either something the setup can ask about (a password, trusting a new
//! machine) or a sentence naming the fix. Anything not recognised keeps ssh's
//! own words.

use crate::peertunnel::SshTarget;

#[derive(Debug, PartialEq)]
pub enum SshFailure {
    /// This computer has never connected to the server.
    UnknownHost,
    /// The server's key isn't the one this computer saved for it.
    ChangedHost,
    /// Signing in was refused; `password` when the server would take one.
    Refused {
        password: bool,
    },
    NotFound,
    ConnectionRefused,
    Unreachable,
    Other,
}

pub fn classify(stderr: &str) -> SshFailure {
    if stderr.contains("REMOTE HOST IDENTIFICATION HAS CHANGED")
        || stderr.contains("has changed and you have requested strict checking")
    {
        return SshFailure::ChangedHost;
    }
    if stderr.contains("Host key verification failed") {
        return SshFailure::UnknownHost;
    }
    if let Some(methods) = denied_methods(stderr) {
        return SshFailure::Refused {
            password: methods
                .split(',')
                .any(|m| matches!(m.trim(), "password" | "keyboard-interactive")),
        };
    }
    if stderr.contains("Could not resolve hostname") {
        return SshFailure::NotFound;
    }
    if stderr.contains("Connection refused") {
        return SshFailure::ConnectionRefused;
    }
    if [
        "timed out",
        "No route to host",
        "Network is unreachable",
        "Host is down",
    ]
    .iter()
    .any(|s| stderr.contains(s))
    {
        return SshFailure::Unreachable;
    }
    SshFailure::Other
}

/// `publickey,password` out of `Permission denied (publickey,password).`
fn denied_methods(stderr: &str) -> Option<&str> {
    let at = stderr.find("Permission denied (")? + "Permission denied (".len();
    let rest = &stderr[at..];
    Some(&rest[..rest.find(')')?])
}

fn host(target: &SshTarget) -> &str {
    target.host.trim()
}

/// The port ssh tried, by its own account: an SSH config entry can name another
/// than the one typed here.
fn port(target: &SshTarget, raw: &str) -> u16 {
    let tried = raw.split(" port ").skip(1).find_map(|rest| {
        let digits = rest.split(|c: char| !c.is_ascii_digit()).next()?;
        digits.parse().ok()
    });
    match tried {
        Some(port) => port,
        None if target.port == 0 => 22,
        None => target.port,
    }
}

/// The name ssh saved a changed server under, by its own account: for another port or
/// an SSH config entry that isn't the name typed here. Only a plain address is taken,
/// as the person is asked to put it in a command.
fn saved_name(target: &SshTarget, raw: &str) -> String {
    let name = raw
        .split("Host key for ")
        .skip(1)
        .find_map(|rest| rest.split_once(" has changed"))
        .map(|(name, _)| name)
        .filter(|name| {
            name.chars()
                .all(|c| c.is_ascii_alphanumeric() || "[]:.-_%".contains(c))
        })
        .unwrap_or_else(|| host(target));
    if name.contains('[') {
        crate::config::shell_quote(name)
    } else {
        name.to_string()
    }
}

/// The sentence for a failure the setup can't ask its way past. `raw` is ssh's
/// own account, kept where nothing better is known.
pub fn plain_words(target: &SshTarget, failure: &SshFailure, raw: &str) -> String {
    let host = host(target);
    match failure {
        SshFailure::ChangedHost => format!(
            "{host} doesn't match the identity this computer saved for it. If the server was \
             reinstalled, or its address now belongs to another machine, remove the old entry \
             with `ssh-keygen -R {}` and connect again. If neither is true, don't connect: \
             someone may be intercepting the connection.",
            saved_name(target, raw)
        ),
        SshFailure::Refused { password: false } => format!(
            "{host} only accepts SSH keys, and it didn't accept any from this computer. Add your \
             public key to ~/.ssh/authorized_keys on {host}, or connect as the account your key \
             is set up for. If your key has a passphrase, add it to the SSH agent first \
             (ssh-add)."
        ),
        SshFailure::NotFound => {
            format!("lpm can't find a server called {host}. Check the name, or use its IP address.")
        }
        SshFailure::ConnectionRefused => format!(
            "{host} turned the connection away on port {}. Check that SSH is running there, and \
             on that port — add -p and the port to use another one.",
            port(target, raw)
        ),
        SshFailure::Unreachable => format!(
            "{host} didn't answer. Check that it's on and reachable from this computer — a VPN \
             or firewall may be in the way."
        ),
        SshFailure::UnknownHost | SshFailure::Refused { password: true } | SshFailure::Other => {
            raw.to_string()
        }
    }
}

/// Why ssh gave up on the forward to a host that was already set up: the
/// sentence the setup has for that failure, or ssh's own last line that says
/// something. `None` when ssh said nothing.
pub fn tunnel_words(target: &SshTarget, stderr: &str) -> Option<String> {
    let said = stderr.lines().rev().map(str::trim).find(|line| {
        !line.is_empty()
            && !line.starts_with('@')
            && !line.starts_with("Warning: Permanently added")
    })?;
    Some(plain_words(target, &classify(stderr), said))
}

/// A password went in through the askpass helper and the server still said no,
/// in a way other than a wrong password.
pub fn password_not_offered(target: &SshTarget, declined: Option<&str>) -> String {
    let host = host(target);
    match declined {
        Some(prompt) => format!(
            "{host} asked for more than a password (\"{prompt}\"), and lpm can only sign in with \
             a password or an SSH key. Add your SSH key to {host} and connect again."
        ),
        None => format!(
            "lpm couldn't hand {host} your password from this computer. Add your SSH key to \
             {host} (ssh-copy-id {}) and connect again.",
            target.destination()
        ),
    }
}

#[derive(Debug, PartialEq)]
pub enum SudoFailure {
    NeedsPassword,
    WrongPassword,
    NotAllowed,
    NeedsTerminal,
    Missing,
}

pub fn classify_sudo(stderr: &str) -> Option<SudoFailure> {
    if stderr.contains("incorrect password attempt")
        || stderr.contains("Sorry, try again")
        || stderr.contains("no password was provided")
    {
        return Some(SudoFailure::WrongPassword);
    }
    if stderr.contains("a password is required") {
        return Some(SudoFailure::NeedsPassword);
    }
    if stderr.contains("not in the sudoers file") || stderr.contains("is not allowed to run sudo") {
        return Some(SudoFailure::NotAllowed);
    }
    if stderr.contains("must have a tty to run sudo") {
        return Some(SudoFailure::NeedsTerminal);
    }
    if [
        "sudo: command not found",
        "sudo: not found",
        "sudo: exec: not found",
    ]
    .iter()
    .any(|s| stderr.contains(s))
    {
        return Some(SudoFailure::Missing);
    }
    None
}

pub fn sudo_words(target: &SshTarget, failure: &SudoFailure) -> String {
    let host = host(target);
    let user = target.user.trim();
    let account = if user.is_empty() {
        "This account".to_string()
    } else {
        user.to_string()
    };
    match failure {
        SudoFailure::NotAllowed => format!(
            "{account} isn't allowed to use sudo on {host}, and lpm has to install as root there. \
             Connect as root, or as an account that can use sudo."
        ),
        SudoFailure::NeedsTerminal => format!(
            "sudo on {host} only works from a terminal. Connect as root instead, or remove \
             `requiretty` from its sudo settings (sudo visudo)."
        ),
        SudoFailure::Missing => crate::peersshcheck::no_sudo(host),
        SudoFailure::NeedsPassword | SudoFailure::WrongPassword => format!(
            "sudo on {host} needs your password, and lpm can't type it in without asking you."
        ),
    }
}

/// A host job's failure with sudo's part in plain words, for a job nobody can
/// be asked a password in (an automatic update). Anything else is unchanged.
pub fn sudo_explained(target: &SshTarget, err: String) -> String {
    match classify_sudo(&err) {
        Some(SudoFailure::Missing) | None => err,
        Some(failure) => sudo_words(target, &failure),
    }
}

/// The installer's failures that have a cause worth naming. The installer's own
/// lines stay underneath: they are the evidence.
pub fn install_words(target: &SshTarget, err: String) -> String {
    if err.contains("No space left on device") {
        return format!(
            "{} ran out of disk space while installing lpm. Free up about 1 GB there and try \
             again.\n{err}",
            host(target)
        );
    }
    err
}

#[cfg(test)]
mod tests {
    use super::*;

    fn target() -> SshTarget {
        SshTarget {
            host: "build-box".into(),
            user: "deploy".into(),
            port: 0,
            key: String::new(),
        }
    }

    #[test]
    fn tells_a_new_machine_from_a_changed_one() {
        assert_eq!(
            classify("Host key verification failed.\n"),
            SshFailure::UnknownHost
        );
        let changed = "@    WARNING: REMOTE HOST IDENTIFICATION HAS CHANGED!     @\n\
                       Host key for build-box has changed and you have requested strict checking.\n\
                       Host key verification failed.";
        assert_eq!(classify(changed), SshFailure::ChangedHost);
        let words = plain_words(&target(), &SshFailure::ChangedHost, changed);
        assert!(words.contains("ssh-keygen -R build-box"), "{words}");
    }

    #[test]
    fn a_changed_machine_is_removed_by_the_name_it_was_saved_under() {
        let words = |raw: &str| plain_words(&target(), &SshFailure::ChangedHost, raw);
        let on_a_port = words("Host key for [10.0.0.7]:2222 has changed and you have requested");
        assert!(
            on_a_port.contains("`ssh-keygen -R '[10.0.0.7]:2222'`"),
            "{on_a_port}"
        );
        let odd = words("Host key for x; rm y has changed and you have requested");
        assert!(odd.contains("ssh-keygen -R build-box"), "{odd}");
    }

    #[test]
    fn a_refusal_says_whether_a_password_would_do() {
        assert_eq!(
            classify("deploy@build-box: Permission denied (publickey,password)."),
            SshFailure::Refused { password: true }
        );
        assert_eq!(
            classify("deploy@build-box: Permission denied (publickey,keyboard-interactive)."),
            SshFailure::Refused { password: true }
        );
        let keys_only =
            "Load key \"x\": invalid format\ndeploy@build-box: Permission denied (publickey).";
        assert_eq!(classify(keys_only), SshFailure::Refused { password: false });
        let words = plain_words(&target(), &classify(keys_only), keys_only);
        assert!(words.contains("only accepts SSH keys"), "{words}");
    }

    #[test]
    fn network_failures_name_the_server() {
        let t = target();
        let words = |raw: &str| plain_words(&t, &classify(raw), raw);
        assert!(
            words("ssh: Could not resolve hostname build-box: nodename nor servname provided")
                .starts_with("lpm can't find a server called build-box")
        );
        assert!(
            words("ssh: connect to host build-box port 22: Connection refused").contains("port 22")
        );
        assert!(
            words("ssh: connect to host 10.0.0.7 port 2222: Connection refused")
                .contains("on port 2222.")
        );
        assert!(
            words("ssh: connect to host build-box port 22: Operation timed out")
                .starts_with("build-box didn't answer")
        );
        assert_eq!(
            words("kex_exchange_identification: read: Connection reset"),
            "kex_exchange_identification: read: Connection reset"
        );
    }

    #[test]
    fn a_dropped_tunnel_says_what_ssh_said() {
        let t = target();
        let changed = "@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@\n\
                       @    WARNING: REMOTE HOST IDENTIFICATION HAS CHANGED!     @\n\
                       @@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@\n\
                       Host key for build-box has changed and you have requested strict checking.\n\
                       Host key verification failed.\n";
        assert!(tunnel_words(&t, changed)
            .unwrap()
            .contains("ssh-keygen -R build-box"));
        assert!(tunnel_words(
            &t,
            "ssh: connect to host build-box port 22: Operation timed out\r\n"
        )
        .unwrap()
        .starts_with("build-box didn't answer"));
        assert_eq!(
            tunnel_words(
                &t,
                "Warning: Permanently added 'build-box' (ED25519) to the list of known hosts.\n\
                 deploy@build-box: Permission denied (publickey,password).\n"
            )
            .as_deref(),
            Some("deploy@build-box: Permission denied (publickey,password).")
        );
        assert_eq!(tunnel_words(&t, "\n  \n"), None);
    }

    #[test]
    fn sudos_answers_are_told_apart() {
        assert_eq!(
            classify_sudo("sudo: a password is required"),
            Some(SudoFailure::NeedsPassword)
        );
        assert_eq!(classify_sudo("Sorry, try again.\nsudo: no password was provided\nsudo: 1 incorrect password attempt"), Some(SudoFailure::WrongPassword));
        assert_eq!(
            classify_sudo("deploy is not in the sudoers file."),
            Some(SudoFailure::NotAllowed)
        );
        assert_eq!(
            classify_sudo("sudo: sorry, you must have a tty to run sudo"),
            Some(SudoFailure::NeedsTerminal)
        );
        assert_eq!(
            classify_sudo("sh: 1: sudo: not found"),
            Some(SudoFailure::Missing)
        );
        assert_eq!(classify_sudo("tar: unexpected EOF"), None);
        assert!(sudo_words(&target(), &SudoFailure::NotAllowed)
            .starts_with("deploy isn't allowed to use sudo on build-box"));
    }

    #[test]
    fn a_full_disk_is_named_above_the_installers_words() {
        let raw = "tar: lpm-host/lpm-desktop: Wrote only 512 of 10240 bytes\ntar: No space left on device".to_string();
        let words = install_words(&target(), raw.clone());
        assert!(
            words.starts_with("build-box ran out of disk space"),
            "{words}"
        );
        assert!(words.ends_with(&raw), "{words}");
        assert_eq!(install_words(&target(), "other".into()), "other");
    }
}
