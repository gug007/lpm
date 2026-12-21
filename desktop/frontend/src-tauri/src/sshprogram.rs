// Where a program is on an SSH host's login PATH, which can hold directories the
// PATH of a plain `ssh host cmd` doesn't. It is asked for once per host: opening a
// project runs a dozen git commands together, and a login each for the same answer
// is enough for sshd to start turning logins away.
use crate::config::{self, SshSettings};
use std::collections::HashMap;
use std::sync::{Arc, LazyLock, Mutex};
use std::time::{Duration, Instant};

/// How long a host that couldn't be reached goes unasked.
const RETRY_AFTER: Duration = Duration::from_secs(10);

/// One program on one host, held locked while the host is asked, so that whoever
/// else wants it waits for that answer.
#[derive(Default)]
struct Slot {
    answer: Option<String>,
    unreached: Option<Instant>,
}

impl Slot {
    /// `ask` is Err when the host couldn't be reached and Ok(None) when it has no
    /// such program. Both fall back to the bare name, but only the second is kept.
    fn resolve(
        &mut self,
        program: &str,
        ask: impl FnOnce() -> Result<Option<String>, ()>,
    ) -> String {
        if let Some(answer) = &self.answer {
            return answer.clone();
        }
        if self.unreached.is_some_and(|at| at.elapsed() < RETRY_AFTER) {
            return program.to_string();
        }
        match ask() {
            Ok(found) => {
                let answer = found.unwrap_or_else(|| program.to_string());
                self.answer.insert(answer).clone()
            }
            Err(()) => {
                self.unreached = Some(Instant::now());
                program.to_string()
            }
        }
    }
}

type Slots = HashMap<(String, String), Arc<Mutex<Slot>>>;
static SLOTS: LazyLock<Mutex<Slots>> = LazyLock::new(Default::default);

/// `program` as an absolute path on the host, or as it was given when the host has
/// none or can't say.
pub(crate) fn resolve(ssh: &SshSettings, program: &str) -> String {
    let key = (crate::sshexec::host_key(ssh), program.to_string());
    let slot = SLOTS.lock().unwrap().entry(key).or_default().clone();
    let mut slot = slot.lock().unwrap();
    slot.resolve(program, || ask(ssh, program))
}

fn ask(ssh: &SshSettings, program: &str) -> Result<Option<String>, ()> {
    const UNREACHED: i32 = 255;
    let script = format!("command -v {}", config::shell_quote(program));
    let out = crate::sshexec::remote_login_script(ssh, &script)
        .output()
        .map_err(|_| ())?;
    if out.status.code() == Some(UNREACHED) {
        return Err(());
    }
    if !out.status.success() {
        return Ok(None);
    }
    Ok(crate::sshexec::last_path_line(&String::from_utf8_lossy(
        &out.stdout,
    )))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn never() -> Result<Option<String>, ()> {
        panic!("asked again");
    }

    #[test]
    fn an_answer_is_asked_for_once() {
        let mut slot = Slot::default();
        let found = || Ok(Some("/opt/git/bin/git".to_string()));
        assert_eq!(slot.resolve("git", found), "/opt/git/bin/git");
        assert_eq!(slot.resolve("git", never), "/opt/git/bin/git");
    }

    #[test]
    fn a_program_the_host_lacks_keeps_its_bare_name() {
        let mut slot = Slot::default();
        assert_eq!(slot.resolve("gh", || Ok(None)), "gh");
        assert_eq!(slot.resolve("gh", never), "gh");
    }

    #[test]
    fn a_host_that_was_away_is_asked_again_later() {
        let mut slot = Slot::default();
        assert_eq!(slot.resolve("git", || Err(())), "git");
        assert_eq!(slot.resolve("git", never), "git", "not again right away");
        slot.unreached = Instant::now().checked_sub(RETRY_AFTER);
        let found = || Ok(Some("/usr/bin/git".to_string()));
        assert_eq!(slot.resolve("git", found), "/usr/bin/git");
    }
}
