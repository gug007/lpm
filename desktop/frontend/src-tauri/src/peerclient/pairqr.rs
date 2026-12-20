//! The QR code for pairing a phone with a connected computer, drawn here. That
//! computer sends a drawing too, but it's markup this app would put in its own
//! page, where whatever else it held would run.
use serde_json::{json, Value};

const PAIR_LINK: &str = "lpm://pair?";
const SIZE: u32 = 220;

/// The host's pairing answer with its drawing replaced by ours, or by none when
/// its link isn't one a phone pairs with: the code can still be typed.
pub(super) fn with_own_qr(mut payload: Value) -> Value {
    let drawn = payload["url"]
        .as_str()
        .filter(|url| url.starts_with(PAIR_LINK))
        .and_then(|url| crate::remote::qr_svg(url, SIZE, qrcode::EcLevel::M));
    if let Some(answer) = payload.as_object_mut() {
        answer.insert("svg".into(), json!(drawn));
    }
    payload
}

#[cfg(test)]
mod tests {
    use super::*;

    const HOSTILE: &str = "<svg><image href=\"x\" onerror=\"run()\"/></svg>";

    #[test]
    fn the_hosts_drawing_is_replaced_by_one_of_its_link() {
        let url = "lpm://pair?p=8765&c=ABCD1234&h=100.64.0.5&f=00ff";
        let out = with_own_qr(json!({ "code": "ABCD1234", "url": url, "svg": HOSTILE }));
        assert_eq!(out["code"], "ABCD1234");
        assert_eq!(
            out["svg"].as_str(),
            crate::remote::qr_svg(url, SIZE, qrcode::EcLevel::M).as_deref()
        );
        assert!(out["svg"].as_str().unwrap().contains("<svg"));
    }

    #[test]
    fn a_link_no_phone_pairs_with_gets_no_drawing() {
        for url in [json!("https://example.com/"), Value::Null, json!(7)] {
            let out = with_own_qr(json!({ "url": url, "svg": HOSTILE }));
            assert!(out["svg"].is_null(), "{out}");
        }
        assert!(with_own_qr(json!({ "svg": HOSTILE }))["svg"].is_null());
        assert_eq!(with_own_qr(json!("odd")), json!("odd"));
    }
}
