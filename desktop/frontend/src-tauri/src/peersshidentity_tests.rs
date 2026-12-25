use super::*;
use serde_json::json;

fn target(host: &str, port: u16) -> SshTarget {
    SshTarget {
        host: host.into(),
        user: "deploy".into(),
        port,
        key: String::new(),
    }
}

fn refusal(name: &str) -> String {
    format!("Host key for {name} has changed and you have requested strict checking.\n")
}

#[test]
fn the_entry_is_named_the_way_ssh_saved_it() {
    let build = target("build-box", 0);
    let command = |stderr: &str| forget_command(&build, stderr);
    assert_eq!(
        command(&refusal("build-box")).as_deref(),
        Some("ssh-keygen -R build-box")
    );
    let named = if cfg!(windows) {
        r#"ssh-keygen -R "[10.0.0.7]:2222""#
    } else {
        "ssh-keygen -R '[10.0.0.7]:2222'"
    };
    assert_eq!(command(&refusal("[10.0.0.7]:2222")).as_deref(), Some(named));
    assert_eq!(
        command("ECDSA host key for [10.0.0.7]:2222 has changed and you have").as_deref(),
        Some(named),
        "older versions of ssh name the key's type"
    );
}

#[test]
fn a_port_typed_here_is_part_of_the_name_when_ssh_gave_none() {
    let command = |port| forget_command(&target("10.0.0.7", port), "").unwrap();
    assert_eq!(command(0), "ssh-keygen -R 10.0.0.7");
    assert_eq!(command(22), "ssh-keygen -R 10.0.0.7");
    assert!(command(2222).contains("[10.0.0.7]:2222"));
}

#[cfg(unix)]
#[test]
fn whatever_the_host_holds_stays_one_quoted_word() {
    for (host, word) in [
        ("a; echo b", "'a; echo b'"),
        ("$(id)", "'$(id)'"),
        ("`id`", "'`id`'"),
        ("a&&b", "'a&&b'"),
        ("it's", r"'it'\''s'"),
        ("*", "'*'"),
    ] {
        assert_eq!(
            forget_command(&target(host, 0), "").unwrap(),
            format!("ssh-keygen -R {word}")
        );
    }
}

#[test]
fn a_host_that_reads_as_an_option_or_types_keys_gets_no_command() {
    assert_eq!(forget_command(&target("-oProxyCommand=x", 0), ""), None);
    assert_eq!(forget_command(&target("a\u{3}b", 0), ""), None);
    assert_eq!(forget_command(&target("a\nb", 0), ""), None);
}

#[test]
fn a_name_ssh_could_not_have_printed_is_not_taken() {
    let command = forget_command(&target("build-box", 0), &refusal("x; echo y")).unwrap();
    assert_eq!(command, "ssh-keygen -R build-box");
}

#[test]
fn windows_gets_quotes_all_its_shells_read() {
    assert_eq!(
        quoted("[10.0.0.7]:2222", true).as_deref(),
        Some("\"[10.0.0.7]:2222\"")
    );
    for unsafe_there in ["a\"b", "$env:X", "a`b", "%USERNAME%", "C:\\keys\\"] {
        assert_eq!(quoted(unsafe_there, true), None, "{unsafe_there}");
    }
}

#[test]
fn an_entry_kept_in_another_file_is_removed_there() {
    let usual = crate::config::expand_home("~/.ssh/known_hosts");
    let build = target("build-box", 0);
    let with = |file: &str| {
        let stderr = format!(
            "Offending ED25519 key in {file}:12\n{}",
            refusal("build-box")
        );
        forget_command(&build, &stderr).unwrap()
    };
    assert_eq!(with(&usual), "ssh-keygen -R build-box");
    assert_eq!(
        with("/etc/ssh/ssh_known_hosts"),
        "ssh-keygen -f /etc/ssh/ssh_known_hosts -R build-box"
    );
}

#[test]
fn only_a_refused_identity_is_one() {
    let t = target("build-box", 0);
    assert_eq!(
        serde_json::to_value(refused(&t, &SshFailure::ChangedHost, "")).unwrap(),
        json!({ "kind": "changed", "command": "ssh-keygen -R build-box" })
    );
    assert_eq!(
        serde_json::to_value(refused(&t, &SshFailure::UnknownHost, "")).unwrap(),
        json!({ "kind": "unknown" })
    );
    for other in [
        SshFailure::Unreachable,
        SshFailure::NotFound,
        SshFailure::Other,
        SshFailure::Refused { password: false },
    ] {
        assert_eq!(refused(&t, &other, ""), None);
    }
}
