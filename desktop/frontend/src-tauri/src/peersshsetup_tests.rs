use super::*;

#[test]
fn reads_the_install_scripts_progress() {
    assert_eq!(
        parse_line("LPM_BYTES:1048576:38681909"),
        Some(Line::Bytes(1048576, 38681909))
    );
    assert_eq!(parse_line("LPM_BYTES:   512:0"), Some(Line::Bytes(512, 0)));
    assert_eq!(parse_line("LPM_STEP:install"), Some(Line::Installing));
    assert_eq!(
        parse_line("==> Installing runtime dependencies: xvfb git"),
        Some(Line::Phase("Installing the system libraries lpm needs"))
    );
    assert_eq!(
        parse_line("==> Restarting lpm (running agents stop; …)"),
        Some(Line::Phase("Starting lpm"))
    );
    assert_eq!(
        parse_line("==> Recording SHELL=/bin/bash in /etc/lpm/host.env"),
        None
    );
    assert_eq!(parse_line("Welcome to Ubuntu"), None);
    assert_eq!(parse_line("LPM_BYTES:garbage"), None);
}

#[test]
fn the_questions_reach_the_ui_in_its_own_shape() {
    assert_eq!(
        needs(Need::TrustHost {
            key_type: Some("ED25519".into()),
            fingerprint: Some("SHA256:abc".into())
        }),
        json!({ "needs": { "kind": "trustHost", "keyType": "ED25519", "fingerprint": "SHA256:abc" } })
    );
    assert_eq!(
        needs(Need::SudoPassword { retry: true }),
        json!({ "needs": { "kind": "sudoPassword", "retry": true } })
    );
    let p = Progress {
        bytes: Some(5),
        total: Some(10),
        ..progress(Step::Download, State::Active, None)
    };
    assert_eq!(
        serde_json::to_value(p).unwrap(),
        json!({ "step": "download", "state": "active", "bytes": 5, "total": 10 })
    );
}

#[test]
fn answers_arrive_from_the_ui_with_any_field_missing() {
    let a: Answers = serde_json::from_value(json!({ "sudoPassword": "pw" })).unwrap();
    assert_eq!(a.sudo_password, "pw");
    assert!(a.password.is_empty() && !a.trust_host);
}

fn target() -> SshTarget {
    SshTarget {
        host: "build-box".into(),
        user: "deploy".into(),
        port: 0,
        key: String::new(),
    }
}

#[test]
fn a_host_job_stopped_by_sudo_asks_for_its_password() {
    let t = target();
    assert_eq!(host_job(&t, None, Ok(())), Ok(Value::Null));
    assert_eq!(
        host_job(&t, None, Err("sudo: a password is required".into())),
        Ok(json!({ "needs": { "kind": "sudoPassword", "retry": false } }))
    );
    assert_eq!(
        host_job(
            &t,
            Some("pw"),
            Err("Sorry, try again.\nsudo: 1 incorrect password attempt".into())
        ),
        Ok(json!({ "needs": { "kind": "sudoPassword", "retry": true } }))
    );
    assert_eq!(
        host_job(&t, None, Err("tar: EOF".into())),
        Err("tar: EOF".into())
    );
}
