// A phone sharing this machine's tabs (remote/tab_share.rs speaks the
// protocol). A paired phone already runs this machine's terminals, so it shares
// a tab here, lets people in and ends it as this machine's own window does.
//
// What a phone shares lasts as what is shared here does: until it's stopped,
// its tab closes or lpm quits. A phone comes and goes all day, so it hears about
// someone at the door from a notification rather than keeping the share alive.
use super::*;

// What a phone sends: lpm.cx's join page, as the desktop's shareLink makes it.
const LINK_PREFIX: &str = "https://lpm.cx/join#";
// The QR code's link carries only what the relay's page reads, with the names
// cut short, so a camera reads it easily (the desktop's phoneShareLink).
const QR_FIELDS: [&str; 5] = ["v", "s", "u", "r", "k"];
const QR_NAMES: [&str; 3] = ["n", "l", "j"];
const QR_NAME_BYTES: usize = 24;

/// Someone at the door of a shared tab, for a phone's notification.
pub(crate) struct Knock {
    pub key: String,
    pub title: String,
    pub body: String,
}

fn via_name(via: Via) -> &'static str {
    match via {
        Via::Browser => "a browser",
        Via::Lpm => "lpm",
    }
}

fn from_line(via: Via, project: &str) -> String {
    if project.is_empty() {
        format!("From {}", via_name(via))
    } else {
        format!("From {} · {project}", via_name(via))
    }
}

pub(super) fn join_knock(w: &Waiting, s: &Share) -> Knock {
    let mut body = from_line(w.via, &s.project);
    if !w.code.is_empty() {
        body.push_str(&format!(". They see {}", w.code));
    }
    Knock {
        key: format!("share:{}", w.id),
        title: format!("{} wants to join {}", w.name, s.label),
        body,
    }
}

pub(super) fn ask_knock(g: &Guest, s: &Share) -> Knock {
    Knock {
        key: format!("share:ask:{}", g.id),
        title: format!("{} asks to type in {}", g.name, s.label),
        body: format!(
            "{}. Only {} gets the keyboard, until you take it back.",
            from_line(g.via, &s.project),
            g.name
        ),
    }
}

/// The shares here as a phone lists them: the desktop's rows with the links a
/// phone sends and shows in place of the raw invite.
pub(crate) fn phone_listing(app: &AppHandle) -> Value {
    let Value::Array(rows) = listing(app) else {
        return Value::Array(Vec::new());
    };
    Value::Array(rows.into_iter().map(phone_row).collect())
}

fn phone_row(mut row: Value) -> Value {
    let invite = row
        .get("invite")
        .and_then(Value::as_str)
        .unwrap_or_default()
        .to_string();
    if let Some(o) = row.as_object_mut() {
        o.remove("invite");
        o.insert("link".into(), json!(share_link(&invite)));
        o.insert("qrLink".into(), json!(qr_link(&invite)));
    }
    row
}

fn share_link(invite: &str) -> String {
    match invite.strip_prefix(INVITE_PREFIX) {
        Some(payload) => format!("{LINK_PREFIX}{payload}"),
        None => invite.to_string(),
    }
}

/// The QR code's link, only for an invite a browser can open: one without the
/// relay opens only in lpm, on a computer, never from a phone's camera.
fn qr_link(invite: &str) -> Option<String> {
    use base64::Engine as _;
    let engine = base64::engine::general_purpose::URL_SAFE_NO_PAD;
    let payload = invite.strip_prefix(INVITE_PREFIX)?;
    let o: Value = serde_json::from_slice(&engine.decode(payload).ok()?).ok()?;
    if ["u", "r", "k"].iter().any(|k| !o[*k].is_string()) {
        return None;
    }
    let mut short = json!({});
    for key in QR_FIELDS {
        short[key] = o[key].clone();
    }
    for key in QR_NAMES {
        let name = clipped(&shown(o[key].as_str().unwrap_or_default()), QR_NAME_BYTES);
        if !name.is_empty() {
            short[key] = json!(name);
        }
    }
    Some(format!("{LINK_PREFIX}{}", engine.encode(short.to_string())))
}

fn shown(text: &str) -> String {
    printable(text, MAX_SHOWN).trim().to_string()
}

fn clipped(text: &str, max_bytes: usize) -> String {
    if text.len() <= max_bytes {
        return text.to_string();
    }
    let mut kept = String::new();
    for ch in text.chars() {
        if kept.len() + ch.len_utf8() + '…'.len_utf8() > max_bytes {
            break;
        }
        kept.push(ch);
    }
    format!("{}…", kept.trim_end())
}

