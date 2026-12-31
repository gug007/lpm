//! `lpm logs` while looking up what each service runs takes too long.
#![cfg(unix)]

use serde_json::{json, Value};
use std::io::{BufRead, BufReader, Write};
use std::os::unix::net::{UnixListener, UnixStream};
use std::path::Path;
use std::process::Command;

/// Answers as the session daemon does, but hangs up on a request for details.
fn answer(stream: UnixStream) {
    let mut line = String::new();
    BufReader::new(&stream).read_line(&mut line).unwrap();
    let Ok(request) = serde_json::from_str::<Value>(&line) else {
        return;
    };
    let reply = match request["op"].as_str() {
        Some("panes") if request["detail"] == true => return,
        Some("panes") => json!({"ok": true, "panes": [
            {"id": "%0", "service": "api", "started": 1},
            {"id": "%1", "service": "web", "started": 1},
        ]}),
        Some("capture") if request["pane"] == "%0" => json!({"ok": true, "text": "api is up"}),
        Some("capture") => json!({"ok": true, "text": "web is up"}),
        _ => json!({"ok": false}),
    };
    let _ = writeln!(&stream, "{reply}");
}

fn logs(dir: &Path, args: &[&str]) -> (String, String) {
    let out = Command::new(env!("CARGO_BIN_EXE_lpm"))
        .args(["logs", "-p", "shop"])
        .args(args)
        .env("LPM_DIR", dir)
        .env("LPM_SOCKET_PATH", dir.join("lpm.sock"))
        .env("HOME", dir)
        .current_dir(dir)
        .output()
        .unwrap();
    (
        String::from_utf8(out.stdout).unwrap(),
        String::from_utf8(out.stderr).unwrap(),
    )
}

#[test]
fn running_services_show_their_output_without_details() {
    let dir = tempfile::tempdir().unwrap();
    std::fs::create_dir(dir.path().join("projects")).unwrap();
    std::fs::write(
        dir.path().join("projects/shop.yml"),
        format!(
            "name: shop\nroot: {}\nservices:\n  api: node api.js\n  web: node web.js\n",
            dir.path().display()
        ),
    )
    .unwrap();
    let daemon = UnixListener::bind(dir.path().join("lpm-sessions.sock")).unwrap();
    std::thread::spawn(move || daemon.incoming().flatten().for_each(answer));

    let (out, err) = logs(dir.path(), &[]);
    assert_eq!(out, "api\napi is up\n\nweb\nweb is up\n", "{err}");
    let (out, err) = logs(dir.path(), &["web"]);
    assert_eq!(out, "web is up\n", "{err}");
}
