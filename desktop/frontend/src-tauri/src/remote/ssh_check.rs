//! The login and the folder of an SSH project, tried before the phone adds it,
//! as the desktop's form does (sshcheck.rs).
use crate::projects_crud::SshConfig;
use serde_json::{json, Value};
use std::sync::mpsc::SyncSender;

/// The phone may send `checkSshProject`.
pub const FEATURE: &str = "checkSshProject";

/// Off the read loop: a server that is off takes a while to say nothing.
pub(super) fn handle(out: &SyncSender<String>, v: &Value) {
    let (out, v) = (out.clone(), v.clone());
    std::thread::spawn(move || {
        let _ = out.try_send(reply(&v, crate::sshcheck::check_ssh_project).to_string());
    });
}

fn reply(v: &Value, check: impl Fn(String, SshConfig, bool) -> Result<Value, String>) -> Value {
    let trust = v["trustHost"].as_bool().unwrap_or(false);
    let answer = serde_json::from_value::<SshConfig>(v["ssh"].clone())
        .map_err(|e| e.to_string())
        .and_then(|ssh| check(format!("phone-{}", uuid::Uuid::new_v4()), ssh, trust));
    let mut reply = match answer {
        Ok(answer) => answer,
        Err(error) => json!({ "error": error }),
    };
    reply["ok"] = json!(reply.get("error").is_none());
    reply["t"] = json!(FEATURE);
    reply["reqId"] = v["reqId"].clone();
    reply
}

#[cfg(test)]
mod tests {
    use super::*;

    fn ask(trust: Option<bool>) -> Value {
        let mut v = json!({ "reqId": "r1", "ssh": { "host": "web-1", "user": "deploy",
            "port": 22, "key": "", "dir": "/srv/web" } });
        if let Some(trust) = trust {
            v["trustHost"] = json!(trust);
        }
        v
    }

    #[test]
    fn a_good_login_answers_with_nothing_to_fix() {
        let sent = reply(&ask(None), |_, ssh, trust| {
            assert_eq!((ssh.host.as_str(), ssh.dir.as_str()), ("web-1", "/srv/web"));
            assert!(!trust);
            Ok(json!({}))
        });
        assert_eq!(
            sent,
            json!({ "t": "checkSshProject", "reqId": "r1", "ok": true })
        );
    }

    #[test]
    fn a_fault_and_a_question_are_passed_on() {
        let fault = json!({ "field": "user", "words": "web-1 refused the login" });
        let sent = reply(&ask(Some(true)), |_, _, trust| {
            assert!(trust);
            Ok(json!({ "fault": fault }))
        });
        assert_eq!((&sent["ok"], &sent["fault"]), (&json!(true), &fault));

        let needs = json!({ "kind": "trustHost", "keyType": "ED25519", "fingerprint": "SHA256:x" });
        let sent = reply(&ask(None), |_, _, _| Ok(json!({ "needs": needs })));
        assert_eq!(sent["needs"], needs);
    }

    #[test]
    fn what_cannot_be_asked_is_an_error() {
        let sent = reply(&ask(None), |_, _, _| Err("Enter a host".into()));
        assert_eq!(
            sent,
            json!({ "t": "checkSshProject", "reqId": "r1", "ok": false, "error": "Enter a host" })
        );
        assert_eq!(
            reply(&json!({ "ssh": 1 }), |_, _, _| unreachable!())["ok"],
            false
        );
    }
}
