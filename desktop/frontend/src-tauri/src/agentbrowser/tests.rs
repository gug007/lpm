use super::{chrome, gateway, Slot, SlotState};
use std::net::{Ipv4Addr, TcpStream};
use std::sync::{Arc, Mutex};
use std::time::Duration;

fn slot_on_gateway(dir: &std::path::Path) -> Arc<Slot> {
    let listener = gateway::bind(None).unwrap();
    let port = listener.local_addr().unwrap().port();
    let slot = Arc::new(Slot {
        owner: "test".into(),
        dir: dir.join("profile"),
        port,
        launch: Mutex::new(()),
        state: Mutex::new(SlotState::default()),
    });
    gateway::serve(listener, slot.clone());
    slot
}

/// Closes the test's Chrome even when an assertion fails first.
struct Closes(Arc<Slot>);

impl Drop for Closes {
    fn drop(&mut self) {
        self.0.stop();
    }
}

/// A GET as an agent's tool makes it, patient enough for a cold Chrome start.
fn get(port: u16, path: &str) -> String {
    chrome::http_within(port, "GET", path, Duration::from_secs(30)).expect("Chrome answers")
}

#[test]
#[ignore = "starts the installed Chrome: run with LPM_HEADLESS=1 cargo test -- --ignored agentbrowser"]
fn the_first_connection_starts_chrome_behind_the_gateway() {
    let dir = tempfile::tempdir().unwrap();
    let slot = slot_on_gateway(dir.path());
    let _closes = Closes(slot.clone());
    assert!(!slot.running());

    let version = get(slot.port, "/json/version");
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
        dir.path().join("profile").join("Default").is_dir(),
        "the profile folder stays for the next start"
    );
}

#[test]
#[ignore = "starts the installed Chrome: run with LPM_HEADLESS=1 cargo test -- --ignored agentbrowser"]
fn a_chrome_left_running_is_adopted_not_started_twice() {
    let dir = tempfile::tempdir().unwrap();
    let first = slot_on_gateway(dir.path());
    let _closes = Closes(first.clone());
    let (port, _) = first.ensure(None).unwrap();

    let second = slot_on_gateway(dir.path());
    let (adopted, _) = second.ensure(None).unwrap();
    assert_eq!(adopted, port);

    first.stop();
    assert!(!second.running());
}
