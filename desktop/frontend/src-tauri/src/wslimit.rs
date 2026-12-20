//! How much a connection may send before it says who it is. The WebSocket
//! library takes 64 MB a message, which anyone who reaches the port could have
//! lpm hold and parse; signing in takes a few short fields.
use tungstenite::protocol::WebSocketConfig;
use tungstenite::WebSocket;

pub(crate) const SIGN_IN_MESSAGE: usize = 64 * 1024;

/// What to accept a connection with.
pub(crate) fn signing_in() -> Option<WebSocketConfig> {
    Some(
        WebSocketConfig::default()
            .max_message_size(Some(SIGN_IN_MESSAGE))
            .max_frame_size(Some(SIGN_IN_MESSAGE)),
    )
}

/// The usual limits again, for a connection that has signed in: a phone's photo
/// or a computer's config is far bigger.
pub(crate) fn signed_in<S>(ws: &mut WebSocket<S>) {
    ws.set_config(|config| *config = WebSocketConfig::default());
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::net::{TcpListener, TcpStream};
    use tungstenite::{Error, Message};

    /// What a server reads of a message `size` long.
    fn read_of(size: usize, has_signed_in: bool) -> Result<usize, Error> {
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let addr = listener.local_addr().unwrap();
        let client = std::thread::spawn(move || {
            let tcp = TcpStream::connect(addr).unwrap();
            let (mut ws, _) = tungstenite::client(format!("ws://{addr}/"), tcp).unwrap();
            let _ = ws.send(Message::text("x".repeat(size)));
            let _ = ws.read();
        });
        let (stream, _) = listener.accept().unwrap();
        let mut ws = tungstenite::accept_with_config(stream, signing_in()).unwrap();
        if has_signed_in {
            signed_in(&mut ws);
        }
        let read = ws.read().map(|m| m.len());
        drop(ws);
        client.join().unwrap();
        read
    }

    #[test]
    fn a_long_message_is_read_only_once_signed_in() {
        let long = SIGN_IN_MESSAGE + 1;
        assert!(matches!(read_of(long, false), Err(Error::Capacity(_))));
        assert_eq!(read_of(SIGN_IN_MESSAGE, false).unwrap(), SIGN_IN_MESSAGE);
        assert_eq!(read_of(20 << 20, true).ok(), None, "one frame past 16 MB");
        assert_eq!(read_of(10 << 20, true).unwrap(), 10 << 20);
    }

    /// RUSTSEC-2026-0650: nested like this, a message got past the parser's depth
    /// limit and ran the thread out of stack, which ends the whole app.
    #[test]
    fn deeply_nested_json_is_refused_rather_than_crashing() {
        let mut nested = "1".to_string();
        for _ in 0..40 {
            let text = format!("{}{nested}{}", "[".repeat(120), "]".repeat(120))
                .replace('\\', "\\u005c")
                .replace('"', "\\u0022");
            nested = format!(r#"{{"$serde_json::private::RawValue":"{text}"}}"#);
            if nested.len() > 4 << 20 {
                break;
            }
        }
        let parsed =
            std::thread::spawn(move || serde_json::from_str::<serde_json::Value>(&nested).is_err());
        assert!(parsed.join().unwrap());
    }
}
