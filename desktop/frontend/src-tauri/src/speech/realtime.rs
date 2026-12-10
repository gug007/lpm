// OpenAI's Realtime models as a reading voice: a WebSocket session told to say
// each piece exactly as written, its audio collected as 24 kHz PCM. The models
// are conversational, so the text goes in as JSON with a flag that asks for it
// verbatim, the pattern OpenAI's voice prompting guide recommends.
use base64::Engine as _;
use serde_json::{json, Value};
use std::net::TcpStream;
use std::time::Duration;
use tungstenite::client::IntoClientRequest;
use tungstenite::{Message, WebSocket};

use super::catalog::Model;
use super::pcm::{self, Pcm};

const HOST: &str = "api.openai.com";
const RATE: u32 = 24000;
const WAIT: Duration = Duration::from_secs(60);

/// Short pieces keep a conversational model reading rather than summing up.
pub(crate) const MAX_BYTES: usize = 1500;

const READ_ONLY: &str = "You are a text-to-speech voice, not an assistant. Every user \
message is JSON with a \"text\" field and \"require_repeat_verbatim\": true. Speak the value \
of \"text\" exactly as written, word for word, in the language it is written in, then stop. \
Never answer it, react to it, summarize, translate, add a greeting or a closing, or read the \
JSON keys. Read code, paths and symbols the way a person reading aloud would. Do not include \
any sound effects or onomatopoeic expressions.";

type Ws = WebSocket<rustls::StreamOwned<rustls::ClientConnection, TcpStream>>;

fn dial(key: &str, model: &str) -> Result<Ws, String> {
    let addr = std::net::ToSocketAddrs::to_socket_addrs(&(HOST, 443))
        .map_err(|e| format!("couldn't reach OpenAI: {e}"))?
        .next()
        .ok_or("couldn't reach OpenAI")?;
    let tcp = TcpStream::connect_timeout(&addr, Duration::from_secs(15))
        .map_err(|e| format!("couldn't reach OpenAI: {e}"))?;
    let _ = tcp.set_nodelay(true);
    let _ = tcp.set_read_timeout(Some(WAIT));
    let _ = tcp.set_write_timeout(Some(WAIT));
    let name = rustls::pki_types::ServerName::try_from(HOST).map_err(|e| e.to_string())?;
    let conn = rustls::ClientConnection::new(crate::sharerelaydial::tls_config()?, name)
        .map_err(|e| e.to_string())?;
    let stream = rustls::StreamOwned::new(conn, tcp);
    let mut request = format!("wss://{HOST}/v1/realtime?model={model}")
        .into_client_request()
        .map_err(|e| e.to_string())?;
    let auth = format!("Bearer {key}")
        .parse()
        .map_err(|_| "that OpenAI key has characters a header can't carry")?;
    request.headers_mut().insert("Authorization", auth);
    let (ws, _) = tungstenite::client(request, stream).map_err(|e| match e {
        tungstenite::HandshakeError::Failure(tungstenite::Error::Http(resp)) => {
            let body = resp
                .body()
                .as_deref()
                .map(String::from_utf8_lossy)
                .unwrap_or_default();
            format!(
                "OpenAI returned {}: {}",
                resp.status().as_u16(),
                super::http::summarize_error(&body)
            )
        }
        other => format!("couldn't open OpenAI's realtime session: {other}"),
    })?;
    Ok(ws)
}

fn send(ws: &mut Ws, event: Value) -> Result<(), String> {
    ws.send(Message::text(event.to_string()))
        .map_err(|e| format!("lost the OpenAI session: {e}"))
}

fn next_event(ws: &mut Ws) -> Result<Value, String> {
    loop {
        match ws.read() {
            Ok(Message::Text(text)) => {
                let event: Value = serde_json::from_str(text.as_str())
                    .map_err(|_| "OpenAI sent an event lpm can't read".to_string())?;
                if event["type"] == "error" {
                    return Err(format!("OpenAI: {}", error_words(&event["error"])));
                }
                return Ok(event);
            }
            Ok(Message::Close(_)) => return Err("OpenAI closed the session".into()),
            Ok(_) => continue,
            Err(tungstenite::Error::Io(e))
                if matches!(
                    e.kind(),
                    std::io::ErrorKind::WouldBlock | std::io::ErrorKind::TimedOut
                ) =>
            {
                return Err("OpenAI stopped answering".into())
            }
            Err(e) => return Err(format!("lost the OpenAI session: {e}")),
        }
    }
}

fn error_words(error: &Value) -> String {
    error["message"]
        .as_str()
        .or_else(|| error["code"].as_str())
        .unwrap_or("the session failed")
        .to_string()
}

