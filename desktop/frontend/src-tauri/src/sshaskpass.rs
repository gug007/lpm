//! Handing ssh a password someone typed into the app, without a terminal and
//! without writing it anywhere.
//!
//! ssh reads a password from its controlling terminal, and the app has none. Its
//! escape hatch is `SSH_ASKPASS`: a program it runs with the prompt as its only
//! argument, whose stdout is the answer. That program is this executable — main
//! checks for `REPLY_ENV` before anything else and answers from it — so there
//! is no helper script to install or sign, on any platform. The password lives
//! in the environment of one ssh process and the helper it starts, and nowhere
//! else.
//!
//! Only a password prompt is answered. A key's passphrase, a host-key question
//! or a one-time code each get a refusal, so ssh moves on or gives up instead of
//! being handed the wrong secret, and the helper leaves a line on ssh's stderr
//! saying what it did, which is how the caller tells "wrong password" from
//! "never asked for one".

use std::process::Command;

/// Set on the ssh child only. Its presence turns this executable into the
/// helper; its value is the answer.
pub const REPLY_ENV: &str = "LPM_SSH_ASKPASS_REPLY";
const MARK: &str = "LPM_ASKPASS:";
const ANSWERED: &str = "answered";
const DECLINED: &str = "declined";

/// Called first thing in main: when ssh started this process to ask for a
/// password, answer and exit.
pub fn answer_if_asked() {
    let Some(reply) = std::env::var_os(REPLY_ENV) else {
        return;
    };
    let prompt = std::env::args().nth(1).unwrap_or_default();
    if is_password_prompt(&prompt) {
        println!("{}", reply.to_string_lossy());
        eprintln!("{MARK}{ANSWERED}");
        std::process::exit(0);
    }
    eprintln!("{MARK}{DECLINED}:{}", last_line(&prompt));
    std::process::exit(1);
}

/// `user@host's password:` and keyboard-interactive's `Password:` alike, but
/// never `Enter passphrase for key`, which would put the server's password into
/// a key's lock.
fn is_password_prompt(prompt: &str) -> bool {
    let p = prompt.to_ascii_lowercase();
    p.contains("password") && !p.contains("passphrase")
}

/// A host-key question is several lines; its last one is the question.
fn last_line(prompt: &str) -> &str {
    prompt
        .lines()
        .map(str::trim)
        .rfind(|l| !l.is_empty())
        .unwrap_or("")
}

/// Make `cmd` (an ssh) answer its password prompt with `password`.
///
/// `SSH_ASKPASS_REQUIRE=force` is what a current ssh needs to use the helper
/// with no terminal in sight; an older one (before 8.4) only consults it when
/// `DISPLAY` is set, so one is supplied where none is. Nothing here forwards a
/// display: that takes `-X`, which nothing in lpm passes.
pub fn use_password(cmd: &mut Command, password: &str) -> Result<(), String> {
    let exe = std::env::current_exe().map_err(|e| format!("could not find lpm itself: {e}"))?;
    cmd.env("SSH_ASKPASS", exe)
        .env("SSH_ASKPASS_REQUIRE", "force")
        .env(REPLY_ENV, password);
    if std::env::var_os("DISPLAY").is_none() {
        cmd.env("DISPLAY", ":0");
    }
    Ok(())
}

/// What the helper did during one ssh run, read back off its stderr.
#[derive(Debug, Default, PartialEq)]
pub struct Asked {
    pub answered: bool,
    /// The prompt it refused, when that was something other than a password.
    pub declined: Option<String>,
}

/// Split the helper's notes out of ssh's stderr, leaving ssh's own words.
pub fn split(stderr: &str) -> (String, Asked) {
    let mut asked = Asked::default();
    let mut rest = Vec::new();
    for line in stderr.lines() {
        match line.trim().strip_prefix(MARK) {
            Some(ANSWERED) => asked.answered = true,
            Some(note) => {
                if let Some(prompt) = note.strip_prefix(DECLINED) {
                    let prompt = prompt.trim_start_matches(':').trim();
                    if !prompt.is_empty() && !is_host_key_question(prompt) {
                        asked.declined = Some(prompt.to_string());
                    }
                }
            }
            None => rest.push(line),
        }
    }
    (rest.join("\n").trim().to_string(), asked)
}

/// Refusing to trust a new machine is the setup's own decision, made before any
/// password was asked for, so it is not news about the server.
fn is_host_key_question(prompt: &str) -> bool {
    prompt.contains("continue connecting")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_a_password_prompt_is_answered() {
        for prompt in [
            "deploy@build-box's password: ",
            "(deploy@build-box) Password: ",
            "Password:",
        ] {
            assert!(is_password_prompt(prompt), "{prompt}");
        }
        for prompt in [
            "Enter passphrase for key '/Users/me/.ssh/id_ed25519': ",
            "Verification code: ",
            "Are you sure you want to continue connecting (yes/no/[fingerprint])? ",
            "",
        ] {
            assert!(!is_password_prompt(prompt), "{prompt}");
        }
    }

    #[test]
    fn the_helpers_notes_come_out_of_sshs_stderr() {
        let (rest, asked) = split(
            "LPM_ASKPASS:answered\ndeploy@build-box: Permission denied (publickey,password).\n",
        );
        assert_eq!(
            rest,
            "deploy@build-box: Permission denied (publickey,password)."
        );
        assert_eq!(
            asked,
            Asked {
                answered: true,
                declined: None
            }
        );

        let (rest, asked) = split("LPM_ASKPASS:declined:Verification code:\nConnection closed");
        assert_eq!(rest, "Connection closed");
        assert_eq!(asked.declined.as_deref(), Some("Verification code:"));
        assert!(!asked.answered);
    }

    #[test]
    fn a_refused_host_key_question_is_not_reported_as_the_servers() {
        let (_, asked) = split(
            "LPM_ASKPASS:declined:Are you sure you want to continue connecting (yes/no/[fingerprint])?",
        );
        assert_eq!(asked.declined, None);
    }

    #[test]
    fn the_question_is_the_last_line_of_a_long_prompt() {
        let prompt = "The authenticity of host 'x' can't be established.\n\
                      ED25519 key fingerprint is SHA256:abc.\n\
                      Are you sure you want to continue connecting (yes/no/[fingerprint])? \n";
        assert!(last_line(prompt).starts_with("Are you sure"));
    }
}