/// `shareTab`: share one of this machine's tabs and answer with every share.
pub(crate) fn share_tab(app: &AppHandle, v: &Value) -> Result<Value, String> {
    let s = |k: &str| v.get(k).and_then(Value::as_str).unwrap_or_default();
    start(app, s("id"), s("project"), s("label"), false)?;
    Ok(phone_listing(app))
}

/// `shareEdit`: one change to a share, made as a paired machine makes it.
pub(crate) fn share_edit(app: &AppHandle, v: &Value) -> Result<Value, String> {
    let op = v.get("op").and_then(Value::as_str).unwrap_or_default();
    let cmd = match op {
        "stop" => "peer_share_stop",
        "canType" => "peer_share_set_can_type",
        "respond" => "peer_share_respond",
        "guestCanType" => "peer_share_set_guest_can_type",
        "declineAsk" => "peer_share_decline_ask",
        "removeGuest" => "peer_share_remove_guest",
        "takeKeyboards" => "peer_share_take_keyboards",
        _ => return Err("Update lpm on this computer to do that.".into()),
    };
    let mut args = v.clone();
    args["id"] = v.get("share").cloned().unwrap_or(Value::Null);
    answer_machine(app, cmd, &args).unwrap_or_else(|| Err("Unknown change.".into()))?;
    Ok(phone_listing(app))
}

#[cfg(test)]
mod tests {
    use super::*;
    use base64::Engine as _;

    fn invite(payload: Value) -> String {
        let engine = base64::engine::general_purpose::URL_SAFE_NO_PAD;
        format!("{INVITE_PREFIX}{}", engine.encode(payload.to_string()))
    }

    fn decoded(link: &str) -> Value {
        let payload = link.strip_prefix(LINK_PREFIX).unwrap();
        let engine = base64::engine::general_purpose::URL_SAFE_NO_PAD;
        serde_json::from_slice(&engine.decode(payload).unwrap()).unwrap()
    }

    #[test]
    fn the_link_carries_the_whole_invite_in_its_fragment() {
        assert_eq!(share_link("lpm-share:abc_-1"), "https://lpm.cx/join#abc_-1");
        assert_eq!(share_link("odd"), "odd");
    }

    #[test]
    fn only_an_invite_a_browser_opens_gets_a_qr_code() {
        let lan = invite(json!({ "v": 1, "h": ["10.0.0.2"], "p": 8766, "s": "sek", "f": "ab" }));
        assert_eq!(qr_link(&lan), None);
    }

    #[test]
    fn the_qr_code_keeps_what_the_relay_page_reads_with_short_names() {
        let relayed = invite(json!({ "v": 1, "h": ["10.0.0.2"], "p": 8766, "s": "sek",
            "f": "ab", "u": "https://relay.example", "r": "room1", "k": "key1",
            "n": "Maya's MacBook Pro with a long name", "l": "claude", "j": "" }));
        let qr = decoded(&qr_link(&relayed).unwrap());
        assert_eq!(
            qr,
            json!({ "v": 1, "s": "sek", "u": "https://relay.example", "r": "room1",
                "k": "key1", "n": "Maya's MacBook Pro wi…", "l": "claude" })
        );
        assert!(qr["n"].as_str().unwrap().len() <= QR_NAME_BYTES);
    }

    #[test]
    fn a_clipped_name_never_splits_a_character() {
        assert_eq!(clipped("🦊🌵🎈🚲🦊🌵🎈", 24), "🦊🌵🎈🚲🦊…");
        assert_eq!(clipped("short", 24), "short");
    }

    #[test]
    fn a_knock_names_the_person_the_tab_and_the_four_emoji() {
        let mut reg = Registry::default();
        let share = reg.start("web-1", "storefront", "claude", 0, false);
        let secret = reg.share(&share).unwrap().secret.clone();
        let ticket = reg
            .begin_join(&secret, "Sam", "🦊 🌵 🎈 🚲", Via::Browser)
            .ok()
            .unwrap();
        let w = reg.waiting.iter().find(|w| w.id == ticket.id).unwrap();
        let knock = join_knock(w, reg.share(&share).unwrap());
        assert_eq!(knock.title, "Sam wants to join claude");
        assert_eq!(
            knock.body,
            "From a browser · storefront. They see 🦊 🌵 🎈 🚲"
        );
        assert_eq!(knock.key, format!("share:{}", ticket.id));

        let (guest, _) = reg.admit(&share, "Ana", Via::Lpm, false).unwrap();
        let s = reg.share(&share).unwrap();
        let g = s.guests.iter().find(|g| g.id == guest).unwrap();
        let ask = ask_knock(g, s);
        assert_eq!(ask.title, "Ana asks to type in claude");
        assert_eq!(
            ask.body,
            "From lpm · storefront. Only Ana gets the keyboard, until you take it back."
        );
    }
}