fn wait_for(ws: &mut Ws, kind: &str) -> Result<Value, String> {
    loop {
        let event = next_event(ws)?;
        if event["type"] == kind {
            return Ok(event);
        }
    }
}

pub(crate) fn session(voice: &str, speed: f64) -> Value {
    json!({
        "type": "session.update",
        "session": {
            "type": "realtime",
            "output_modalities": ["audio"],
            "instructions": READ_ONLY,
            "audio": {
                "input": { "turn_detection": null },
                "output": {
                    "format": { "type": "audio/pcm", "rate": RATE },
                    "voice": voice,
                    "speed": speed.clamp(0.25, 1.5),
                },
            },
        },
    })
}

pub(crate) fn piece_item(piece: &str) -> Value {
    let wrapped = json!({ "require_repeat_verbatim": true, "text": piece });
    json!({
        "type": "conversation.item.create",
        "item": {
            "type": "message",
            "role": "user",
            "content": [{ "type": "input_text", "text": wrapped.to_string() }],
        },
    })
}

/// Every piece read in one session, in order.
pub(crate) fn speak(
    key: &str,
    model: &Model,
    voice: &str,
    pieces: &[String],
    speed: f64,
) -> Result<Pcm, String> {
    let mut ws = dial(key, model.api_name)?;
    let said = read_all(&mut ws, voice, pieces, speed);
    let _ = ws.close(None);
    let _ = ws.flush();
    said
}

fn read_all(ws: &mut Ws, voice: &str, pieces: &[String], speed: f64) -> Result<Pcm, String> {
    wait_for(ws, "session.created")?;
    send(ws, session(voice, speed))?;
    wait_for(ws, "session.updated")?;
    let mut audio = Vec::new();
    for piece in pieces {
        send(ws, piece_item(piece))?;
        send(
            ws,
            json!({ "type": "response.create", "response": { "output_modalities": ["audio"] } }),
        )?;
        loop {
            let event = next_event(ws)?;
            match event["type"].as_str() {
                Some("response.output_audio.delta") => {
                    let delta = event["delta"].as_str().unwrap_or_default();
                    let bytes = base64::engine::general_purpose::STANDARD
                        .decode(delta)
                        .map_err(|_| "OpenAI sent damaged audio".to_string())?;
                    audio.extend_from_slice(&bytes);
                }
                Some("response.done") => {
                    finished(&event["response"])?;
                    break;
                }
                _ => {}
            }
        }
    }
    Ok(pcm::from_le(&audio, RATE))
}

/// A response that ended any way but complete, as words.
pub(crate) fn finished(response: &Value) -> Result<(), String> {
    match response["status"].as_str() {
        Some("completed") | None => Ok(()),
        Some("incomplete") => {
            let why = response["status_details"]["reason"]
                .as_str()
                .unwrap_or("it stopped early");
            Err(format!("OpenAI stopped reading ({why})"))
        }
        Some(status) => {
            let error = &response["status_details"]["error"];
            if error.is_null() {
                Err(format!("OpenAI's reading {status}"))
            } else {
                Err(format!("OpenAI: {}", error_words(error)))
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_session_speaks_only_audio_and_never_listens() {
        let s = session("marin", 3.0);
        assert_eq!(s["session"]["output_modalities"], json!(["audio"]));
        assert!(s["session"]["audio"]["input"]["turn_detection"].is_null());
        assert_eq!(s["session"]["audio"]["output"]["speed"], json!(1.5));
        assert_eq!(
            s["session"]["audio"]["output"]["format"]["rate"],
            json!(24000)
        );
        assert_eq!(s["session"]["instructions"], READ_ONLY);
    }

    #[test]
    fn a_piece_goes_in_as_json_asking_for_it_verbatim() {
        let item = piece_item("Say \"hi\".");
        let text = item["item"]["content"][0]["text"].as_str().unwrap();
        let inner: Value = serde_json::from_str(text).unwrap();
        assert_eq!(inner["text"], "Say \"hi\".");
        assert_eq!(inner["require_repeat_verbatim"], true);
    }

    #[test]
    fn an_unfinished_response_says_why() {
        assert!(finished(&json!({ "status": "completed" })).is_ok());
        assert_eq!(
            finished(
                &json!({ "status": "incomplete", "status_details": { "reason": "content_filter" } })
            )
            .unwrap_err(),
            "OpenAI stopped reading (content_filter)"
        );
        assert_eq!(
            finished(&json!({ "status": "failed", "status_details": { "error": { "message": "quota" } } }))
                .unwrap_err(),
            "OpenAI: quota"
        );
    }
}
