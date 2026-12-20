//! The host moved its listener to another port (peer/hostport.rs) and said so
//! first. The connection it said it on is about to drop, and the reconnect dials
//! whatever port the saved entry holds, so saving it here is all following takes.
use super::{persist_entry, PeerClientHub};
use serde_json::Value;

pub(super) fn follow(hub: &PeerClientHub, slug: &str, v: &Value) {
    if let Some(port) = port_of(v) {
        persist_entry(hub, slug, |p| std::mem::replace(&mut p.port, port) != port);
    }
}

fn port_of(v: &Value) -> Option<u16> {
    let port = v.get("port").and_then(Value::as_u64)?;
    u16::try_from(port).ok().filter(|p| *p != 0)
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn a_port_outside_the_range_is_ignored() {
        assert_eq!(
            port_of(&json!({ "t": "hostPort", "port": 32312 })),
            Some(32312)
        );
        for bad in [
            json!(0),
            json!(70000),
            json!(-1),
            json!("32312"),
            Value::Null,
        ] {
            assert_eq!(port_of(&json!({ "t": "hostPort", "port": bad })), None);
        }
    }
}
