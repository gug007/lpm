use super::*;
use serde_json::json;
use tempfile::TempDir;

fn written(dir: &TempDir, provider: AgentProvider, records: &[Value]) -> Transcript {
    let path = dir.path().join("s.jsonl");
    let text: String = records.iter().map(|record| format!("{record}\n")).collect();
    std::fs::write(&path, text).unwrap();
    Transcript { provider, path }
}

fn pasted(media_type: &str, data: &str) -> Value {
    json!({"type": "image", "source": {"type": "base64", "media_type": media_type, "data": data}})
}

#[test]
fn a_claude_prompt_has_its_pictures_in_order() {
    let dir = TempDir::new().unwrap();
    let transcript = written(
        &dir,
        AgentProvider::Claude,
        &[
            json!({"type": "user", "uuid": "u", "message": {"content": [
                {"type": "text", "text": "[Image #1] [Image #2] What's wrong?"},
                pasted("image/png", "iVBORw0K"),
                pasted("image/jpeg", "/9j/4AAQ"),
            ]}}),
            json!({"type": "assistant", "uuid": "a", "parentUuid": "u", "message": {"content": []}}),
            json!({"type": "attachment", "uuid": "q", "attachment": {
                "type": "queued_command", "prompt": [pasted("image/gif", "R0lGOD")],
            }}),
        ],
    );
    let image = |id: &str, index: usize| read(&transcript, id, index);
    assert_eq!(
        image("u", 1),
        Ok(Some(Picture {
            mime: "image/jpeg".into(),
            data: "/9j/4AAQ".into()
        }))
    );
    assert_eq!(image("u", 0).unwrap().unwrap().mime, "image/png");
    assert_eq!(image("q", 0).unwrap().unwrap().data, "R0lGOD");
    assert_eq!(image("u", 2), Ok(None));
    assert_eq!(image("gone", 0), Ok(None));
}

#[test]
fn a_codex_prompt_names_the_file_it_saved() {
    let dir = TempDir::new().unwrap();
    let saved = dir.path().join("clipboard-a.png");
    std::fs::write(&saved, [0x89, b'P', b'N', b'G']).unwrap();
    let missing = dir.path().join("clipboard-b.png");
    let transcript = written(
        &dir,
        AgentProvider::Codex,
        &[json!({"type": "event_msg", "payload": {
            "type": "item_completed", "turn_id": "turn",
            "item": {"type": "UserMessage", "id": "1", "content": [
                {"type": "local_image", "path": saved},
                {"type": "text", "text": "[Image #1] What's wrong?"},
                {"type": "local_image", "path": missing},
                {"type": "image", "image_url": "data:image/webp;base64,UklGRg=="},
            ]},
        }})],
    );
    assert_eq!(
        read(&transcript, "turn:1", 0),
        Ok(Some(Picture {
            mime: "image/png".into(),
            data: "iVBORw==".into()
        }))
    );
    assert_eq!(read(&transcript, "turn:1", 1), Err(NO_FILE.into()));
    assert_eq!(
        read(&transcript, "turn:1", 2).unwrap().unwrap().mime,
        "image/webp"
    );
    assert_eq!(read(&transcript, "turn:2", 0), Ok(None));
}

#[test]
fn a_picture_too_big_for_a_frame_says_so() {
    let big = "A".repeat((MOST_BYTES as usize) / 3 * 4 + 8);
    assert_eq!(
        picture(&pasted("image/png", &big)),
        Err(TOO_LARGE.to_string())
    );
    let dir = TempDir::new().unwrap();
    let path = dir.path().join("big.png");
    std::fs::write(&path, vec![0u8; MOST_BYTES as usize + 1]).unwrap();
    assert_eq!(file(&path), Err(TOO_LARGE.to_string()));
    let linked = json!({"type": "image", "source": {"type": "url", "url": "https://a.b/c.png"}});
    assert_eq!(picture(&linked), Err(UNREADABLE.to_string()));
}
