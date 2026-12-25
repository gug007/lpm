//! A server setup that ended without a host, for the person who started it:
//! why in one sentence, the installer's own lines when it was the one that
//! gave up, and whether trying again could ever work.
use crate::peersshexplain as explain;
use crate::peersshidentity::SshError;
use crate::peertunnel::SshTarget;
use regex::Regex;
use serde_json::{json, Value};
use std::sync::LazyLock;

/// Shorter ones are as likely to be an ordinary word of the output.
const MIN_SECRET: usize = 6;
const HIDDEN: &str = "[hidden]";

#[derive(Debug, Default)]
pub(crate) struct Stop {
    words: String,
    output: Option<String>,
    unsupported: bool,
}

impl From<String> for Stop {
    fn from(words: String) -> Self {
        Stop {
            words,
            ..Stop::default()
        }
    }
}

impl From<SshError> for Stop {
    fn from(e: SshError) -> Self {
        e.words.into()
    }
}

impl Stop {
    /// The server can't run lpm, whatever is done about it from here.
    pub(crate) fn unsupported(words: String) -> Self {
        Stop {
            words,
            unsupported: true,
            ..Stop::default()
        }
    }

    /// The installer failed there, saying `err`.
    pub(crate) fn installer(target: &SshTarget, err: String) -> Self {
        if let Some(sudo) = explain::classify_sudo(&err) {
            let words = explain::sudo_words(target, &sudo);
            return match sudo {
                explain::SudoFailure::Missing | explain::SudoFailure::NotAllowed => {
                    Stop::unsupported(words)
                }
                _ => words.into(),
            };
        }
        let told = explain::install_words(target, err.clone());
        let known = told.strip_suffix(&err).map_or("", str::trim);
        if known.is_empty() && !err.contains('\n') {
            return err.into();
        }
        let words = if known.is_empty() {
            format!(
                "The installer stopped on {}. Its last lines:",
                target.host.trim()
            )
        } else {
            known.to_string()
        };
        Stop {
            words,
            output: Some(err),
            unsupported: false,
        }
    }

    /// The setup's answer. One that only failed stays an error. `key` signed in
    /// to the server, which an SSH project there needs as well. `secrets` are
    /// what was typed for this setup, which nothing said about it repeats.
    pub(crate) fn answer(self, key: &str, secrets: &[&str]) -> Result<Value, String> {
        let words = without_secrets(&self.words, secrets);
        if self.output.is_none() && !self.unsupported {
            return Err(words);
        }
        let mut stopped = json!({ "words": words, "unsupported": self.unsupported });
        if let Some(output) = self.output {
            stopped["output"] = without_secrets(&output, secrets).into();
        }
        if self.unsupported && !key.trim().is_empty() {
            stopped["key"] = crate::config::collapse_home(key.trim()).into();
        }
        Ok(json!({ "stopped": stopped }))
    }
}

static PRIVATE_KEY: LazyLock<Regex> = LazyLock::new(|| {
    Regex::new(r"(?s)-----BEGIN [A-Z ]*PRIVATE KEY[A-Z ]*-----.*?(-----END [A-Z ]*-----|\z)")
        .unwrap()
});

/// A server's output that is safe to show, copy and paste somewhere: no colour
/// codes, and nothing anyone could sign in with.
fn without_secrets(text: &str, secrets: &[&str]) -> String {
    let mut text = text
        .lines()
        .map(crate::action_exec::plain_line)
        .collect::<Vec<_>>()
        .join("\n");
    for secret in secrets.iter().filter(|s| s.chars().count() >= MIN_SECRET) {
        text = text.replace(secret, HIDDEN);
    }
    let text = PRIVATE_KEY.replace_all(&text, HIDDEN);
    let text = crate::crashreport::hide_url_login(&text, &format!("{HIDDEN}@"));
    crate::crashreport::hide_credentials(&text)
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
    fn a_long_installer_failure_keeps_its_lines_under_one_sentence() {
        let raw = "E: Failed to fetch x.deb  404  Not Found\nE: Unable to fetch some archives";
        let answer = Stop::installer(&target(), raw.into()).answer("", &[]);
        assert_eq!(
            answer,
            Ok(json!({ "stopped": {
                "words": "The installer stopped on build-box. Its last lines:",
                "output": raw,
                "unsupported": false,
            } }))
        );
    }

    #[test]
    fn a_failure_with_a_known_cause_leads_with_it() {
        let raw = "tar: Wrote only 512 bytes\ntar: No space left on device";
        let stop = Stop::installer(&target(), raw.into());
        assert!(
            stop.words.starts_with("build-box ran out of disk space"),
            "{}",
            stop.words
        );
        assert!(!stop.words.contains("tar:"), "{}", stop.words);
        assert_eq!(stop.output.as_deref(), Some(raw));
    }

    #[test]
    fn one_line_is_the_reason_itself() {
        let timed_out = "the installer timed out on the host".to_string();
        assert_eq!(
            Stop::installer(&target(), timed_out.clone()).answer("~/.ssh/id", &[]),
            Err(timed_out)
        );
    }

    #[test]
    fn an_account_without_admin_rights_is_no_reason_to_try_again() {
        for raw in [
            "deploy is not in the sudoers file.",
            "sh: 1: sudo: not found\nlpm has to install as root on that machine",
        ] {
            let answer = Stop::installer(&target(), raw.into())
                .answer("", &[])
                .unwrap();
            assert_eq!(answer["stopped"]["unsupported"], json!(true), "{raw}");
            assert!(answer["stopped"].get("output").is_none(), "{raw}");
        }
        let retry = "Sorry, try again.\nsudo: 1 incorrect password attempt";
        assert!(Stop::installer(&target(), retry.into())
            .answer("", &[])
            .is_err());
    }

    #[test]
    fn the_key_that_got_in_goes_along_only_with_a_server_lpm_cannot_run_on() {
        let answer = |key| Stop::unsupported("no".into()).answer(key, &[]).unwrap();
        assert_eq!(answer("/keys/lpm")["stopped"]["key"], json!("/keys/lpm"));
        let answer = answer(" ");
        assert!(answer["stopped"].get("key").is_none());
        assert_eq!(
            Stop::from("no route".to_string()).answer("/keys/lpm", &[]),
            Err("no route".into())
        );
    }

    #[test]
    fn the_output_holds_nothing_to_sign_in_with() {
        let raw = "\u{1b}[31mE:\u{1b}[0m Failed to fetch https://ci:s3cr3t-token@apt.example.com/x.deb\n\
                   echo hunter2-long | sudo -S\n\
                   password: another-one\n\
                   -----BEGIN OPENSSH PRIVATE KEY-----\nb3BlbnNza\n-----END OPENSSH PRIVATE KEY-----\n\
                   see https://apt.example.com/help@latest";
        let out = without_secrets(raw, &["hunter2-long", ""]);
        for gone in [
            "s3cr3t-token",
            "hunter2-long",
            "another-one",
            "b3BlbnNza",
            "\u{1b}",
        ] {
            assert!(!out.contains(gone), "{gone} in {out}");
        }
        assert!(out.starts_with("E: Failed to fetch https://[hidden]@apt.example.com/x.deb"));
        assert!(
            out.ends_with("see https://apt.example.com/help@latest"),
            "{out}"
        );
    }
}
