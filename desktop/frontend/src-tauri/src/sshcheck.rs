//! The login and the folder of an SSH project, tried before the project is
//! added, so a typing mistake is fixed in the form instead of a config file.
//!
//! It asks the server for the folder the way the folder list does
//! (sshfolders.rs), and says which of the form's fields is at fault.
use crate::config::SshSettings;
use crate::peersshexplain::{self as explain, SshFailure};
use crate::peertunnel::SshTarget;
use crate::projects_crud::SshConfig;
use crate::sshfolderlist as list;
use crate::sshfolders::{
    command, common_fault, problem_words, question, run, settings, target_of, End, LIMIT,
};
use serde_json::{json, Value};

/// `{}` when the project can be added as it is typed. Otherwise the `needs` or
/// `identity` the folder list answers with, or `{ "fault": { field, words } }`,
/// where `field` is "" for one that no field explains. Stopped by
/// `cancel_ssh_list_folders(id)`, which leaves `{ "cancelled": true }`.
#[tauri::command(async)]
pub fn check_ssh_project(id: String, ssh: SshConfig, trust_host: bool) -> Result<Value, String> {
    let dir = ssh.dir.trim().to_string();
    let ssh = settings(ssh)?;
    let (out, stderr) = match run(&id, command(&ssh, &dir, false, trust_host)?, LIMIT)? {
        End::Answer(out, stderr) => (out, stderr),
        End::Cancelled => return Ok(json!({ "cancelled": true })),
        End::TimedOut => {
            return Ok(fault(
                "host",
                format!("{} took too long to answer. Check that it's on.", ssh.host),
            ))
        }
    };
    if let Some(answer) = list::parse(&out) {
        return Ok(match answer.problem {
            Some(problem) => fault("dir", problem_words(problem, &dir, &ssh)),
            None => json!({}),
        });
    }
    Ok(refused(&ssh, &stderr, trust_host))
}

fn fault(field: &str, words: String) -> Value {
    json!({ "fault": { "field": field, "words": words } })
}

fn refused(ssh: &SshSettings, stderr: &str, trusted: bool) -> Value {
    let target = target_of(ssh);
    let failure = explain::classify(stderr);
    if let Some(ask) = question(&target, &failure, stderr, trusted) {
        return ask;
    }
    let (field, words) = fault_words(&target, &failure, stderr.trim());
    fault(field, words)
}

fn fault_words(target: &SshTarget, failure: &SshFailure, said: &str) -> (&'static str, String) {
    if let Some(fault) = common_fault(target, failure) {
        return fault;
    }
    let host = &target.host;
    match failure {
        SshFailure::Refused { password: false } => (
            "user",
            format!(
                "{host} answered but refused the login: Permission denied (publickey). Check the \
                 user and the key."
            ),
        ),
        SshFailure::Refused { password: true } => (
            "",
            format!(
                "{host} asks for a password or a code, so lpm can't check this login. If that's \
                 how you sign in, add the project anyway: its terminals ask you for it."
            ),
        ),
        SshFailure::NotFound | SshFailure::Unreachable => {
            ("host", explain::plain_words(target, failure, said))
        }
        _ if said.is_empty() => (
            "",
            format!("{host} let lpm in but didn't say whether the folder is there."),
        ),
        _ => ("", explain::plain_words(target, failure, said)),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn staging(key: &str) -> SshSettings {
        settings(SshConfig {
            host: "staging".into(),
            user: "deploy".into(),
            port: 2222,
            key: key.into(),
            dir: String::new(),
        })
        .unwrap()
    }

    fn at(stderr: &str) -> (String, String) {
        let fault = refused(&staging(""), stderr, true)["fault"].clone();
        let text = |key: &str| fault[key].as_str().unwrap().to_string();
        (text("field"), text("words"))
    }

    #[test]
    fn each_failure_points_at_the_field_to_fix() {
        for (stderr, field, part) in [
            (
                "deploy@staging: Permission denied (publickey).",
                "user",
                "refused the login: Permission denied",
            ),
            (
                "deploy@staging: Permission denied (publickey,password).",
                "",
                "asks for a password",
            ),
            (
                "ssh: Could not resolve hostname staging: nodename nor servname provided",
                "host",
                "can't find a server called staging",
            ),
            (
                "ssh: connect to host staging port 2222: Operation timed out",
                "host",
                "didn't answer",
            ),
            (
                "ssh: connect to host staging port 2222: Connection refused",
                "port",
                "Check the port",
            ),
            ("Host key verification failed.", "", "ssh deploy@staging"),
            ("", "", "didn't say whether the folder is there"),
            ("something new", "", "something new"),
        ] {
            let (marked, words) = at(stderr);
            assert_eq!(marked, field, "{stderr}");
            assert!(words.contains(part), "{words}");
        }
    }

    #[test]
    fn a_key_that_isnt_there_is_marked_as_such() {
        let answer = refused(
            &staging("~/no/such/key-lpm-test"),
            "deploy@staging: Permission denied (publickey).",
            true,
        );
        assert_eq!(answer["fault"]["field"], "key");
    }

    #[test]
    fn a_server_that_changed_is_asked_about_and_never_a_fault() {
        let stderr = "@@@ WARNING: REMOTE HOST IDENTIFICATION HAS CHANGED! @@@\n\
                      Host key verification failed.";
        let answer = refused(&staging(""), stderr, false);
        assert_eq!(answer["identity"]["kind"], "changed");
        assert!(answer.get("fault").is_none());
    }
}
