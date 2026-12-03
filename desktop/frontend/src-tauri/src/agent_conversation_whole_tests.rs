use super::*;
use crate::agent_session_titles::AgentProvider;
use serde_json::json;
use std::io::Write;
use tempfile::TempDir;

fn prompt(id: &str) -> String {
    let record = json!({
        "type": "user", "uuid": id, "origin": {"kind": "human"},
        "message": {"role": "user", "content": format!("prompt {id}")},
    });
    format!("{record}\n")
}

fn ids(transcript: &Transcript) -> Vec<String> {
    with_whole(transcript.clone(), |reader| {
        reader.items().iter().map(|item| item.id.clone()).collect()
    })
    .unwrap()
}

#[test]
fn a_kept_transcript_reads_on_from_where_it_was() {
    let dir = TempDir::new().unwrap();
    let path = dir.path().join("s.jsonl");
    std::fs::write(&path, prompt("a")).unwrap();
    let transcript = Transcript {
        provider: AgentProvider::Claude,
        path: path.clone(),
    };
    assert_eq!(ids(&transcript), ["a"]);

    let mut file = std::fs::OpenOptions::new()
        .append(true)
        .open(&path)
        .unwrap();
    file.write_all(prompt("b").as_bytes()).unwrap();
    assert_eq!(ids(&transcript), ["a", "b"]);

    std::fs::write(&path, prompt("c")).unwrap();
    assert_eq!(ids(&transcript), ["c"]);
}

#[test]
fn only_a_few_transcripts_are_kept() {
    let dir = TempDir::new().unwrap();
    for n in 0..KEPT + 2 {
        let path = dir.path().join(format!("{n}.jsonl"));
        std::fs::write(&path, prompt(&n.to_string())).unwrap();
        ids(&Transcript {
            provider: AgentProvider::Claude,
            path,
        });
    }
    assert!(READERS.lock().unwrap().len() <= KEPT);
}
