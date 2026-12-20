#[cfg(unix)]
use super::chrome;
use super::testing::TestBrowser;
use std::net::{Ipv4Addr, TcpStream};
#[cfg(unix)]
use std::time::Duration;

#[test]
#[ignore = "starts the installed Chrome: run with LPM_HEADLESS=1 cargo test -- --ignored agentbrowser"]
fn the_first_connection_starts_chrome_behind_the_gateway() {
    let browser = TestBrowser::new();
    let slot = browser.slot.clone();
    assert!(!slot.running());

    let version = browser.get("/json/version");
    let version: serde_json::Value = serde_json::from_str(&version).unwrap();
    let ws = version["webSocketDebuggerUrl"]
        .as_str()
        .unwrap()
        .to_string();
    assert!(
        ws.starts_with(&format!("ws://127.0.0.1:{}/devtools/browser/", slot.port)),
        "clients are sent back to the gateway, not Chrome's own port: {ws}"
    );
    assert!(slot.running());

    let stream = TcpStream::connect((Ipv4Addr::LOCALHOST, slot.port)).unwrap();
    let (mut socket, _) = tungstenite::client(ws, stream).unwrap();
    socket
        .send(tungstenite::Message::text(
            r#"{"id":7,"method":"Target.createTarget","params":{"url":"about:blank"}}"#,
        ))
        .unwrap();
    let reply = loop {
        let message = socket.read().unwrap();
        let value: serde_json::Value = serde_json::from_str(message.to_text().unwrap()).unwrap();
        if value["id"] == 7 {
            break value;
        }
    };
    assert!(reply["result"]["targetId"].is_string(), "{reply}");
    drop(socket);

    slot.stop();
    assert!(!slot.running());
    assert!(
        slot.dir.join("Default").is_dir(),
        "the profile folder stays for the next start"
    );
}

#[cfg(unix)]
#[test]
#[ignore = "starts the installed Chrome: run with LPM_HEADLESS=1 cargo test -- --ignored agentbrowser"]
fn chrome_opens_no_port_of_its_own() {
    let browser = TestBrowser::new();
    let slot = browser.slot.clone();
    browser.get("/json/version");
    assert!(matches!(slot.reach(), Some(super::reach::Reach::Pipe(_))));
    assert!(!slot.dir.join("DevToolsActivePort").exists());
}

#[cfg(unix)]
#[test]
#[ignore = "starts the installed Chrome: run with LPM_HEADLESS=1 cargo test -- --ignored agentbrowser"]
fn a_chrome_an_older_lpm_left_with_a_port_is_replaced() {
    let browser = TestBrowser::new();
    let slot = browser.slot.clone();
    std::fs::create_dir_all(&slot.dir).unwrap();
    let bin = chrome::find().unwrap();
    let mut old = crate::osproc::command(&bin)
        .arg(format!("--user-data-dir={}", slot.dir.display()))
        .args([
            "--remote-debugging-port=0",
            "--no-first-run",
            "--headless=new",
        ])
        .spawn()
        .unwrap();
    let found = (0..100).any(|_| {
        std::thread::sleep(Duration::from_millis(100));
        chrome::left_running(&slot.dir).is_some()
    });
    assert!(found, "the old one is up");
    browser.get("/json/version");
    assert!(chrome::left_running(&slot.dir).is_none());
    assert!(old.try_wait().unwrap().is_some(), "it closed");
    assert!(slot.running());
}

#[test]
fn web_pages_and_other_names_are_turned_away_before_chrome_starts() {
    use std::io::{Read, Write};
    let dir = tempfile::tempdir().unwrap();
    let slot = super::testing::slot_on_gateway(dir.path());
    let own = format!("127.0.0.1:{}", slot.port);
    let page = "Origin: https://evil.example\r\n";
    let frame = "Sec-Fetch-Site: cross-site\r\n";
    for (host, extra) in [(&*own, page), (&*own, frame), ("evil.example", "")] {
        let mut stream = TcpStream::connect((Ipv4Addr::LOCALHOST, slot.port)).unwrap();
        let head = format!("GET /json/version HTTP/1.1\r\nHost: {host}\r\n{extra}\r\n");
        stream.write_all(head.as_bytes()).unwrap();
        let mut reply = String::new();
        stream.read_to_string(&mut reply).unwrap();
        assert!(reply.starts_with("HTTP/1.1 403"), "{host} {extra}: {reply}");
    }
    assert!(!slot.running());
}

#[cfg(target_os = "linux")]
#[test]
#[ignore = "asks as another account: needs curl and sudo without a password"]
fn another_account_is_turned_away() {
    let dir = tempfile::tempdir().unwrap();
    let slot = super::testing::slot_on_gateway(dir.path());
    let url = format!("http://127.0.0.1:{}/json/version", slot.port);
    let ask = |program: &str, args: &[&str]| {
        let out = std::process::Command::new(program)
            .args(args)
            .args(["-s", "-w", " %{http_code}", &url])
            .output()
            .unwrap();
        String::from_utf8(out.stdout).unwrap()
    };
    let other = ask("sudo", &["-n", "-u", "nobody", "curl"]);
    assert!(other.contains("of the account lpm runs as"), "{other}");
    assert!(other.ends_with(" 403"), "{other}");
    let own = ask("curl", &[]);
    assert!(!own.ends_with(" 403"), "{own}");
}
