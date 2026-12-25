use super::*;

fn target(host: &str) -> SshTarget {
    SshTarget {
        host: host.into(),
        user: "deploy".into(),
        port: 2222,
        key: String::new(),
    }
}

fn server() -> PeerEntry {
    PeerEntry {
        slug: "aabbccdd".into(),
        alias: "cloud-1".into(),
        host: "203.0.113.20".into(),
        port: 8766,
        device_id: "device".into(),
        token: "token".into(),
        host_id: "host".into(),
        tls_fp: Some("fp".into()),
        enabled: true,
        ssh: target("203.0.113.20"),
        ..Default::default()
    }
}

#[test]
fn a_new_address_keeps_the_name_the_pairing_and_the_certificate() {
    let mut cfg = peer::PeerConfig {
        peers: vec![server()],
        ..Default::default()
    };
    assert_eq!(
        save(&mut cfg, "aabbccdd", &target(" 203.0.113.99 ")),
        Ok(true)
    );
    let now = &cfg.peers[0];
    assert_eq!(now.host, "203.0.113.99");
    assert_eq!(now.ssh.port, 2222);
    let before = server();
    assert_eq!(
        (
            &now.slug,
            &now.alias,
            &now.token,
            &now.host_id,
            &now.tls_fp,
            now.port
        ),
        (
            &before.slug,
            &before.alias,
            &before.token,
            &before.host_id,
            &before.tls_fp,
            before.port
        )
    );
}

#[test]
fn a_paused_server_stays_paused_at_its_new_address() {
    let mut cfg = peer::PeerConfig {
        peers: vec![PeerEntry {
            enabled: false,
            ..server()
        }],
        ..Default::default()
    };
    assert_eq!(
        save(&mut cfg, "aabbccdd", &target("203.0.113.99")),
        Ok(false)
    );
    assert!(!cfg.peers[0].enabled);
}

#[test]
fn only_a_machine_reached_over_ssh_has_an_address_to_change() {
    let mut cfg = peer::PeerConfig {
        peers: vec![PeerEntry {
            ssh: SshTarget::default(),
            ..server()
        }],
        ..Default::default()
    };
    assert!(save(&mut cfg, "aabbccdd", &target("203.0.113.99")).is_err());
    assert_eq!(cfg.peers[0].host, "203.0.113.20");
}

#[test]
fn another_lpm_is_told_apart_from_one_that_does_not_answer() {
    assert_eq!(behind(Ok(())), Behind::Same);
    assert_eq!(behind(Err(ANOTHER_LPM.into())), Behind::Another);
    assert_eq!(behind(Err("Connection refused".into())), Behind::Nobody);
}

#[test]
fn lpms_own_key_is_not_shown_as_something_typed() {
    let own = SshTarget {
        key: crate::sshkey::path().to_string_lossy().into_owned(),
        ..target("build-box")
    };
    assert_eq!(typed_target(&own).unwrap().key, "");
    let theirs = SshTarget {
        key: "~/.ssh/deploy".into(),
        ..target("build-box")
    };
    assert_eq!(typed_target(&theirs).unwrap().key, "~/.ssh/deploy");
    assert!(typed_target(&SshTarget::default()).is_none());
}
