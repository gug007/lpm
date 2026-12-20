// `agent_browser --request-hex=<json>`: what `lpm browser` asks the app.
// The request names the project (the CLI sends its tab's LPM_PROJECT_NAME or
// --project) and an action: status, open (with an optional url), stop, use
// (with mode "lpm" or "my-chrome") or extension (set up the lpm extension).
// The reply is one JSON line, `{ ok, … }` or `{ ok: false, error }`.

use super::mychrome;
use serde::Deserialize;
use serde_json::{json, Value};

#[derive(Deserialize)]
struct Ask {
    action: String,
    #[serde(default)]
    project: String,
    #[serde(default)]
    url: String,
    #[serde(default)]
    mode: String,
}

pub(crate) fn cmd_agent_browser(args: &[String]) -> String {
    let (_, options) = crate::socketsrv::parse_options(args);
    let Some(raw) = options.get("request") else {
        return "ERROR: missing --request-hex".into();
    };
    let reply = serde_json::from_str::<Ask>(raw)
        .map_err(|e| format!("invalid request: {e}"))
        .and_then(|ask| answer(&ask))
        .unwrap_or_else(|error| json!({ "ok": false, "error": error }));
    reply.to_string()
}

pub(super) fn act(project: &str, action: &str, url: &str, mode: &str) -> Result<Value, String> {
    answer(&Ask {
        action: action.into(),
        project: project.into(),
        url: url.into(),
        mode: mode.into(),
    })
}

fn answer(ask: &Ask) -> Result<Value, String> {
    if ask.project.is_empty() {
        return Err("run this in a project's terminal, or name the project with --project".into());
    }
    let slot = super::slot_for(&ask.project)?;
    let mine = mychrome::uses(&slot.owner);
    match ask.action.as_str() {
        "status" => {}
        "open" if mine => {
            mychrome::open(&slot.owner, normalize(&ask.url)?.as_deref(), true)?;
        }
        "open" => slot.open(normalize(&ask.url)?.as_deref())?,
        "stop" if mine => mychrome::stop(&slot.owner),
        "stop" => slot.stop(),
        "use" => match ask.mode.as_str() {
            "my-chrome" => {
                mychrome::set(&slot.owner, true)?;
                slot.stop();
            }
            "lpm" => mychrome::set(&slot.owner, false)?,
            other => return Err(format!("unknown mode {other:?}: use lpm or my-chrome")),
        },
        "extension" => mychrome::prepare()?,
        other => return Err(format!("unknown action {other:?}")),
    }
    let mine = mychrome::uses(&slot.owner);
    let chrome = mychrome::status();
    let running = if mine {
        chrome["connected"].as_bool().unwrap_or(false)
    } else {
        slot.running()
    };
    let kept_open = slot.state().kept_open;
    Ok(json!({
        "ok": true,
        "project": slot.owner,
        "url": slot.url(),
        "mode": super::mode_name(mine),
        "running": running,
        "keptOpen": kept_open,
        "profile": slot.dir.to_string_lossy(),
        "noScreen": super::chrome::no_screen(),
        "myChrome": chrome,
    }))
}

/// A web address to open, with https:// assumed when none is given (http:// for
/// this computer's own servers). Anything that could pass for a Chrome flag, or
/// isn't a web page, is refused.
pub(super) fn normalize(url: &str) -> Result<Option<String>, String> {
    let url = url.trim();
    if url.is_empty() {
        return Ok(None);
    }
    if url.starts_with('-') || url.chars().any(char::is_whitespace) {
        return Err(format!("not a web address: {url:?}"));
    }
    if let Some((scheme, _)) = url.split_once("://") {
        return match scheme.to_ascii_lowercase().as_str() {
            "http" | "https" => Ok(Some(url.to_string())),
            _ => Err(format!(
                "only http and https addresses open here, not {url:?}"
            )),
        };
    }
    let host = url.split(['/', '?', '#']).next().unwrap_or(url);
    let name = host.split(':').next().unwrap_or(host).to_ascii_lowercase();
    let local = name == "localhost"
        || name.ends_with(".localhost")
        || name == "127.0.0.1"
        || host == "[::1]"
        || host.starts_with("[::1]:");
    let scheme = if local { "http" } else { "https" };
    Ok(Some(format!("{scheme}://{url}")))
}

#[cfg(test)]
mod tests {
    use super::normalize;

    #[test]
    fn adds_a_scheme_and_refuses_flags() {
        assert_eq!(normalize("").unwrap(), None);
        assert_eq!(
            normalize("github.com/login").unwrap().as_deref(),
            Some("https://github.com/login")
        );
        assert_eq!(
            normalize("localhost:3000").unwrap().as_deref(),
            Some("http://localhost:3000")
        );
        for local in ["app.localhost:3000/login", "127.0.0.1", "[::1]:8080", "LOCALHOST/x"] {
            assert_eq!(
                normalize(local).unwrap(),
                Some(format!("http://{local}")),
                "{local}"
            );
        }
        assert_eq!(
            normalize("localhost.evil.example").unwrap().as_deref(),
            Some("https://localhost.evil.example")
        );
        assert_eq!(
            normalize("http://example.com").unwrap().as_deref(),
            Some("http://example.com")
        );
        assert!(normalize("--remote-allow-origins=*").is_err());
        assert!(normalize("file:///etc/passwd").is_err());
        assert!(normalize("javascript://x").is_err());
        assert!(normalize("a b").is_err());
    }
}
